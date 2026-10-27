// src/services/game.service.js
const wordGeneratorService = require("./word-generator.service");
const avatarService = require("./avatar.service");
const gameStore = require("../store/game.store");
const validator = require("../utils/validator");

const aiQueuesByLetter = new Map();
const roundQueuesBySession = new Map();
const pendingPlayRequestsBySession = new Map();

function createSessionKey(ownerType, ownerId, sessionId) {
  const normalizedSessionId =
    typeof sessionId === "string" && sessionId ? sessionId : "default";

  return JSON.stringify([
    String(ownerType || "client"),
    String(ownerId || "anonymous"),
    normalizedSessionId,
  ]);
}

function getSessionKey(payload) {
  if (payload && typeof payload.sessionKey === "string" && payload.sessionKey.trim()) {
    return payload.sessionKey;
  }

  const sessionId =
    payload && typeof payload.sessionId === "string" && payload.sessionId.trim()
      ? payload.sessionId.trim()
      : null;

  if (sessionId) {
    return sessionId;
  }

  return "default";
}

async function enqueueSessionTask(sessionKey, task) {
  const previousTask =
    roundQueuesBySession.get(sessionKey) || Promise.resolve();

  const currentTask = previousTask
    .catch(() => {})
    .then(task)
    .finally(() => {
      if (roundQueuesBySession.get(sessionKey) === currentTask) {
        roundQueuesBySession.delete(sessionKey);
      }
    });

  roundQueuesBySession.set(sessionKey, currentTask);

  return currentTask;
}

async function enqueueAiTurn(letter, task) {
  const previousTask = aiQueuesByLetter.get(letter) || Promise.resolve();

  const currentTask = previousTask
    .catch(() => {})
    .then(task)
    .finally(() => {
      if (aiQueuesByLetter.get(letter) === currentTask) {
        aiQueuesByLetter.delete(letter);
      }
    });

  aiQueuesByLetter.set(letter, currentTask);

  return currentTask;
}

async function withSessionLock(sessionKey, task) {
  const lock = await gameStore.acquireSessionLock(sessionKey);

  if (!lock.acquired) {
    const error = new Error("Please wait for the current turn to finish");
    error.statusCode = 409;
    throw error;
  }

  try {
    return await task();
  } finally {
    await gameStore.releaseSessionLock(lock);
  }
}

async function assignChainWordAvatar(sessionId, previousAvatarId) {
  try {
    const avatar = await avatarService.getNextChainWordAvatar(previousAvatarId);

    return gameStore.setAiAvatar(sessionId, avatar);
  } catch (error) {
    console.warn("Failed to assign Chain Word avatar:", error.message);

    return gameStore.getAiAvatar(sessionId);
  }
}

async function getChainWordAvatar(sessionId) {
  const avatar = gameStore.getAiAvatar(sessionId);

  if (avatar) {
    return avatar;
  }

  return assignChainWordAvatar(sessionId);
}

