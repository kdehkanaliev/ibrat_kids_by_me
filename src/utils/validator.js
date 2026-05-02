// src/utils/validator.js
const DISALLOWED_WORDS = new Set([
  "sex",
  "porn",
  "nazi",
  "isis",
  "fuck",
  "shit",
  "bitch",
  "cunt",
  "asshole",
]);

function normalizeWord(value) {
  if (typeof value !== "string") {
    return "";
  }

  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z]/g, "");

  if (cleaned === "noword") {
    return "NO_WORD";
  }

  return cleaned;
}

function isEnglishWord(word) {
  return /^[a-z]+$/.test(word);
}

function isSafeWord(word) {
  return !DISALLOWED_WORDS.has(word);
}

function isReasonableLength(word) {
  return word.length >= 2 && word.length <= 30;
}

function isValidPlayerWord(word) {
  return isEnglishWord(word) && isSafeWord(word) && isReasonableLength(word);
}

function isPlayableAiWord(word, requiredLetter, usedWords) {
  if (word === "NO_WORD") {
    return true;
  }

  if (!isValidPlayerWord(word)) {
    return false;
  }

  if (word.charAt(0) !== requiredLetter) {
    return false;
  }

  return !usedWords.includes(word);
}

function getLastLetter(word) {
  return word.charAt(word.length - 1);
}

module.exports = {
  normalizeWord: normalizeWord,
  isEnglishWord: isEnglishWord,
  isSafeWord: isSafeWord,
  isReasonableLength: isReasonableLength,
  isValidPlayerWord: isValidPlayerWord,
  isPlayableAiWord: isPlayableAiWord,
  getLastLetter: getLastLetter,
};
