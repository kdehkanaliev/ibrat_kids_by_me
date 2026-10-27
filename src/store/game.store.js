// src/store/game.store.js
const crypto = require("crypto");
const { getRedisClient } = require("../config/redis");

const sessions = new Map();
const recentAiWordsByLetter = new Map();
const RECENT_AI_WORD_LIMIT = 20;
const SESSION_TTL_SECONDS = 24 * 60 * 60;
const SESSION_LOCK_TTL_MS = 2 * 60 * 1000;

function createSessionState(value = {}) {
  return {
    usedWords: new Set(
      Array.isArray(value.usedWords)
        ? value.usedWords.filter((word) => typeof word === "string")
        : [],
    ),
    lastLetter:
      typeof value.lastLetter === "string" ? value.lastLetter : null,
    aiAvatar:
      value.aiAvatar && typeof value.aiAvatar === "object"
        ? value.aiAvatar
        : null,
  };
}

function getSession(sessionId) {
  const key = sessionId || "default";

  if (!sessions.has(key)) {
    sessions.set(key, createSessionState());
  }

  return sessions.get(key);
}

function getRedisKey(type, sessionId) {
  const hash = crypto
    .createHash("sha256")
    .update(sessionId || "default")
    .digest("hex");

  return `chain-word:${type}:${hash}`;
}

function serializeSession(session) {
  return JSON.stringify({
    usedWords: Array.from(session.usedWords),
    lastLetter: session.lastLetter,
    aiAvatar: session.aiAvatar,
  });
}

async function loadSession(sessionId) {
  const key = sessionId || "default";

  try {
    const redis = getRedisClient();
    const primaryKey = getRedisKey("session", key);
    let rawSession = await redis.get(primaryKey);

    if (!rawSession) {
      let candidate = null;

      if (typeof key === "string") {
        try {
          const parsed = JSON.parse(key);
          if (Array.isArray(parsed) && parsed.length > 0) {
            candidate = parsed[parsed.length - 1];
          }
        } catch (_error) {
          // not json
        }

        if (!candidate && key.includes(":")) {
          const parts = key.split(":");
          candidate = parts[parts.length - 1];
        }
      }

      if (candidate && candidate !== key) {
        rawSession = await redis.get(getRedisKey("session", candidate));

        if (rawSession) {
          try {
            await redis.setEx(primaryKey, SESSION_TTL_SECONDS, rawSession);
          } catch (_error) {
            // ignore migration errors
          }
        }
      }
    }

    if (rawSession) {
      const session = createSessionState(JSON.parse(rawSession));
      sessions.set(key, session);
      console.log("[CHAIN_WORD_STORE] loaded from redis for key:", key, "usedWords:", session.usedWords.size);
      return session;
    }
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      console.warn("[Chain Word] Redis session read failed:", error.message);
    }
  }

  console.log("[CHAIN_WORD_STORE] no redis session for key:", key);
  return getSession(key);
}

async function saveSession(sessionId) {
  const key = sessionId || "default";
  const session = getSession(key);

  try {
    const redis = getRedisClient();
    await redis.setEx(
      getRedisKey("session", key),
      SESSION_TTL_SECONDS,
      serializeSession(session),
    );
    console.log("[CHAIN_WORD_STORE] saved to redis for key:", key, "usedWords:", session.usedWords.size);
    return true;
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      console.warn("[Chain Word] Redis session write failed:", error.message);
    }
    return false;
  }
}

async function acquireSessionLock(sessionId) {
  const key = getRedisKey("lock", sessionId || "default");
  const token = crypto.randomUUID();

  try {
    const redis = getRedisClient();
    const result = await redis.set(key, token, {
      NX: true,
      PX: SESSION_LOCK_TTL_MS,
    });

    return {
      acquired: result === "OK",
      redis,
      key,
      token,
    };
  } catch (_error) {
    return {
      acquired: true,
      redis: null,
      key,
      token,
    };
  }
}

async function releaseSessionLock(lock) {
  if (!lock || !lock.redis || !lock.acquired) {
    return;
  }

  try {
    await lock.redis.eval(
      `
        if redis.call("get", KEYS[1]) == ARGV[1] then
          return redis.call("del", KEYS[1])
        end
        return 0
      `,
      {
        keys: [lock.key],
        arguments: [lock.token],
      },
    );
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      console.warn("[Chain Word] Redis lock release failed:", error.message);
    }
  }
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
  loadSession: loadSession,
  saveSession: saveSession,
  acquireSessionLock: acquireSessionLock,
  releaseSessionLock: releaseSessionLock,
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
