const Course = require("../models/Course");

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

function isPlayableWord(value) {
  const wordCount = getWordCount(value);
  return wordCount > 0 && wordCount <= 2;
}

function normalizeWords(words) {
  return (Array.isArray(words) ? words : [])
    .map((word) => {
      if (typeof word === "string") {
        return word;
      }

      if (word && typeof word.word === "string") {
        return word.word;
      }

      return "";
    })
    .filter(isPlayableWord)
    .map(normalizeText)
    .filter(Boolean);
}

function getLessonWords(video) {
  const words = (Array.isArray(video.words) ? video.words : [])
    .filter((word) => typeof word === "string" && isPlayableWord(word))
    .map((word) => word.trim());

  if (words.length > 0) {
    return words;
  }

  return typeof video.title === "string" && isPlayableWord(video.title)
    ? [video.title.trim()]
    : [];
}

function getLevenshteinDistance(left, right) {
  const rows = left.length + 1;
  const columns = right.length + 1;
  const distances = Array.from({ length: rows }, () => Array(columns).fill(0));

  for (let row = 0; row < rows; row += 1) {
    distances[row][0] = row;
  }

  for (let column = 0; column < columns; column += 1) {
    distances[0][column] = column;
  }

  for (let row = 1; row < rows; row += 1) {
    for (let column = 1; column < columns; column += 1) {
      const cost = left[row - 1] === right[column - 1] ? 0 : 1;

      distances[row][column] = Math.min(
        distances[row - 1][column] + 1,
        distances[row][column - 1] + 1,
        distances[row - 1][column - 1] + cost,
      );
    }
  }

  return distances[left.length][right.length];
}

function getSimilarityScore(left, right) {
  if (!left && !right) {
    return 1;
  }

  if (!left || !right) {
    return 0;
  }

  return Math.max(
    0,
    1 - getLevenshteinDistance(left, right) / Math.max(left.length, right.length),
  );
}

const CORRECT_SCORE_THRESHOLD = 0.45;
const WORD_TIMEOUT_MS = 7000;

function scoreTranscript(targetWord, transcript) {
  const normalizedTarget = normalizeText(targetWord);
  const normalizedTranscript = normalizeText(transcript);
  const words = normalizedTranscript.split(" ").filter(Boolean);
  const scores = [
    getSimilarityScore(normalizedTarget, normalizedTranscript),
    ...words.map((word) => getSimilarityScore(normalizedTarget, word)),
  ];
  const score = Math.max(...scores);

  return {
    targetWord: normalizedTarget,
    transcript: normalizedTranscript,
    isCorrect: score >= CORRECT_SCORE_THRESHOLD,
    score: Number(score.toFixed(2)),
    threshold: CORRECT_SCORE_THRESHOLD,
  };
}

