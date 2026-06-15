const { randomInt } = require("node:crypto");
const wordsByLetter = require("../data/chain-word-words.json");
const validator = require("../utils/validator");

function generateWord(_word, letter, usedWords = [], rejectedWords = []) {
  if (typeof letter !== "string" || !/^[a-z]$/.test(letter)) {
    return "NO_WORD";
  }

  const unavailableWords = new Set(
    usedWords.concat(rejectedWords).map((word) => String(word).toLowerCase()),
  );
  const candidates = (wordsByLetter[letter] || []).filter(
    (candidate) =>
      !unavailableWords.has(candidate) &&
      validator.isValidEnglishWord(candidate) &&
      validator.isPlayableAiWord(candidate, letter, usedWords),
  );

  if (candidates.length === 0) {
    return "NO_WORD";
  }

  return candidates[randomInt(candidates.length)];
}

module.exports = {
  generateWord,
};
