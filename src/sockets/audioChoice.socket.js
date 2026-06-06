const Course = require("../models/Course");
const { generateTTSAudio } = require("../utils/tts");

const OPTION_COUNT = 3;
const ROUND_COUNT = 5;
const ROUND_TIMEOUT_MS = 5000;
const audioCache = new Map();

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

function getWordText(word) {
  if (typeof word === "string") {
    return word;
  }

  if (!word || typeof word !== "object") {
    return "";
  }

  return word.text || word.word || word.name || "";
}

function getWordImage(word) {
  if (!word || typeof word !== "object") {
    return "";
  }

  return word.image || word.imageUrl || word.img || "";
}

function getWordAudio(word) {
  if (!word || typeof word !== "object") {
    return "";
  }

  return word.audio || word.audioUrl || "";
}

function isPlayableWord(value) {
  const wordCount = getWordCount(getWordText(value));
  return wordCount === 1;
}

function getVideoWords(video) {
  const words = (Array.isArray(video.words) ? video.words : [])
    .filter((word) => isPlayableWord(word))
    .map((word) => ({
      text: getWordText(word).trim(),
      image: getWordImage(word),
      audio: getWordAudio(word),
    }));

  if (words.length > 0) {
    return words;
  }

  return typeof video.title === "string" && isPlayableWord(video.title)
    ? [{ text: video.title.trim(), image: "", audio: "" }]
    : [];
}

function getUniqueWords(words) {
  const seen = new Set();
  const result = [];

  words.forEach((word) => {
    const text = getWordText(word).trim();
    const normalized = normalizeText(text);

    if (!normalized || seen.has(normalized)) {
      if (normalized) {
        const existing = result.find((item) => item.normalized === normalized);

        if (existing) {
          existing.image = existing.image || getWordImage(word);
          existing.audio = existing.audio || getWordAudio(word);
        }
      }
      return;
    }

    seen.add(normalized);
    result.push({
      id: normalized,
      text,
      normalized,
      image: getWordImage(word),
      audio: getWordAudio(word),
    });
  });

  return result;
}

function shuffle(items) {
  const copy = [...items];

  for (let index = copy.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[randomIndex]] = [copy[randomIndex], copy[index]];
  }

  return copy;
}

function sample(items, count) {
  return shuffle(items).slice(0, count);
}

function hasImage(word) {
  return Boolean(word && typeof word.image === "string" && word.image.trim());
}

async function getAllPlayableWords() {
  const courses = await Course.find({ isActive: true })
    .select("course_videos.title course_videos.words")
    .lean();

  const words = courses.flatMap((course) =>
    (course.course_videos || []).flatMap(getVideoWords),
  );

  return getUniqueWords(words);
}

async function getAudioForWord(word) {
  if (word && typeof word === "object" && word.audio) {
    return word.audio;
  }

  const text = getWordText(word);
  const cacheKey = normalizeText(text);

  if (audioCache.has(cacheKey)) {
    return audioCache.get(cacheKey);
  }

  const audio = await generateTTSAudio(text);
  audioCache.set(cacheKey, audio);

  return audio;
}

function warmAudios(words) {
  const promises = new Map();

  words.forEach((word) => {
    const cacheKey = normalizeText(word.text);

    if (promises.has(cacheKey)) {
      return;
    }

    const promise = getAudioForWord(word);
    promise.catch(() => {});
    promises.set(cacheKey, promise);
  });

  return promises;
}

async function getRoundAudio(gameState, target) {
  const cacheKey = normalizeText(target.text);
  const promise =
    gameState.audioPromises && gameState.audioPromises.get(cacheKey);

  return promise || getAudioForWord(target);
}

function buildRoundOptions(allWords, target) {
  const distractors = sample(
    allWords.filter((word) => word.normalized !== target.normalized),
    OPTION_COUNT - 1,
  );

  return shuffle([target, ...distractors]).map((word) => ({
    id: word.id,
    text: word.text,
    image: word.image || "",
  }));
}

