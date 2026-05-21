// src/controllers/game.controller.js
const Course = require("../models/Course");
const gameService = require("../services/game.service");
const { generateTTSAudio } = require("../utils/tts");

const AUDIO_CHOICE_OPTION_COUNT = 3;
const AUDIO_CHOICE_ROUND_COUNT = 5;
const AUDIO_CHOICE_ROUND_TIMEOUT_MS = 7000;
const AUDIO_CHOICE_TIMEOUT_GRACE_MS = 500;
const audioChoiceSessions = new Map();
const audioChoiceAudioCache = new Map();

function getSessionId(req) {
  return (
    req.headers["x-session-id"] ||
    req.body.sessionId ||
    (req.user && req.user._id && req.user._id.toString())
  );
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

function isPlayableAudioChoiceWord(value) {
  const wordCount = getWordCount(value);
  return wordCount > 0 && wordCount <= 2;
}

function getAudioChoiceVideoWords(video) {
  const words = (Array.isArray(video.words) ? video.words : [])
    .filter(
      (word) => typeof word === "string" && isPlayableAudioChoiceWord(word),
    )
    .map((word) => word.trim());

  if (words.length > 0) {
    return words;
  }

  return typeof video.title === "string" &&
    isPlayableAudioChoiceWord(video.title)
    ? [video.title.trim()]
    : [];
}

function getUniqueAudioChoiceWords(words) {
  const seen = new Set();
  const result = [];

  words.forEach((word) => {
    const normalized = normalizeText(word);

    if (!normalized || seen.has(normalized)) {
      return;
    }

    seen.add(normalized);
    result.push({
      id: normalized,
      text: word.trim(),
      normalized,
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
  const cacheKey = normalizeText(word);

  if (audioChoiceAudioCache.has(cacheKey)) {
    return audioChoiceAudioCache.get(cacheKey);
  }

  const audio = await generateTTSAudio(word);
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

    const promise = getAudioChoiceAudio(word.text);
    promise.catch(() => {});
    promises.set(cacheKey, promise);
  });

  return promises;
}

async function getAudioChoiceRoundAudio(session, target) {
  const cacheKey = normalizeText(target.text);
  const promise = session.audioPromises && session.audioPromises.get(cacheKey);

  return promise || getAudioChoiceAudio(target.text);
}

function buildAudioChoiceOptions(allWords, target) {
  const distractors = sampleItems(
    allWords.filter((word) => word.normalized !== target.normalized),
    AUDIO_CHOICE_OPTION_COUNT - 1,
  );

  return shuffleArray([target, ...distractors]).map((word) => ({
    id: word.id,
    text: word.text,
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

  const target = session.roundTargets[session.roundIndex];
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
      options,
    },
  };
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

    let roundTargets = sampleItems(
      allWords,
      Math.min(AUDIO_CHOICE_ROUND_COUNT, allWords.length),
    );

    if (roundTargets.length < AUDIO_CHOICE_ROUND_COUNT) {
      roundTargets = Array.from(
        { length: AUDIO_CHOICE_ROUND_COUNT },
        (_value, index) => allWords[index % allWords.length],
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

    audioChoiceSessions.set(sessionId, session);

    const result = await buildAudioChoiceRound(session);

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
    const session = audioChoiceSessions.get(sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "Audio choice game session not found",
        },
      });
    }

    const timeoutGameOver = applyAudioChoiceTimeout(session);

    if (timeoutGameOver) {
      return res.status(200).json({
        success: true,
        data: {
          sessionId,
          gameOver: timeoutGameOver,
        },
      });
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
      return res.status(200).json({
        success: true,
        data: {
          sessionId,
          isCorrect: false,
          gameOver: buildAudioChoiceGameOver(session, "lost", "wrong_answer"),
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
    const session = audioChoiceSessions.get(sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "Audio choice game session not found",
        },
      });
    }

    const timeoutGameOver = applyAudioChoiceTimeout(session);

    if (timeoutGameOver) {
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

//hi

async function stopAudioChoiceGame(req, res, next) {
  try {
    const sessionId = getSessionId(req);
    const session = audioChoiceSessions.get(sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "Audio choice game session not found",
        },
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        sessionId,
        gameOver: buildAudioChoiceGameOver(session, "stopped", "stopped"),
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
};
