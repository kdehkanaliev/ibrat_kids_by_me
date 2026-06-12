const assert = require("node:assert/strict");
const test = require("node:test");

const aiService = require("../src/services/ai.service");
const avatarService = require("../src/services/avatar.service");
const gameService = require("../src/services/game.service");

function deferred() {
  let resolve;
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise;
  });

  return { promise, resolve };
}

test("serializes overlapping rounds from the same session", async (t) => {
  const originalGenerateWord = aiService.generateWord;
  const originalIsEnglishWordByAi = aiService.isEnglishWordByAi;
  const originalGetNextAvatar = avatarService.getNextChainWordAvatar;
  const firstAiTurn = deferred();
  let generateCallCount = 0;

  aiService.isEnglishWordByAi = async () => true;
  aiService.generateWord = async () => {
    generateCallCount += 1;

    if (generateCallCount === 1) {
      await firstAiTurn.promise;
      return "earth";
    }

    return "eagle";
  };
  avatarService.getNextChainWordAvatar = async () => null;

  t.after(async () => {
    aiService.generateWord = originalGenerateWord;
    aiService.isEnglishWordByAi = originalIsEnglishWordByAi;
    avatarService.getNextChainWordAvatar = originalGetNextAvatar;
    await gameService.resetGame({ sessionId: "overlap-test" });
  });

  await gameService.resetGame({ sessionId: "overlap-test" });

  const firstRound = gameService.playRound({
    sessionId: "overlap-test",
    word: "apple",
  });
  const secondRound = gameService.playRound({
    sessionId: "overlap-test",
    word: "house",
  });

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(generateCallCount, 1);

  firstAiTurn.resolve();

  const firstResult = await firstRound;
  const secondResult = await secondRound;

  assert.equal(firstResult.nextRequiredLetter, "h");
  assert.equal(secondResult.requiredLetter, "e");
  assert.equal(secondResult.nextRequiredLetter, "e");
  assert.deepEqual(secondResult.usedWords, [
    "apple",
    "earth",
    "house",
    "eagle",
  ]);
});
