const Course = require("../models/Course");
const GameType = require("../models/GameType");
const DailyOpen = require("../models/DailyOpen");

const targetCourses = [
  "food",
  "foods",
  "fruit",
  "fruits",
  "vegetables",
  "vegetable",
  "toys",
  "toy",
  "animal",
  "animals",
  "clothe",
  "clothes",
];

const alphabet = "abcdefghijklmnopqrstuvwxyz";

function shuffle(array) {
  const arr = [...array];

  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    [arr[i], arr[j]] = [arr[j], arr[i]];
  }

  return arr;
}

function normalizeText(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function isTargetCourse(course) {
  const title = normalizeText(course.title);

  return targetCourses.some((courseName) => title.includes(courseName));
}

function getWordText(word) {
  if (typeof word === "string") {
    return word.trim();
  }

  if (word && typeof word === "object") {
    return String(word.text || word.word || word.name || "").trim();
  }

  return "";
}

exports.words = async (req, res, next) => {
  try {
    console.log(`[STATS] carGame words endpoint hit`);
    GameType.findOneAndUpdate(
      { identifier: 'car_game' },
      { $inc: { opens: 1 } },
    ).catch(() => {});
    const today = new Date().toISOString().slice(0, 10);
    DailyOpen.findOneAndUpdate(
      { identifier: 'car_game', date: today },
      { $inc: { count: 1 } },
      { upsert: true },
    ).catch(() => {});

    const courses = await Course.find({ isActive: true })
      .select("title course_videos.words")
      .lean();
    const words = new Set();

    for (const course of courses.filter(isTargetCourse)) {
      for (const video of course.course_videos || []) {
        for (const word of video.words || []) {
          const text = getWordText(word);

          if (text) {
            words.add(text.toLowerCase());
          }
        }
      }
    }

    const allWords = [...words];

    const selectedWords = shuffle(allWords).slice(0, 5);

    const target_words = selectedWords.map((word) => {
      const correctLetters = word.split("");

      const extraLetters = [];

      while (extraLetters.length < 4) {
        const randomLetter =
          alphabet[Math.floor(Math.random() * alphabet.length)];

        extraLetters.push(randomLetter);
      }

      const mixed = [];

      const extras = shuffle(extraLetters);

      for (const letter of correctLetters) {
        if (extras.length > 0) mixed.push(extras.pop());

        mixed.push(letter);
      }

      while (extras.length > 0) {
        mixed.push(extras.pop());
      }

      return {
        word,

        letters: mixed,
      };
    });

    res.json({ words: [...words], target_words });
  } catch (error) {
    next(error);
  }
};
