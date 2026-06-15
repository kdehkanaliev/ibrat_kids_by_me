const assert = require("node:assert/strict");
const test = require("node:test");

const {
  collectWordReferences,
  normalizeText,
  toWordObject,
} = require("../scripts/generate-audio-choice-audios");
const {
  getAudioDataUrl,
  toAudioDataUrl,
} = require("../src/services/audio-data-url.service");
const {
  buildRoundOptions,
  selectRoundTargets,
} = require("../src/services/audio-choice-target.service");

test("normalizes Rocket word text consistently", () => {
  assert.equal(normalizeText("  Ice-Cream!  "), "icecream");
  assert.equal(normalizeText("APPLE"), "apple");
});

test("collects unique playable Rocket words and existing audio", () => {
  const courses = [
    {
      _id: { toString: () => "course-1" },
      course_videos: [
        {
          title: "Lesson",
          words: [
            "Apple",
            { text: "Banana", image: "banana.png", audio: "banana.mp3" },
            { text: "Good morning", image: "morning.png" },
          ],
        },
      ],
    },
  ];

  const { referencesByWord, knownAudioByWord } =
    collectWordReferences(courses);

  assert.deepEqual([...referencesByWord.keys()], ["apple", "banana"]);
  assert.equal(knownAudioByWord.get("banana"), "banana.mp3");
});

test("marks playable video titles when the words array is empty", () => {
  const courses = [
    {
      _id: { toString: () => "course-1" },
      course_videos: [{ title: "Hello!", words: [] }],
    },
  ];

  const { referencesByWord } = collectWordReferences(courses);
  const reference = referencesByWord.get("hello")[0];

  assert.equal(reference.usesTitleFallback, true);
  assert.equal(reference.text, "Hello!");
});

test("adds the persistent audio field without losing word metadata", () => {
  assert.deepEqual(toWordObject("Apple", "Apple", "apple.mp3"), {
    text: "Apple",
    image: "",
    audio: "apple.mp3",
  });
  assert.deepEqual(
    toWordObject(
      { text: "Apple", image: "apple.png", level: 1 },
      "Apple",
      "apple.mp3",
    ),
    {
      text: "Apple",
      image: "apple.png",
      level: 1,
      audio: "apple.mp3",
    },
  );
});

test("converts stored audio bytes to the Flutter data URL format", () => {
  assert.equal(
    toAudioDataUrl(Buffer.from("rocket-audio"), "audio/mpeg"),
    "data:audio/mpeg;base64,cm9ja2V0LWF1ZGlv",
  );
});

test("keeps existing audio data URLs unchanged", async () => {
  const audio = "data:audio/mpeg;base64,cm9ja2V0";
  assert.equal(await getAudioDataUrl(audio), audio);
});

test("randomizes unique Rocket targets instead of always using list order", () => {
  const words = ["apple", "lemon", "peach", "pear", "grapes", "banana"];
  const targets = selectRoundTargets(words, 5, () => 0);

  assert.equal(new Set(targets).size, 5);
  assert.notDeepEqual(targets, words.slice(0, 5));
  assert.deepEqual(words, [
    "apple",
    "lemon",
    "peach",
    "pear",
    "grapes",
    "banana",
  ]);
});

test("does not place the correct answer in the same lane twice in a row", () => {
  const words = [
    { id: "apple" },
    { id: "banana" },
    { id: "chair" },
    { id: "desk" },
  ];
  const firstRound = buildRoundOptions(words, words[0], 3, null, () => 0);
  const secondRound = buildRoundOptions(
    words,
    words[1],
    3,
    firstRound.correctIndex,
    () => 0,
  );

  assert.equal(firstRound.correctIndex, 0);
  assert.equal(secondRound.correctIndex, 1);
  assert.notEqual(firstRound.correctIndex, secondRound.correctIndex);
});
