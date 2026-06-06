// src/controllers/game.controller.js
const Course = require("../models/Course");
const gameService = require("../services/game.service");
const { getRedisClient } = require("../config/redis");
const { generateTTSAudio } = require("../utils/tts");
const {
  uploadBufferToS3,
  deleteS3ObjectByUrl,
} = require("../middleware/upload");

const AUDIO_CHOICE_OPTION_COUNT = 3;
const AUDIO_CHOICE_ROUND_COUNT = 5;
const AUDIO_CHOICE_ROUND_TIMEOUT_MS = 5000;
const AUDIO_CHOICE_TIMEOUT_GRACE_MS = 500;
const AUDIO_CHOICE_SESSION_TTL = 30 * 60;
const audioChoiceSessions = new Map();
const audioChoiceAudioCache = new Map();

function getSessionId(req) {
  return (
    req.headers["x-session-id"] ||
    req.body.sessionId ||
    (req.user && req.user._id && req.user._id.toString())
  );
}

function getAudioChoiceSessionKey(sessionId) {
  return `audio-choice-session:${sessionId}`;
}

function getAudioChoiceSessionFromCache(sessionId) {
  return normalizeAudioChoiceSession(
    audioChoiceSessions.get(sessionId) || null,
  );
}

function normalizeAudioChoiceSession(session) {
  if (!session || typeof session !== "object") {
    return null;
  }

  const normalizedSession = { ...session };

  if (!(normalizedSession.audioPromises instanceof Map)) {
    delete normalizedSession.audioPromises;
  }

  return normalizedSession;
}

function serializeAudioChoiceSession(session) {
  const normalizedSession = normalizeAudioChoiceSession(session);

  if (!normalizedSession) {
    return null;
  }

  return JSON.stringify(normalizedSession);
}

async function getAudioChoiceSession(sessionId) {
  if (!sessionId) {
    return null;
  }

  try {
    const redis = getRedisClient();
    const raw = await redis.get(getAudioChoiceSessionKey(sessionId));

    if (!raw) {
      return getAudioChoiceSessionFromCache(sessionId);
    }

    const session = normalizeAudioChoiceSession(JSON.parse(raw));
    audioChoiceSessions.set(sessionId, session);

    return session;
  } catch (_error) {
    return getAudioChoiceSessionFromCache(sessionId);
  }
}

async function setAudioChoiceSession(sessionId, session) {
  if (!sessionId || !session) {
    return;
  }

  audioChoiceSessions.set(sessionId, session);

  try {
    const redis = getRedisClient();
    const serializedSession = serializeAudioChoiceSession(session);

    if (!serializedSession) {
      return;
    }

    await redis.setEx(
      getAudioChoiceSessionKey(sessionId),
      AUDIO_CHOICE_SESSION_TTL,
      serializedSession,
    );
  } catch (error) {
    console.warn(
      `[Audio Choice] Failed to persist session ${sessionId}:`,
      error.message,
    );
  }
}

function sendAudioChoiceSessionNotFound(res, sessionId) {
  return res.status(404).json({
    success: false,
    error: {
      code: "NOT_FOUND",
      message:
        "Audio choice game session not found. Reuse the same x-session-id for start/select/state/stop. The session is stored in Redis with a memory fallback.",
      sessionId: sessionId || null,
    },
  });
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]|_/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getWordCount(value) {
  return normalizeText(value).split(" ").filter(Boolean).length;
}

function getAudioChoiceWordText(word) {
  if (typeof word === "string") {
    return word;
  }

  if (!word || typeof word !== "object") {
    return "";
  }

  return word.text || word.word || word.name || "";
}

function getAudioChoiceWordImage(word) {
  if (!word || typeof word !== "object") {
    return "";
  }

  return word.image || word.imageUrl || word.img || "";
}

function getAudioChoiceWordAudio(word) {
  if (!word || typeof word !== "object") {
    return "";
  }

  return word.audio || word.audioUrl || "";
}

function isPlayableAudioChoiceWord(value) {
  const wordCount = getWordCount(getAudioChoiceWordText(value));
  return wordCount === 1;
}

function getAudioChoiceVideoWords(video) {
  const words = (Array.isArray(video.words) ? video.words : [])
    .filter((word) => isPlayableAudioChoiceWord(word))
    .map((word) => ({
      text: getAudioChoiceWordText(word).trim(),
      image: getAudioChoiceWordImage(word),
      audio: getAudioChoiceWordAudio(word),
    }));

  if (words.length > 0) {
    return words;
  }

  return typeof video.title === "string" &&
    isPlayableAudioChoiceWord(video.title)
    ? [{ text: video.title.trim(), image: "", audio: "" }]
    : [];
}

