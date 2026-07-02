const Course = require("../models/Course");

const targetCourses = [
  "greeting",
  "greetings",
  "greetting",
  "greettings",
  "food",
  "foods",
];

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
    const courses = await Course.find({ isActive: true })
      .select("title course_videos.words")
      .lean();
    const words = new Set();

    for (const course of courses.filter(isTargetCourse)) {
      for (const video of course.course_videos || []) {
        for (const word of video.words || []) {
          const text = getWordText(word);

          if (text) {
            words.add(text);
          }
        }
      }
    }

    res.json({ words: [...words] });
  } catch (error) {
    next(error);
  }
};