module.exports = (io) => {
  io.on("connection", (socket) => {
    let gameState = null;
    let timeoutId = null;

    // Extract userId from query parameters or headers if available
    const userId = socket.handshake.query.userId || socket.handshake.headers['x-user-id'];

    // Join user-specific room for targeted messaging
    if (userId) {
      socket.join(`user-${userId}`);
      console.log(`User ${userId} joined room user-${userId}`);
    }

    function clearWordTimeout() {
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    }

    function getCurrentWord() {
      return gameState && gameState.words[gameState.currentIndex]
        ? gameState.words[gameState.currentIndex]
        : "";
    }

    function emitGameState(eventName = "audio-test-game-state", extra = {}) {
      socket.emit(eventName, {
        status: gameState ? gameState.status : "idle",
        currentWord: getCurrentWord(),
        currentIndex: gameState ? gameState.currentIndex : 0,
        totalWords: gameState ? gameState.words.length : 0,
        courseId: gameState ? gameState.courseId : "",
        lessonId: gameState ? gameState.lessonId : "",
        secondsLimit: WORD_TIMEOUT_MS / 1000,
        ...extra,
      });
    }

    async function getPlayableLessons() {
      const courses = await Course.find({ isActive: true })
        .select("title order path course_videos.title course_videos.words")
        .sort({ path: 1, order: 1 })
        .lean();

      return courses.map((course) => {
        const courseId = course._id.toString();
        const words = (course.course_videos || []).flatMap(getLessonWords);

        return {
          courseId,
          courseTitle: course.title,
          lessonId: courseId,
          lessonIndex: null,
          lessonTitle: course.title,
          words,
          wordCount: words.length,
        };
      }).filter((lesson) => lesson.wordCount > 0);
    }

    async function resolveGameWords(payload) {
      if (payload.lessonId || payload.courseId) {
        const lessons = await getPlayableLessons();
        let selectedLesson = null;

        if (payload.lessonId) {
          selectedLesson = lessons.find(
            (lesson) => lesson.lessonId === String(payload.lessonId),
          );
        } else if (payload.courseId && payload.lessonIndex !== undefined) {
          selectedLesson = lessons.find(
            (lesson) =>
              lesson.courseId === String(payload.courseId) &&
              lesson.lessonIndex === Number(payload.lessonIndex),
          );
        }

        if (!selectedLesson && payload.courseId) {
          const courseLessons = lessons.filter(
            (lesson) => lesson.courseId === String(payload.courseId),
          );
          const courseWords = courseLessons.flatMap((lesson) => lesson.words);

          return {
            words: normalizeWords(courseWords),
            courseId: String(payload.courseId),
            lessonId: "",
          };
        }

        return {
          words: normalizeWords(selectedLesson ? selectedLesson.words : []),
          courseId: selectedLesson ? selectedLesson.courseId : "",
          lessonId: selectedLesson ? selectedLesson.lessonId : "",
        };
      }

      return {
        words: normalizeWords(payload.words),
        courseId: "",
        lessonId: "",
      };
    }

    function loseGame(reason) {
      if (!gameState || gameState.status !== "playing") {
        return;
      }

      gameState.status = "lost";
      clearWordTimeout();
      emitGameState("audio-test-game-over", {
        reason,
      });
    }

    function startWordTimeout() {
      clearWordTimeout();
      timeoutId = setTimeout(() => {
        loseGame("timeout");
      }, WORD_TIMEOUT_MS);
    }

    function advanceWord() {
      if (!gameState || gameState.status !== "playing") {
        return;
      }

      clearWordTimeout();
      gameState.currentIndex += 1;

      if (gameState.currentIndex >= gameState.words.length) {
        gameState.status = "won";
        emitGameState("audio-test-game-over", {
          reason: "completed",
        });
        return;
      }

      emitGameState("audio-test-next-word");
      startWordTimeout();
    }

    socket.on("audio-test-get-lessons", async () => {
      try {
        const lessons = await getPlayableLessons();

        socket.emit("audio-test-lessons", {
          success: true,
          count: lessons.length,
          lessons,
        });
      } catch (error) {
        socket.emit("audio-test-lessons", {
          success: false,
          count: 0,
          lessons: [],
          error: error.message,
        });
      }
    });

    socket.on("audio-test-start-game", async (payload = {}) => {
      let resolved;

      try {
        resolved = await resolveGameWords(payload);
      } catch (error) {
        socket.emit("audio-test-result", {
          transcript: "",
          isFinal: true,
          error: error.message,
          receivedAt: new Date().toISOString(),
        });
        return;
      }

      const { words, courseId, lessonId } = resolved;

      if (words.length === 0) {
        socket.emit("audio-test-result", {
          transcript: "",
          isFinal: true,
          error: "Selected lesson has no words",
          receivedAt: new Date().toISOString(),
        });
        return;
      }

      gameState = {
        words,
        currentIndex: 0,
        courseId,
        lessonId,
        status: "playing",
      };

      emitGameState("audio-test-game-state");
      startWordTimeout();
    });

    socket.on("audio-test-stop-game", () => {
      if (gameState) {
        gameState.status = "stopped";
      }
      clearWordTimeout();
      emitGameState("audio-test-game-over", {
        reason: "stopped",
      });
    });

    socket.on("audio-test-transcript", (payload = {}) => {
      if (!gameState || gameState.status !== "playing") {
        socket.emit("audio-test-result", {
          transcript: "",
          isFinal: Boolean(payload.isFinal),
          error: "Game has not started",
          receivedAt: new Date().toISOString(),
        });
        return;
      }

      const transcript =
        typeof payload.transcript === "string" ? payload.transcript.trim() : "";
      const result = scoreTranscript(getCurrentWord(), transcript);

      socket.emit("audio-test-result", {
        ...result,
        currentIndex: gameState.currentIndex,
        totalWords: gameState.words.length,
        isFinal: Boolean(payload.isFinal),
        receivedAt: new Date().toISOString(),
      });

      if (payload.isFinal && result.isCorrect) {
        advanceWord();
      }
    });

    socket.on("audio-test-error", (payload = {}) => {
      socket.emit("audio-test-result", {
        transcript: "",
        isFinal: true,
        error: payload.message || "Audio test error",
        receivedAt: new Date().toISOString(),
      });
    });

    socket.on("disconnect", () => {
      clearWordTimeout();
    });

    // Listen for course completion event and auto-start audio game
    socket.on("start-course-audio-game", async (payload = {}) => {
      // Start audio game for the completed course
      const resolved = await resolveGameWords({
        courseId: payload.courseId
      });

      const { words, courseId, lessonId } = resolved;

      if (words.length === 0) {
        socket.emit("audio-test-result", {
          transcript: "",
          isFinal: true,
          error: "Selected course has no words for audio test",
          receivedAt: new Date().toISOString(),
        });
        return;
      }

      gameState = {
        words,
        currentIndex: 0,
        courseId,
        lessonId,
        status: "playing",
      };

      emitGameState("audio-test-game-state");
      startWordTimeout();
    });
  });
};
