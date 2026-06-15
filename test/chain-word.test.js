const assert = require("node:assert/strict");
const test = require("node:test");

const redisConfigPath = require.resolve("../src/config/redis");
const aiServicePath = require.resolve("../src/services/ai.service");
const avatarServicePath = require.resolve("../src/services/avatar.service");
const gameServicePath = require.resolve("../src/services/game.service");
const gameStorePath = require.resolve("../src/store/game.store");

class FakeRedis {
  constructor() {
    this.values = new Map();
  }

  async get(key) {
    return this.values.get(key) || null;
  }

  async setEx(key, _ttl, value) {
    this.values.set(key, value);
    return "OK";
  }

  async set(key, value, options = {}) {
    if (options.NX && this.values.has(key)) {
      return null;
    }

    this.values.set(key, value);
    return "OK";
  }

  async eval(_script, options) {
    const key = options.keys[0];
    const token = options.arguments[0];

    if (this.values.get(key) !== token) {
      return 0;
    }

    this.values.delete(key);
    return 1;
  }
}

function installMock(modulePath, exports) {
  require.cache[modulePath] = {
    id: modulePath,
    filename: modulePath,
    loaded: true,
    exports,
  };
}

function createGameService(redis, aiOverrides = {}) {
  delete require.cache[gameServicePath];
  delete require.cache[gameStorePath];

  installMock(redisConfigPath, {
    getRedisClient: () => redis,
  });
  installMock(avatarServicePath, {
    getNextChainWordAvatar: async () => null,
  });
  installMock(aiServicePath, {
    isEnglishWordByAi: async () => true,
    generateWord: async (_word, letter, usedWords) => {
      const candidates = {
        e: ["earth", "eagle", "engine"],
      };

      return (
        (candidates[letter] || []).find(
          (candidate) => !usedWords.includes(candidate),
        ) || "NO_WORD"
      );
    },
    ...aiOverrides,
  });

  return require(gameServicePath);
}

test("shares the required letter and used words across backend instances", async () => {
  const redis = new FakeRedis();
  const firstInstance = createGameService(redis);
  const secondInstance = createGameService(redis);
  const sessionId = "device-session";
  const sessionKey = firstInstance.createSessionKey(
    "user",
    "user-1",
    sessionId,
  );

  await firstInstance.resetGame({ sessionId, sessionKey });

  const firstRound = await firstInstance.playRound({
    sessionId,
    sessionKey,
    word: "apple",
  });

  assert.equal(firstRound.aiWord, "earth");
  assert.equal(firstRound.nextRequiredLetter, "h");

  await assert.rejects(
    secondInstance.playRound({
      sessionId,
      sessionKey,
      word: "banana",
    }),
    /Word must start with "h"/,
  );

  const secondRound = await secondInstance.playRound({
    sessionId,
    sessionKey,
    word: "house",
  });

  assert.deepEqual(secondRound.usedWords, [
    "apple",
    "earth",
    "house",
    "eagle",
  ]);
  assert.equal(secondRound.nextRequiredLetter, "e");
});

test("rejects a concurrent turn running on another backend instance", async () => {
  const redis = new FakeRedis();
  let continueAiTurn;
  let notifyAiStarted;
  const aiStarted = new Promise((resolve) => {
    notifyAiStarted = resolve;
  });
  const firstInstance = createGameService(redis, {
    generateWord: async () => {
      notifyAiStarted();
      return new Promise((resolve) => {
        continueAiTurn = resolve;
      });
    },
  });
  const secondInstance = createGameService(redis);
  const sessionId = "locked-device-session";
  const sessionKey = firstInstance.createSessionKey(
    "user",
    "user-2",
    sessionId,
  );

  await firstInstance.resetGame({ sessionId, sessionKey });

  const firstTurn = firstInstance.playRound({
    sessionId,
    sessionKey,
    word: "apple",
  });
  await aiStarted;

  await assert.rejects(
    secondInstance.playRound({
      sessionId,
      sessionKey,
      word: "banana",
    }),
    (error) =>
      error.statusCode === 409 &&
      error.message === "Please wait for the current turn to finish",
  );

  continueAiTurn("earth");
  const result = await firstTurn;

  assert.equal(result.nextRequiredLetter, "h");
});
