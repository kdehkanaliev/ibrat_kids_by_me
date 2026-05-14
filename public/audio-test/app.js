const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

const connectBtn = document.getElementById("connectBtn");
const refreshLessonsBtn = document.getElementById("refreshLessonsBtn");
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const clearBtn = document.getElementById("clearBtn");
const lessonSelect = document.getElementById("lessonSelect");
const wordsInput = document.getElementById("wordsInput");
const currentWordText = document.getElementById("currentWordText");
const timerText = document.getElementById("timerText");
const browserText = document.getElementById("browserText");
const backendText = document.getElementById("backendText");
const scoreText = document.getElementById("scoreText");
const statusText = document.getElementById("statusText");
const logEl = document.getElementById("log");

let socket = null;
let recognition = null;
let isListening = false;
let words = [];
let secondsLeft = 7;
let timerId = null;
let gameOver = false;
let restartTimerId = null;
let currentWord = "";
let lessons = [];

function log(event, payload) {
  const line = `[${new Date().toLocaleTimeString()}] ${event} ${
    payload ? JSON.stringify(payload) : ""
  }`;
  logEl.textContent += `${line}\n`;
  logEl.scrollTop = logEl.scrollHeight;
}

function setStatus(value) {
  statusText.textContent = value;
}

function setControls() {
  const connected = Boolean(socket && socket.connected);
  const hasWords = getWords().length > 0;

  connectBtn.disabled = connected;
  refreshLessonsBtn.disabled = !connected;
  lessonSelect.disabled = !connected || lessons.length === 0;
  startBtn.disabled = !connected || isListening || !SpeechRecognition || !hasWords;
  stopBtn.disabled = !isListening;
}

function getWords() {
  return wordsInput.value
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean);
}

function updateGameView() {
  currentWordText.textContent = currentWord || "-";
  timerText.textContent = String(secondsLeft);
}

function stopTimer() {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
}

function stopRestartTimer() {
  if (restartTimerId) {
    clearTimeout(restartTimerId);
    restartTimerId = null;
  }
}

function finishGame(status, payload = {}) {
  gameOver = true;
  stopTimer();
  stopRestartTimer();

  if (recognition && isListening) {
    recognition.stop();
  }

  setStatus(status);
  log("game-over", {
    status,
    ...payload,
  });
}

function startWordTimer() {
  stopTimer();
  secondsLeft = 7;
  updateGameView();

  timerId = setInterval(() => {
    secondsLeft -= 1;
    updateGameView();

    if (secondsLeft <= 0) {
      finishGame("lost", {
        reason: "timeout",
        word: currentWord,
      });
    }
  }, 1000);
}

function getSelectedLesson() {
  return lessons.find((lesson) => lesson.lessonId === lessonSelect.value) || null;
}

function syncWordsFromSelectedLesson() {
  const lesson = getSelectedLesson();
  wordsInput.value = lesson ? lesson.words.join(", ") : "";
  setControls();
}

function populateLessons(nextLessons) {
  lessons = Array.isArray(nextLessons) ? nextLessons : [];
  lessonSelect.replaceChildren();

  if (lessons.length === 0) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "No lessons with words";
    lessonSelect.appendChild(option);
    wordsInput.value = "";
    setControls();
    return;
  }

  lessons.forEach((lesson) => {
    const option = document.createElement("option");
    option.value = lesson.lessonId;
    option.textContent = `${lesson.lessonTitle} (${lesson.wordCount})`;
    lessonSelect.appendChild(option);
  });

  lessonSelect.value = lessons[0].lessonId;
  syncWordsFromSelectedLesson();
}

function requestLessons() {
  if (!socket || !socket.connected) {
    return;
  }

  socket.emit("audio-test-get-lessons");
  setStatus("loading lessons");
  log("lessons-request");
}

function restartRecognitionIfNeeded() {
  if (gameOver || !socket || !socket.connected || !recognition) {
    return;
  }

  stopRestartTimer();
  restartTimerId = window.setTimeout(() => {
    if (gameOver || isListening || !recognition) {
      return;
    }

    try {
      recognition.start();
      log("speech-restart", {
        word: currentWord,
      });
    } catch (error) {
      log("speech-restart-error", {
        message: error.message,
      });
    }
  }, 250);
}

function showNextWord(payload) {
  currentWord = payload.currentWord || "";
  browserText.textContent = "-";
  backendText.textContent = "-";
  scoreText.textContent = "-";
  setStatus(`word ${payload.currentIndex + 1}/${payload.totalWords}`);
  updateGameView();
  startWordTimer();
}

