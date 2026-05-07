// src/services/game.service.js
const aiService = require("./ai.service");
const gameStore = require("../store/game.store");
const validator = require("../utils/validator");

const aiQueuesByLetter = new Map();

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

async function playRound(payload) {
  const sessionId =
    payload && typeof payload.sessionId === "string" ? payload.sessionId : null;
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

  const requiredLetter = gameStore.getLastLetter(sessionId);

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

  if (gameStore.hasUsedWord(sessionId, userWord)) {
    const error = new Error("Word has already been used");
    error.statusCode = 400;
    throw error;
  }

  const lastLetter = validator.getLastLetter(userWord);

  gameStore.addUsedWord(sessionId, userWord);
  gameStore.setLastLetter(sessionId, lastLetter);

  const aiWord = await enqueueAiTurn(lastLetter, async () => {
    const usedWordsBeforeAiTurn = gameStore.getUsedWords(sessionId);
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
    gameStore.addUsedWord(sessionId, aiWord);
    gameStore.setLastLetter(sessionId, validator.getLastLetter(aiWord));
  }

  return {
    userWord: userWord,
    aiWord: aiWord,
    requiredLetter: lastLetter,
    nextRequiredLetter:
      aiWord === "NO_WORD" ? null : validator.getLastLetter(aiWord),
    sessionId: sessionId || "default",
    usedWords: gameStore.getUsedWords(sessionId),
  };
}

function resetGame(payload) {
  const sessionId =
    payload && typeof payload.sessionId === "string" ? payload.sessionId : null;

  gameStore.reset(sessionId);

  return {
    message: "Game reset successfully",
    sessionId: sessionId || "default",
    usedWords: gameStore.getUsedWords(sessionId),
    lastLetter: gameStore.getLastLetter(sessionId),
  };
}

module.exports = {
  playRound: playRound,
  resetGame: resetGame,
};