function getUniqueAudioChoiceWords(words) {
  const seen = new Set();
  const result = [];

  words.forEach((word) => {
    const text = getAudioChoiceWordText(word).trim();
    const normalized = normalizeText(text);

    if (!normalized || seen.has(normalized)) {
      if (normalized) {
        const existing = result.find((item) => item.normalized === normalized);

        if (existing) {
          existing.image = existing.image || getAudioChoiceWordImage(word);
          existing.audio = existing.audio || getAudioChoiceWordAudio(word);
        }
      }
      return;
    }

    seen.add(normalized);
    result.push({
      id: normalized,
      text,
      normalized,
      image: getAudioChoiceWordImage(word),
      audio: getAudioChoiceWordAudio(word),
    });
  });

  return result;
}

function shuffleArray(items) {
  const copy = [...items];

  for (let index = copy.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[randomIndex]] = [copy[randomIndex], copy[index]];
  }

  return copy;
}

function sampleItems(items, count) {
  return shuffleArray(items).slice(0, count);
}

function hasAudioChoiceImage(word) {
  return Boolean(word && typeof word.image === "string" && word.image.trim());
}

async function getAllAudioChoiceWords() {
  const courses = await Course.find({ isActive: true })
    .select("course_videos.title course_videos.words")
    .lean();

  const words = courses.flatMap((course) =>
    (course.course_videos || []).flatMap(getAudioChoiceVideoWords),
  );

  return getUniqueAudioChoiceWords(words);
}

async function getAudioChoiceAudio(word) {
  if (word && typeof word === "object" && word.audio) {
    return word.audio;
  }

  const text = getAudioChoiceWordText(word);
  const cacheKey = normalizeText(text);

  if (audioChoiceAudioCache.has(cacheKey)) {
    return audioChoiceAudioCache.get(cacheKey);
  }

  const audio = await generateTTSAudio(text);
  audioChoiceAudioCache.set(cacheKey, audio);

  return audio;
}

function warmAudioChoiceAudios(words) {
  const promises = new Map();

  words.forEach((word) => {
    const cacheKey = normalizeText(word.text);

    if (promises.has(cacheKey)) {
      return;
    }

    const promise = getAudioChoiceAudio(word);
    promise.catch(() => {});
    promises.set(cacheKey, promise);
  });

  return promises;
}

async function getAudioChoiceRoundAudio(session, target) {
  const cacheKey = normalizeText(target.text);
  const promise = session.audioPromises && session.audioPromises.get(cacheKey);

  return promise || getAudioChoiceAudio(target);
}

function buildAudioChoiceOptions(allWords, target) {
  const distractors = sampleItems(
    allWords.filter((word) => word.normalized !== target.normalized),
    AUDIO_CHOICE_OPTION_COUNT - 1,
  );

  return shuffleArray([target, ...distractors]).map((word) => ({
    id: word.id,
    text: word.text,
    image: word.image || "",
  }));
}

function buildAudioChoiceGameOver(session, status, reason) {
  session.status = status;

  return {
    status,
    reason,
    roundIndex: session.roundIndex,
    totalRounds: AUDIO_CHOICE_ROUND_COUNT,
    correctAnswerId: session.currentRound ? session.currentRound.target.id : "",
    correctAnswerText: session.currentRound
      ? session.currentRound.target.text
      : "",
    correctAnswerImage: session.currentRound
      ? session.currentRound.target.image || ""
      : "",
  };
}

function applyAudioChoiceTimeout(session) {
  if (
    session &&
    session.status === "playing" &&
    session.expiresAt &&
    Date.now() > session.expiresAt + AUDIO_CHOICE_TIMEOUT_GRACE_MS
  ) {
    return buildAudioChoiceGameOver(session, "lost", "timeout");
  }

  return null;
}

async function buildAudioChoiceRound(session) {
  if (session.roundIndex >= AUDIO_CHOICE_ROUND_COUNT) {
    return {
      gameOver: buildAudioChoiceGameOver(session, "won", "completed"),
    };
  }

  let target = session.roundTargets[session.roundIndex];

  if (!hasAudioChoiceImage(target)) {
    const targetWords = session.allWords.filter(hasAudioChoiceImage);
    target = sampleItems(targetWords, 1)[0];

    if (!target) {
      throw new Error("No playable words with images are available");
    }

    session.roundTargets[session.roundIndex] = target;
  }

  const options = buildAudioChoiceOptions(session.allWords, target);
  const audio = await getAudioChoiceRoundAudio(session, target);
  const now = Date.now();

  session.expiresAt = now + AUDIO_CHOICE_ROUND_TIMEOUT_MS;
  session.currentRound = {
    target,
    options,
  };

  return {
    round: {
      status: session.status,
      roundIndex: session.roundIndex,
      roundNumber: session.roundIndex + 1,
      totalRounds: AUDIO_CHOICE_ROUND_COUNT,
      secondsLimit: AUDIO_CHOICE_ROUND_TIMEOUT_MS / 1000,
      expiresAt: new Date(session.expiresAt).toISOString(),
      audio,
      correctAnswerId: target.id,
      correctAnswerText: target.text,
      correctAnswerImage: target.image || "",
      options,
    },
  };
}

