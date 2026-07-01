const assert = require("node:assert/strict");
const test = require("node:test");

const redisConfigPath = require.resolve("../src/config/redis");
const wordGeneratorServicePath = require.resolve(
  "../src/services/word-generator.service",
);
const wordGeneratorService = require(wordGeneratorServicePath);
const chainWordWords = require("../src/data/chain-word-words.json");
const avatarServicePath = require.resolve("../src/services/avatar.service");
const gameServicePath = require.resolve("../src/services/game.service");
const gameStorePath = require.resolve("../src/store/game.store");
const validator = require("../src/utils/validator");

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

function createGameService(redis, generatorOverrides = {}) {
  delete require.cache[gameServicePath];
  delete require.cache[gameStorePath];

  installMock(redisConfigPath, {
    getRedisClient: () => redis,
  });
  installMock(avatarServicePath, {
    getNextChainWordAvatar: async () => null,
  });
  installMock(wordGeneratorServicePath, {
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
    ...generatorOverrides,
  });

  return require(gameServicePath);
}

test("validates English words with the local dictionary", () => {
  assert.equal(validator.isValidEnglishWord("Apple"), true);
  assert.equal(validator.isValidEnglishWord("asdfghjkl"), false);
  assert.equal(validator.isValidEnglishWord("hello-world"), false);
  assert.equal(validator.isValidEnglishWord("salom"), false);
  assert.equal(validator.isValidEnglishWord(""), false);
  assert.equal(validator.isValidEnglishWord(null), false);
});

test("blocks child-inappropriate chain word entries locally", () => {
  assert.equal(validator.isValidPlayerWord("apple"), true);
  assert.equal(validator.isSafeWord("cocaine"), false);
  assert.equal(validator.isSafeWord("murder"), false);
  assert.equal(validator.isSafeWord("rape"), false);
  assert.equal(validator.isSafeWord("gun"), false);
  assert.equal(validator.isSafeWord("vodka"), false);
  assert.equal(validator.isValidPlayerWord("cocaine"), false);
  assert.equal(validator.isPlayableAiWord("murder", "m", []), false);

  for (const words of Object.values(chainWordWords)) {
    for (const word of words) {
      assert.equal(validator.isSafeWord(word), true, word);
    }
  }
});

test("generates valid unused words locally for every letter", () => {
  for (const letter of "abcdefghijklmnopqrstuvwxyz") {
    const generatedWord = wordGeneratorService.generateWord(
      "example",
      letter,
      [],
      [],
    );

    assert.notEqual(generatedWord, "NO_WORD");
    assert.equal(generatedWord.startsWith(letter), true);
    assert.equal(validator.isValidEnglishWord(generatedWord), true);
  }
});

test("returns NO_WORD after all local candidates are unavailable", () => {
  const letter = "a";
  const words = chainWordWords[letter];

  assert.equal(
    wordGeneratorService.generateWord("example", letter, words, []),
    "NO_WORD",
  );
  assert.equal(
    wordGeneratorService.generateWord(
      "example",
      letter,
      words.slice(0, -1),
      [words.at(-1)],
    ),
    "NO_WORD",
  );
});

test("rejects unknown words without requesting an AI response", async () => {
  const redis = new FakeRedis();
  let generatedWord = false;
  const gameService = createGameService(redis, {
    generateWord: async () => {
      generatedWord = true;
      return "earth";
    },
  });
  const sessionId = "invalid-word-session";
  const sessionKey = gameService.createSessionKey(
    "user",
    "user-invalid",
    sessionId,
  );

  await gameService.resetGame({ sessionId, sessionKey });

  await assert.rejects(
    gameService.playRound({
      sessionId,
      sessionKey,
      word: "asdfghjkl",
    }),
    (error) =>
      error.statusCode === 400 && error.message === "Use only English words",
  );
  assert.equal(generatedWord, false);
});

test("rejects unsafe words without requesting an AI response", async () => {
  const redis = new FakeRedis();
  let generatedWord = false;
  const gameService = createGameService(redis, {
    generateWord: async () => {
      generatedWord = true;
      return "earth";
    },
  });
  const sessionId = "unsafe-word-session";
  const sessionKey = gameService.createSessionKey(
    "user",
    "user-unsafe",
    sessionId,
  );

  await gameService.resetGame({ sessionId, sessionKey });

  await assert.rejects(
    gameService.playRound({
      sessionId,
      sessionKey,
      word: "cocaine",
    }),
    (error) =>
      error.statusCode === 400 &&
      error.message ===
        "Word must contain only English letters and be safe to use",
  );
  assert.equal(generatedWord, false);
});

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