module.exports = (io) => {
  io.on("connection", (socket) => {
    let gameState = null;
    let timeoutId = null;

    function clearRoundTimeout() {
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    }

    function emitGameOver(status, reason) {
      if (!gameState || gameState.status !== "playing") {
        return;
      }

      gameState.status = status;
      clearRoundTimeout();

      socket.emit("audio-choice-game-over", {
        status,
        reason,
        roundIndex: gameState.roundIndex,
        totalRounds: ROUND_COUNT,
        correctAnswerId: gameState.currentRound
          ? gameState.currentRound.target.id
          : "",
        correctAnswerText: gameState.currentRound
          ? gameState.currentRound.target.text
          : "",
        correctAnswerImage: gameState.currentRound
          ? gameState.currentRound.target.image || ""
          : "",
      });
    }

    async function emitRound() {
      if (!gameState || gameState.status !== "playing") {
        return;
      }

      clearRoundTimeout();

      if (gameState.roundIndex >= ROUND_COUNT) {
        emitGameOver("won", "completed");
        return;
      }

      const target = gameState.roundTargets[gameState.roundIndex];
      const options = buildRoundOptions(gameState.allWords, target);
      const audio = await getRoundAudio(gameState, target);

      gameState.currentRound = {
        target,
        options,
      };

      socket.emit("audio-choice-round", {
        status: gameState.status,
        roundIndex: gameState.roundIndex,
        roundNumber: gameState.roundIndex + 1,
        totalRounds: ROUND_COUNT,
        secondsLimit: ROUND_TIMEOUT_MS / 1000,
        audio,
        correctAnswerId: target.id,
        correctAnswerText: target.text,
        correctAnswerImage: target.image || "",
        options,
      });

      timeoutId = setTimeout(() => {
        emitGameOver("lost", "timeout");
      }, ROUND_TIMEOUT_MS);
    }

    socket.on("audio-choice-start-game", async () => {
      try {
        clearRoundTimeout();

        const allWords = await getAllPlayableWords();

        if (allWords.length < OPTION_COUNT) {
          socket.emit("audio-choice-error", {
            message: "At least three playable words are required",
          });
          return;
        }

        const targetWords = allWords.filter(hasImage);

        if (targetWords.length === 0) {
          socket.emit("audio-choice-error", {
            message: "At least one playable word with an image is required",
          });
          return;
        }

        gameState = {
          status: "playing",
          allWords,
          roundTargets: sample(
            targetWords,
            Math.min(ROUND_COUNT, targetWords.length),
          ),
          audioPromises: null,
          roundIndex: 0,
          currentRound: null,
        };

        if (gameState.roundTargets.length < ROUND_COUNT) {
          gameState.roundTargets = Array.from(
            { length: ROUND_COUNT },
            (_, index) => targetWords[index % targetWords.length],
          );
        }

        gameState.audioPromises = warmAudios(gameState.roundTargets);

        await emitRound();
      } catch (error) {
        socket.emit("audio-choice-error", {
          message: error.message || "Could not start audio choice game",
        });
      }
    });

    socket.on("audio-choice-select-word", async (payload = {}) => {
      if (
        !gameState ||
        gameState.status !== "playing" ||
        !gameState.currentRound
      ) {
        socket.emit("audio-choice-error", {
          message: "Game has not started",
        });
        return;
      }

      const selectedId = normalizeText(payload.wordId || payload.word || "");
      const correctId = gameState.currentRound.target.id;
      const requestedRoundIndex =
        payload.roundIndex === undefined ? null : Number(payload.roundIndex);

      if (
        requestedRoundIndex !== null &&
        requestedRoundIndex !== gameState.roundIndex
      ) {
        socket.emit("audio-choice-stale-selection", {
          message: "Selection ignored because it belongs to an old round",
          roundIndex: gameState.roundIndex,
          totalRounds: ROUND_COUNT,
        });
        return;
      }

      if (selectedId !== correctId) {
        emitGameOver("lost", "wrong_answer");
        return;
      }

      clearRoundTimeout();
      socket.emit("audio-choice-result", {
        isCorrect: true,
        roundIndex: gameState.roundIndex,
        selectedId,
        correctAnswerId: correctId,
      });

      gameState.roundIndex += 1;
      await emitRound();
    });

    socket.on("audio-choice-stop-game", () => {
      emitGameOver("stopped", "stopped");
    });

    socket.on("disconnect", () => {
      clearRoundTimeout();
    });
  });
};