function getVideoByRequest(course, body) {
  if (body.videoId) {
    return course.course_videos.id(body.videoId);
  }

  if (body.videoIndex !== undefined) {
    const index = Number(body.videoIndex);

    if (Number.isInteger(index) && index >= 0) {
      return course.course_videos[index];
    }
  }

  return null;
}

function normalizeWordEntryForAssets(word) {
  if (typeof word === "string") {
    return { text: word.trim(), image: "", audio: "" };
  }

  return {
    ...word,
    text: getAudioChoiceWordText(word).trim(),
    image: getAudioChoiceWordImage(word),
    audio: getAudioChoiceWordAudio(word),
  };
}

async function updateAudioChoiceWordAsset(req, res, next, assetType) {
  try {
    const { courseId, word } = req.body;

    if (!courseId) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "courseId is required",
        },
      });
    }

    if (!word || typeof word !== "string" || !word.trim()) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "word is required",
        },
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: `${assetType} file is required`,
        },
      });
    }

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "Course not found",
        },
      });
    }

    const video = getVideoByRequest(course, req.body);

    if (!video) {
      return res.status(404).json({
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "Course video not found. Send videoId or videoIndex",
        },
      });
    }

    if (!Array.isArray(video.words)) {
      video.words = [];
    }

    const targetNormalized = normalizeText(word);
    let wordIndex = video.words.findIndex(
      (entry) =>
        normalizeText(getAudioChoiceWordText(entry)) === targetNormalized,
    );

    if (wordIndex === -1) {
      const titleMatchesWord =
        typeof video.title === "string" &&
        isPlayableAudioChoiceWord(video.title) &&
        normalizeText(video.title) === targetNormalized;

      if (!titleMatchesWord) {
        return res.status(404).json({
          success: false,
          error: {
            code: "NOT_FOUND",
            message: "Word not found in course video",
          },
        });
      }

      video.words.push({ text: video.title.trim(), image: "", audio: "" });
      wordIndex = video.words.length - 1;
    }

    const folder =
      assetType === "image"
        ? "audio-choice/words/images"
        : "audio-choice/words/audio";
    const fileUrl = await uploadBufferToS3(
      req.file.buffer,
      folder,
      req.file.mimetype,
      req.file.originalname,
    );
    const nextWord = normalizeWordEntryForAssets(video.words[wordIndex]);
    const previousUrl = nextWord[assetType];
    const videoIndex = course.course_videos.indexOf(video);

    nextWord[assetType] = fileUrl;

    if (videoIndex === -1) {
      await deleteS3ObjectByUrl(fileUrl).catch(() => {});

      return res.status(404).json({
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "Course video not found",
        },
      });
    }

    try {
      const updateResult = await Course.updateOne(
        { _id: course._id },
        {
          $set: {
            [`course_videos.${videoIndex}.words.${wordIndex}`]: nextWord,
          },
        },
        { runValidators: false },
      );

      if (updateResult.matchedCount !== 1) {
        throw new Error("Course was not found while updating word asset");
      }
    } catch (updateError) {
      await deleteS3ObjectByUrl(fileUrl).catch(() => {});
      throw updateError;
    }

    if (previousUrl) {
      await deleteS3ObjectByUrl(previousUrl).catch((deleteError) => {
        console.warn(
          "Failed to delete previous audio choice asset:",
          deleteError,
        );
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        courseId: course._id,
        videoId: video._id,
        word: nextWord,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function uploadAudioChoiceWordImage(req, res, next) {
  return updateAudioChoiceWordAsset(req, res, next, "image");
}

async function uploadAudioChoiceWordAudio(req, res, next) {
  return updateAudioChoiceWordAsset(req, res, next, "audio");
}

async function playRound(req, res, next) {
  try {
    const result = await gameService.playRound({
      ...req.body,
      sessionId: getSessionId(req),
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

async function resetGame(req, res, next) {
  try {
    const result = await gameService.resetGame({
      sessionId: getSessionId(req),
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

async function startAudioChoiceGame(req, res, next) {
  try {
    const sessionId = getSessionId(req);
    const allWords = await getAllAudioChoiceWords();

    if (allWords.length < AUDIO_CHOICE_OPTION_COUNT) {
      return res.status(400).json({
        success: false,
        error: {
          code: "NOT_ENOUGH_WORDS",
          message: "At least three playable words are required",
        },
      });
    }

    const targetWords = allWords.filter(hasAudioChoiceImage);

    if (targetWords.length === 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: "NO_WORDS_WITH_IMAGES",
          message: "At least one playable word with an image is required",
        },
      });
    }

    let roundTargets = sampleItems(
      targetWords,
      Math.min(AUDIO_CHOICE_ROUND_COUNT, targetWords.length),
    );

    if (roundTargets.length < AUDIO_CHOICE_ROUND_COUNT) {
      roundTargets = Array.from(
        { length: AUDIO_CHOICE_ROUND_COUNT },
        (_value, index) => targetWords[index % targetWords.length],
      );
    }

    const session = {
      sessionId,
      status: "playing",
      allWords,
      roundTargets,
      audioPromises: warmAudioChoiceAudios(roundTargets),
      roundIndex: 0,
      currentRound: null,
      expiresAt: null,
    };

    const result = await buildAudioChoiceRound(session);
    await setAudioChoiceSession(sessionId, session);

    return res.status(200).json({
      success: true,
      data: {
        sessionId,
        ...result,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function selectAudioChoiceWord(req, res, next) {
  try {
    const sessionId = getSessionId(req);
    const session = await getAudioChoiceSession(sessionId);

    if (!session) {
      return sendAudioChoiceSessionNotFound(res, sessionId);
    }

    if (session.status !== "playing" || !session.currentRound) {
      return res.status(200).json({
        success: true,
        data: {
          sessionId,
          gameOver: {
            status: session.status,
            reason: "already_finished",
            roundIndex: session.roundIndex,
            totalRounds: AUDIO_CHOICE_ROUND_COUNT,
          },
        },
      });
    }

    const selectedId = normalizeText(req.body.wordId || req.body.word || "");
    const correctId = session.currentRound.target.id;
    const requestedRoundIndex =
      req.body.roundIndex === undefined ? null : Number(req.body.roundIndex);

    if (
      requestedRoundIndex !== null &&
      requestedRoundIndex !== session.roundIndex
    ) {
      return res.status(200).json({
        success: true,
        data: {
          sessionId,
          stale: true,
          message: "Selection ignored because it belongs to an old round",
          roundIndex: session.roundIndex,
          totalRounds: AUDIO_CHOICE_ROUND_COUNT,
          expiresAt: session.expiresAt
            ? new Date(session.expiresAt).toISOString()
            : null,
          currentRound: {
            options: session.currentRound.options,
          },
        },
      });
    }

    if (selectedId !== correctId) {
      const gameOver = buildAudioChoiceGameOver(
        session,
        "lost",
        "wrong_answer",
      );

      await setAudioChoiceSession(sessionId, session);

      return res.status(200).json({
        success: true,
        data: {
          sessionId,
          isCorrect: false,
          gameOver,
        },
      });
    }

    const result = {
      isCorrect: true,
      roundIndex: session.roundIndex,
      selectedId,
      correctAnswerId: correctId,
    };

    session.roundIndex += 1;
    const nextRound = await buildAudioChoiceRound(session);
    await setAudioChoiceSession(sessionId, session);

    return res.status(200).json({
      success: true,
      data: {
        sessionId,
        result,
        ...nextRound,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function getAudioChoiceState(req, res, next) {
  try {
    const sessionId = getSessionId(req);
    const session = await getAudioChoiceSession(sessionId);

    if (!session) {
      return sendAudioChoiceSessionNotFound(res, sessionId);
    }

    const timeoutGameOver = applyAudioChoiceTimeout(session);

    if (timeoutGameOver) {
      await setAudioChoiceSession(sessionId, session);
      return res.status(200).json({
        success: true,
        data: {
          sessionId,
          gameOver: timeoutGameOver,
        },
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        sessionId,
        status: session.status,
        roundIndex: session.roundIndex,
        totalRounds: AUDIO_CHOICE_ROUND_COUNT,
        expiresAt: session.expiresAt
          ? new Date(session.expiresAt).toISOString()
          : null,
        currentRound: session.currentRound
          ? {
              options: session.currentRound.options,
            }
          : null,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function stopAudioChoiceGame(req, res, next) {
  try {
    const sessionId = getSessionId(req);
    const session = await getAudioChoiceSession(sessionId);

    if (!session) {
      return sendAudioChoiceSessionNotFound(res, sessionId);
    }

    const gameOver = buildAudioChoiceGameOver(session, "stopped", "stopped");

    await setAudioChoiceSession(sessionId, session);

    return res.status(200).json({
      success: true,
      data: {
        sessionId,
        gameOver,
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  playRound: playRound,
  resetGame: resetGame,
  startAudioChoiceGame: startAudioChoiceGame,
  selectAudioChoiceWord: selectAudioChoiceWord,
  getAudioChoiceState: getAudioChoiceState,
  stopAudioChoiceGame: stopAudioChoiceGame,
  uploadAudioChoiceWordImage: uploadAudioChoiceWordImage,
  uploadAudioChoiceWordAudio: uploadAudioChoiceWordAudio,
};
