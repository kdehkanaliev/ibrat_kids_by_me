function shuffle(items, random = Math.random) {
  const copy = [...items];

  for (let index = copy.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(random() * (index + 1));
    [copy[index], copy[randomIndex]] = [copy[randomIndex], copy[index]];
  }

  return copy;
}

function selectRoundTargets(words, roundCount, random = Math.random) {
  if (!Array.isArray(words) || words.length === 0 || roundCount <= 0) {
    return [];
  }

  const targets = [];

  while (targets.length < roundCount) {
    const shuffledWords = shuffle(words, random);
    const remainingCount = roundCount - targets.length;
    targets.push(...shuffledWords.slice(0, remainingCount));
  }

  return targets;
}

function getWordId(word) {
  return word && (word.normalized || word.id || word.text);
}

function buildRoundOptions(
  words,
  target,
  optionCount,
  previousCorrectIndex = null,
  random = Math.random,
) {
  const targetId = getWordId(target);
  const distractors = shuffle(
    words.filter((word) => getWordId(word) !== targetId),
    random,
  ).slice(0, optionCount - 1);
  const availableIndexes = Array.from(
    { length: optionCount },
    (_value, index) => index,
  ).filter((index) => index !== previousCorrectIndex);
  const correctIndex =
    availableIndexes[Math.floor(random() * availableIndexes.length)];
  const options = [...distractors];

  options.splice(correctIndex, 0, target);

  return {
    correctIndex,
    options,
  };
}

module.exports = {
  buildRoundOptions,
  selectRoundTargets,
  shuffle,
};
