// src/store/game.store.js
const state = {
  usedWords: new Set(),
  lastLetter: null,
};

function addUsedWord(word) {
  state.usedWords.add(word);
}

function hasUsedWord(word) {
  return state.usedWords.has(word);
}

function getUsedWords() {
  return Array.from(state.usedWords);
}

function setLastLetter(letter) {
  state.lastLetter = letter;
}

function getLastLetter() {
  return state.lastLetter;
}

function reset() {
  state.usedWords.clear();
  state.lastLetter = null;
}

module.exports = {
  addUsedWord: addUsedWord,
  hasUsedWord: hasUsedWord,
  getUsedWords: getUsedWords,
  setLastLetter: setLastLetter,
  getLastLetter: getLastLetter,
  reset: reset,
};
