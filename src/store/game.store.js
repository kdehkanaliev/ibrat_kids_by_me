// src/store/game.store.js
const sessions = new Map();

function getSession(sessionId) {
  const key = sessionId || "default";

  if (!sessions.has(key)) {
    sessions.set(key, {
      usedWords: new Set(),
      lastLetter: null,
    });
  }

  return sessions.get(key);
}

function addUsedWord(sessionId, word) {
  getSession(sessionId).usedWords.add(word);
}

function hasUsedWord(sessionId, word) {
  const state = getSession(sessionId);

  return state.usedWords.has(word);
}

function getUsedWords(sessionId) {
  const state = getSession(sessionId);

  return Array.from(state.usedWords);
}

function setLastLetter(sessionId, letter) {
  const state = getSession(sessionId);

  state.lastLetter = letter;
}

function getLastLetter(sessionId) {
  const state = getSession(sessionId);

  return state.lastLetter;
}

function reset(sessionId) {
  const state = getSession(sessionId);

  state.usedWords.clear();
  state.lastLetter = null;
}

module.exports = {
  getSession: getSession,
  addUsedWord: addUsedWord,
  hasUsedWord: hasUsedWord,
  getUsedWords: getUsedWords,
  setLastLetter: setLastLetter,
  getLastLetter: getLastLetter,
  reset: reset,
};