async function executePlayRound(payload, sessionKey) {
  await gameStore.loadSession(sessionKey);

  const sessionId =
    payload && typeof payload.sessionId === "string" ? payload.sessionId : null;
  const aiAvatar = await getChainWordAvatar(sessionKey);
  const userWordInput =
    payload && typeof payload.word === "string" ? payload.word : "";
  const trimmedUserWordInput = userWordInput.trim();
  const userWord = validator.normalizeWord(userWordInput);

  if (
    !trimmedUserWordInput ||
    !/^[a-zA-Z]+$/.test(trimmedUserWordInput) ||
    !userWord ||
    userWord === "NO_WORD"
  ) {
    const error = new Error("Use only English words");
    error.statusCode = 400;
    throw error;
  }

  if (!validator.isValidPlayerWord(userWord)) {
    const error = new Error(
      "Word must contain only English letters and be safe to use",
    );
    error.statusCode = 400;
    throw error;
  }

  const requiredLetter = gameStore.getLastLetter(sessionKey);

  if (requiredLetter && userWord.charAt(0) !== requiredLetter) {
    const error = new Error(`Word must start with "${requiredLetter}"`);
    error.statusCode = 400;
    throw error;
  }

  if (!validator.isValidEnglishWord(userWord)) {
    const error = new Error("Use only English words");
    error.statusCode = 400;
    throw error;
  }

  if (gameStore.hasUsedWord(sessionKey, userWord)) {
    const error = new Error("Word has already been used");
    error.statusCode = 400;
    throw error;
  }

  const lastLetter = validator.getLastLetter(userWord);

  const aiWord = await enqueueAiTurn(lastLetter, async () => {
    const usedWordsBeforeAiTurn = [
      ...gameStore.getUsedWords(sessionKey),
      userWord,
    ];
    const recentAiWords = gameStore.getRecentAiWords(lastLetter);

    const generatedWord = await wordGeneratorService.generateWord(
      userWord,
      lastLetter,
      usedWordsBeforeAiTurn,
      recentAiWords,
    );

    gameStore.addRecentAiWord(lastLetter, generatedWord);

    return generatedWord;
  });

  gameStore.addUsedWord(sessionKey, userWord);

  if (aiWord !== "NO_WORD") {
    gameStore.addUsedWord(sessionKey, aiWord);
    gameStore.setLastLetter(sessionKey, validator.getLastLetter(aiWord));
  } else {
    gameStore.setLastLetter(sessionKey, lastLetter);
  }

  await gameStore.saveSession(sessionKey);

  return {
    userWord: userWord,
    aiWord: aiWord,
    requiredLetter: lastLetter,
    nextRequiredLetter:
      aiWord === "NO_WORD" ? null : validator.getLastLetter(aiWord),
    sessionId: sessionId || "default",
    usedWords: gameStore.getUsedWords(sessionKey),
    aiAvatar: aiAvatar,
  };
}

async function playRound(payload) {
  const sessionKey = getSessionKey(payload);
  const wordInput =
    payload && typeof payload.word === "string" ? payload.word : "";
  const requestKey = validator.normalizeWord(wordInput) || wordInput.trim();
  let pendingRequests = pendingPlayRequestsBySession.get(sessionKey);

  if (!pendingRequests) {
    pendingRequests = new Map();
    pendingPlayRequestsBySession.set(sessionKey, pendingRequests);
  }

  if (pendingRequests.has(requestKey)) {
    return pendingRequests.get(requestKey);
  }

  if (pendingRequests.size > 0) {
    const error = new Error("Please wait for the current turn to finish");
    error.statusCode = 409;
    throw error;
  }

  let currentTask;

  currentTask = enqueueSessionTask(sessionKey, () =>
    withSessionLock(sessionKey, () => executePlayRound(payload, sessionKey)),
  ).finally(() => {
    if (pendingRequests.get(requestKey) === currentTask) {
      pendingRequests.delete(requestKey);
    }

    if (pendingRequests.size === 0) {
      pendingPlayRequestsBySession.delete(sessionKey);
    }
  });

  pendingRequests.set(requestKey, currentTask);

  return currentTask;
}

async function executeResetGame(payload, sessionKey) {
  await gameStore.loadSession(sessionKey);

  const sessionId =
    payload && typeof payload.sessionId === "string" ? payload.sessionId : null;
  const previousAvatar = gameStore.getAiAvatar(sessionKey);

  gameStore.reset(sessionKey);
  const aiAvatar = await assignChainWordAvatar(
    sessionKey,
    previousAvatar && previousAvatar.id,
  );
  await gameStore.saveSession(sessionKey);

  return {
    message: "Game reset successfully",
    sessionId: sessionId || "default",
    usedWords: gameStore.getUsedWords(sessionKey),
    lastLetter: gameStore.getLastLetter(sessionKey),
    aiAvatar: aiAvatar,
  };
}

async function resetGame(payload) {
  const sessionKey = getSessionKey(payload);

  return enqueueSessionTask(sessionKey, () =>
    withSessionLock(sessionKey, () => executeResetGame(payload, sessionKey)),
  );
}

module.exports = {
  playRound: playRound,
  resetGame: resetGame,
  createSessionKey: createSessionKey,
};