function createRecognition() {
  const instance = new SpeechRecognition();
  instance.lang = "en-US";
  instance.continuous = true;
  instance.interimResults = true;

  instance.onstart = () => {
    isListening = true;
    setStatus("listening");
    setControls();
    log("speech-start");
  };

  instance.onresult = (event) => {
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index];
      const transcript = result[0] ? result[0].transcript.trim() : "";

      if (!transcript) {
        continue;
      }

      const payload = {
        transcript,
        isFinal: result.isFinal,
      };

      browserText.textContent = transcript;
      log(result.isFinal ? "browser-final" : "browser-partial", payload);

      if (socket && socket.connected && result.isFinal) {
        socket.emit("audio-test-transcript", payload);
      }
    }
  };

  instance.onerror = (event) => {
    const message = event.error || "Speech recognition error";
    setStatus("error");
    log("speech-error", { message });

    if (socket && socket.connected) {
      socket.emit("audio-test-error", { message });
    }
  };

  instance.onend = () => {
    isListening = false;
    if (!gameOver) {
      setStatus(socket && socket.connected ? "listening" : "idle");
      restartRecognitionIfNeeded();
    }
    setControls();
    log("speech-end");
  };

  return instance;
}

connectBtn.addEventListener("click", () => {
  socket = io({ transports: ["websocket", "polling"] });

  socket.on("connect", () => {
    setStatus("connected");
    setControls();
    log("socket-connect", { id: socket.id });
    requestLessons();

    if (!SpeechRecognition) {
      log("speech-unsupported", {
        message: "This browser does not support SpeechRecognition",
      });
    }
  });

  socket.on("connect_error", (error) => {
    setStatus("socket error");
    setControls();
    log("socket-error", { message: error.message });
  });

  socket.on("disconnect", (reason) => {
    setStatus("disconnected");
    setControls();
    log("socket-disconnect", { reason });
  });

  socket.on("audio-test-result", (payload) => {
    backendText.textContent = payload.transcript || payload.error || "-";
    scoreText.textContent =
      typeof payload.score === "number" ? payload.score.toFixed(2) : "-";
    log("backend-result", payload);
  });

  socket.on("audio-test-lessons", (payload) => {
    if (!payload.success) {
      setStatus("lesson error");
      populateLessons([]);
      log("lessons-error", { message: payload.error || "Could not load lessons" });
      return;
    }

    populateLessons(payload.lessons);
    setStatus("lessons loaded");
    log("lessons-loaded", { count: payload.count });
  });

  socket.on("audio-test-game-state", (payload) => {
    gameOver = false;
    currentWord = payload.currentWord || "";
    log("game-state", payload);
    showNextWord(payload);
  });

  socket.on("audio-test-next-word", (payload) => {
    log("next-word", payload);
    showNextWord(payload);
  });

  socket.on("audio-test-game-over", (payload) => {
    currentWord = payload.currentWord || currentWord;
    updateGameView();
    finishGame(payload.status || "lost", payload);
  });
});

startBtn.addEventListener("click", () => {
  if (!SpeechRecognition) {
    log("speech-unsupported", {
      message: "This browser does not support SpeechRecognition",
    });
    return;
  }

  words = getWords();

  if (words.length === 0) {
    log("game-error", { message: "Add at least one word" });
    return;
  }

  gameOver = false;
  currentWord = "";
  stopRestartTimer();
  secondsLeft = 7;
  browserText.textContent = "-";
  backendText.textContent = "-";
  scoreText.textContent = "-";
  setStatus("starting");
  updateGameView();
  recognition = createRecognition();
  recognition.start();
  const lesson = getSelectedLesson();
  socket.emit(
    "audio-test-start-game",
    lesson
      ? {
          courseId: lesson.courseId,
          lessonId: lesson.lessonId,
        }
      : { words },
  );
});

refreshLessonsBtn.addEventListener("click", () => {
  requestLessons();
});

lessonSelect.addEventListener("change", () => {
  syncWordsFromSelectedLesson();
});

stopBtn.addEventListener("click", () => {
  gameOver = true;
  stopTimer();
  stopRestartTimer();
  if (socket && socket.connected) {
    socket.emit("audio-test-stop-game");
  }
  if (recognition) {
    recognition.stop();
  }
  setStatus("stopped");
});

clearBtn.addEventListener("click", () => {
  logEl.textContent = "";
});

setControls();
updateGameView();
