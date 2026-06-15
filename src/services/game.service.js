// src/services/game.service.js
const aiService = require("./ai.service");
const avatarService = require("./avatar.service");
const gameStore = require("../store/game.store");
const validator = require("../utils/validator");

const aiQueuesByLetter = new Map();

function createSessionKey(ownerType, ownerId, sessionId) {
  const normalizedSessionId =
    typeof sessionId === "string" && sessionId ? sessionId : "default";

  return JSON.stringify([
    String(ownerType || "client"),
    String(ownerId || "anonymous"),
    normalizedSessionId,
  ]);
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

async function playRound(payload) {
  const sessionId =
    payload && typeof payload.sessionId === "string" ? payload.sessionId : null;
  const sessionKey =
    payload && typeof payload.sessionKey === "string"
      ? payload.sessionKey
      : sessionId;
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

  const isEnglishWord = await aiService.isEnglishWordByAi(userWord);

  if (!isEnglishWord) {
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

  gameStore.addUsedWord(sessionKey, userWord);
  gameStore.setLastLetter(sessionKey, lastLetter);

  const aiWord = await enqueueAiTurn(lastLetter, async () => {
    const usedWordsBeforeAiTurn = gameStore.getUsedWords(sessionKey);
    const recentAiWords = gameStore.getRecentAiWords(lastLetter);

    const generatedWord = await aiService.generateWord(
      userWord,
      lastLetter,
      usedWordsBeforeAiTurn,
      recentAiWords,
    );

    gameStore.addRecentAiWord(lastLetter, generatedWord);

    return generatedWord;
  });

  if (aiWord !== "NO_WORD") {
    gameStore.addUsedWord(sessionKey, aiWord);
    gameStore.setLastLetter(sessionKey, validator.getLastLetter(aiWord));
  }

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

async function resetGame(payload) {
  const sessionId =
    payload && typeof payload.sessionId === "string" ? payload.sessionId : null;
  const sessionKey =
    payload && typeof payload.sessionKey === "string"
      ? payload.sessionKey
      : sessionId;
  const previousAvatar = gameStore.getAiAvatar(sessionKey);

  gameStore.reset(sessionKey);
  const aiAvatar = await assignChainWordAvatar(
    sessionKey,
    previousAvatar && previousAvatar.id,
  );

  return {
    message: "Game reset successfully",
    sessionId: sessionId || "default",
    usedWords: gameStore.getUsedWords(sessionKey),
    lastLetter: gameStore.getLastLetter(sessionKey),
    aiAvatar: aiAvatar,
  };
}

module.exports = {
  playRound: playRound,
  resetGame: resetGame,
  createSessionKey: createSessionKey,
};
