require("dotenv").config();

const mongoose = require("mongoose");
const Course = require("../src/models/Course");
const { uploadBufferToS3 } = require("../src/middleware/upload");
const {
  generateTTSAudioBuffer,
  getTTSLogSummary,
} = require("../src/utils/tts");

const AUDIO_FOLDER = "audio-choice/words/audio";
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 1_000;

function hasFlag(name) {
  return process.argv.slice(2).includes(name);
}

function isTruthyEnv(value) {
  return ["1", "true", "yes"].includes(String(value || "").toLowerCase());
}

const FORCE_REGENERATE =
  hasFlag("--force") || isTruthyEnv(process.env.AUDIO_CHOICE_FORCE_REGENERATE);

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]|_/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getWordText(word) {
  if (typeof word === "string") {
    return word.trim();
  }

  if (!word || typeof word !== "object") {
    return "";
  }

  return String(word.text || word.word || word.name || "").trim();
}

function getWordAudio(word) {
  if (!word || typeof word !== "object") {
    return "";
  }

  return String(word.audio || word.audioUrl || "").trim();
}

function isPlayableWord(text) {
  return normalizeText(text).split(" ").filter(Boolean).length === 1;
}

function toWordObject(word, text, audio) {
  if (word && typeof word === "object" && !Array.isArray(word)) {
    return {
      ...word,
      text,
      audio,
    };
  }

  return {
    text,
    image: "",
    audio,
  };
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function generateAndUploadAudio(text, normalized) {
  let lastError;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const buffer = await generateTTSAudioBuffer(text);
      return await uploadBufferToS3(
        buffer,
        AUDIO_FOLDER,
        "audio/mpeg",
        `${normalized}.mp3`,
      );
    } catch (error) {
      lastError = error;

      if (attempt < MAX_ATTEMPTS) {
        console.warn(
          `${text}: attempt ${attempt} failed (${error.message}); retrying`,
        );
        await wait(RETRY_DELAY_MS * attempt);
      }
    }
  }

  throw lastError;
}

function collectWordReferences(courses) {
  const referencesByWord = new Map();
  const knownAudioByWord = new Map();

  courses.forEach((course) => {
    (course.course_videos || []).forEach((video, videoIndex) => {
      const words = Array.isArray(video.words) ? video.words : [];
      const usesTitleFallback = words.length === 0 && isPlayableWord(video.title);

      if (usesTitleFallback) {
        words.push({
          text: video.title.trim(),
          image: "",
          audio: "",
        });
      }

      words.forEach((word, wordIndex) => {
        const text = getWordText(word);
        const normalized = normalizeText(text);

        if (!normalized || !isPlayableWord(text)) {
          return;
        }

        if (!referencesByWord.has(normalized)) {
          referencesByWord.set(normalized, []);
        }

        referencesByWord.get(normalized).push({
          course,
          videoIndex,
          wordIndex,
          word,
          text,
          usesTitleFallback,
        });

        const audio = getWordAudio(word);
        if (audio && !knownAudioByWord.has(normalized)) {
          knownAudioByWord.set(normalized, audio);
        }
      });
    });
  });

  return { referencesByWord, knownAudioByWord };
}

async function persistAudio(references, audio) {
  const operationsByCourse = new Map();

  references.forEach((reference) => {
    const courseId = reference.course._id.toString();
    if (!operationsByCourse.has(courseId)) {
      operationsByCourse.set(courseId, {
        course: reference.course,
        set: {},
      });
    }

    const nextWord = toWordObject(reference.word, reference.text, audio);
    const set = operationsByCourse.get(courseId).set;

    if (reference.usesTitleFallback) {
      set[`course_videos.${reference.videoIndex}.words`] = [nextWord];
    } else {
      set[
        `course_videos.${reference.videoIndex}.words.${reference.wordIndex}`
      ] = nextWord;
    }
  });

  for (const { course, set } of operationsByCourse.values()) {
    await Course.updateOne(
      { _id: course._id },
      { $set: set },
      { runValidators: false },
    );
  }
}

async function main() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured");
  }

  await mongoose.connect(process.env.MONGODB_URI);

  const courses = await Course.find({}).lean();
  const { referencesByWord, knownAudioByWord } =
    collectWordReferences(courses);
  const entries = [...referencesByWord.entries()];
  let generated = 0;
  let reused = 0;
  let failed = 0;

  console.log(`Found ${entries.length} unique playable words`);
  console.log(`TTS config: ${JSON.stringify(getTTSLogSummary())}`);
  console.log(`Force regenerate: ${FORCE_REGENERATE ? "yes" : "no"}`);

  for (let index = 0; index < entries.length; index += 1) {
    const [normalized, references] = entries[index];
    const text = references[0].text;
    let audio = knownAudioByWord.get(normalized);
    let status = "generated";

    try {
      if (audio && !FORCE_REGENERATE) {
        reused += 1;
        status = "reused";
      } else {
        audio = await generateAndUploadAudio(text, normalized);
        generated += 1;
      }

      await persistAudio(references, audio);
      console.log(`[${index + 1}/${entries.length}] ${text}: ${status}`);
    } catch (error) {
      failed += 1;
      console.error(
        `[${index + 1}/${entries.length}] ${text}: ${error.message}`,
      );
    }
  }

  console.log(
    `Done. Generated: ${generated}, reused: ${reused}, failed: ${failed}`,
  );

  if (failed > 0) {
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main()
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await mongoose.disconnect();
    });
}

module.exports = {
  collectWordReferences,
  getWordAudio,
  getWordText,
  generateAndUploadAudio,
  isPlayableWord,
  normalizeText,
  persistAudio,
  toWordObject,
};
