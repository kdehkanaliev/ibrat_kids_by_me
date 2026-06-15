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

module.exports = {
  selectRoundTargets,
  shuffle,
};
