// src/services/game.service.js
const aiService = require("./ai.service");
const gameStore = require("../store/game.store");
const validator = require("../utils/validator");

async function playRound(payload) {
  const userWordInput =
    payload && typeof payload.word === "string" ? payload.word : "";
  const userWord = validator.normalizeWord(userWordInput);

  if (!userWord || userWord === "NO_WORD") {
    const error = new Error("A valid English word is required");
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

  const requiredLetter = gameStore.getLastLetter();

  if (requiredLetter && userWord.charAt(0) !== requiredLetter) {
    const error = new Error(`Word must start with "${requiredLetter}"`);
    error.statusCode = 400;
    throw error;
  }

  if (gameStore.hasUsedWord(userWord)) {
    const error = new Error("Word has already been used");
    error.statusCode = 400;
    throw error;
  }

  const lastLetter = validator.getLastLetter(userWord);

  gameStore.addUsedWord(userWord);
  gameStore.setLastLetter(lastLetter);

  const usedWordsBeforeAiTurn = gameStore.getUsedWords();
  const aiWord = await aiService.generateWord(
    userWord,
    lastLetter,
    usedWordsBeforeAiTurn,
  );

  if (aiWord !== "NO_WORD") {
    gameStore.addUsedWord(aiWord);
    gameStore.setLastLetter(validator.getLastLetter(aiWord));
  }

  return {
    userWord: userWord,
    aiWord: aiWord,
    requiredLetter: lastLetter,
    nextRequiredLetter:
      aiWord === "NO_WORD" ? null : validator.getLastLetter(aiWord),
    usedWords: gameStore.getUsedWords(),
  };
}

function resetGame() {
  gameStore.reset();

  return {
    message: "Game reset successfully",
    usedWords: gameStore.getUsedWords(),
    lastLetter: gameStore.getLastLetter(),
  };
}

module.exports = {
  playRound: playRound,
  resetGame: resetGame,
};
