const Course = require("../models/Course");
const Letter = require("../models/Letter");
const { trackGameOpen } = require("../services/statsService");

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
    trackGameOpen('car_game', 'Car Game');

    const [courses, letters] = await Promise.all([
      Course.find({ isActive: true })
        .select("title course_videos.words")
        .lean(),
      Letter.find({ isActive: true }).select("letter letter_sound").lean(),
    ]);

    const letterAudioMap = {};
    for (const l of letters) {
      if (l.letter_sound) {
        letterAudioMap[l.letter.toLowerCase()] = l.letter_sound;
      }
    }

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
        letters: mixed.map((ch) => ({
          letter: ch,
          audio: letterAudioMap[ch] || null,
        })),
      };
    });

    res.json({ words: [...words], target_words });
  } catch (error) {
    next(error);
  }
};
