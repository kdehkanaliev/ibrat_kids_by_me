// src/store/game.store.js
const sessions = new Map();
const recentAiWordsByLetter = new Map();
const RECENT_AI_WORD_LIMIT = 20;

function getSession(sessionId) {
  const key = sessionId || "default";

  if (!sessions.has(key)) {
    sessions.set(key, {
      usedWords: new Set(),
      lastLetter: null,
      aiAvatar: null,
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
  state.aiAvatar = null;
}

function getAiAvatar(sessionId) {
  return getSession(sessionId).aiAvatar;
}

function setAiAvatar(sessionId, avatar) {
  const state = getSession(sessionId);

  state.aiAvatar = avatar || null;

  return state.aiAvatar;
}

function getRecentAiWords(letter) {
  return recentAiWordsByLetter.get(letter) || [];
}

function addRecentAiWord(letter, word) {
  if (!letter || !word || word === "NO_WORD") {
    return;
  }

  const recentWords = getRecentAiWords(letter).filter(
    (recentWord) => recentWord !== word,
  );
  recentWords.unshift(word);
  recentAiWordsByLetter.set(letter, recentWords.slice(0, RECENT_AI_WORD_LIMIT));
}

module.exports = {
  getSession: getSession,
  addUsedWord: addUsedWord,
  hasUsedWord: hasUsedWord,
  getUsedWords: getUsedWords,
  setLastLetter: setLastLetter,
  getLastLetter: getLastLetter,
  reset: reset,
  getAiAvatar: getAiAvatar,
  setAiAvatar: setAiAvatar,
  getRecentAiWords: getRecentAiWords,
  addRecentAiWord: addRecentAiWord,
};
