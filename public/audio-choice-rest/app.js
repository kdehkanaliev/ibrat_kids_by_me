const startBtn = document.getElementById("startBtn");
const replayBtn = document.getElementById("replayBtn");
const stopBtn = document.getElementById("stopBtn");
const leftBtn = document.getElementById("leftBtn");
const rightBtn = document.getElementById("rightBtn");
const tokenInput = document.getElementById("tokenInput");
const roundText = document.getElementById("roundText");
const timerText = document.getElementById("timerText");
const statusText = document.getElementById("statusText");
const optionsLayer = document.getElementById("optionsLayer");
const rocket = document.getElementById("rocket");
const logEl = document.getElementById("log");

const SESSION_STORAGE_KEY = "audio-choice-session-id";

function getOrCreateSessionId() {
  try {
    const existing = sessionStorage.getItem(SESSION_STORAGE_KEY);

    if (existing) {
      return existing;
    }

    const created = `audio-choice-${Date.now()}-${Math.random()
      .toString(16)
      .slice(2)}`;
    sessionStorage.setItem(SESSION_STORAGE_KEY, created);

    return created;
  } catch (_error) {
    return `audio-choice-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
}

const sessionId = getOrCreateSessionId();

let currentAudio = null;
let currentRound = null;
let timerId = null;
let timeoutId = null;
let secondsLeft = 5;
let isSelecting = false;
let rocketLane = 1;

const lanePositions = ["17.5%", "50%", "82.5%"];

function getOptionTextById(round, optionId) {
  if (!round || !Array.isArray(round.options)) {
    return "";
  }

  const option = round.options.find((item) => item.id === optionId);
  return option ? option.text || "" : "";
}

function log(event, payload) {
  const line = `[${new Date().toLocaleTimeString()}] ${event} ${
    payload ? JSON.stringify(payload) : ""
  }`;
  logEl.textContent = `${logEl.textContent}${line}\n`;
  logEl.scrollTop = logEl.scrollHeight;
}

function setStatus(value) {
  statusText.textContent = value;
}

async function request(path, options = {}) {
  const token = tokenInput.value.trim();

  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-session-id": sessionId,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  const payload = await response.json();

  if (!response.ok || !payload.success) {
    throw new Error(payload.error?.message || "Request failed");
  }

  return payload.data;
}

function clearTimers() {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }

  if (timeoutId) {
    clearTimeout(timeoutId);
    timeoutId = null;
  }
}

function updateControls(isPlaying) {
  startBtn.disabled = isPlaying;
  replayBtn.disabled = !isPlaying || !currentAudio || isSelecting;
  stopBtn.disabled = !isPlaying;
  leftBtn.disabled = !isPlaying || isSelecting || rocketLane === 0;
  rightBtn.disabled = !isPlaying || isSelecting || rocketLane === 2;
}

function updateRocketPosition() {
  rocket.style.setProperty("--rocket-left", lanePositions[rocketLane]);
}

function moveRocket(direction) {
  if (!currentRound || isSelecting) {
    return;
  }

  rocketLane = Math.max(0, Math.min(2, rocketLane + direction));
  updateRocketPosition();
  updateControls(true);
}

function triggerRocketBlast() {
  rocket.classList.remove("blast");
  void rocket.offsetWidth;
  rocket.classList.add("blast");
}

function playAudio(audio) {
  if (currentAudio) {
    currentAudio.pause();
  }

  currentAudio = new Audio(audio);
  currentAudio.play().catch((error) => {
    log("audio-error", { message: error.message });
  });
}

function renderOptions(round) {
  optionsLayer.replaceChildren();

  round.options.forEach((option) => {
    const word = document.createElement("div");
    word.className = "word-option";
    word.style.setProperty("--fall-duration", `${round.secondsLimit}s`);

    const media = document.createElement("div");
    media.className = "word-media";

    if (option.image) {
      const image = document.createElement("img");
      image.className = "word-image";
      image.src = option.image;
      image.alt = option.text;
      image.loading = "eager";
      image.addEventListener("load", () => {
        media.classList.add("is-loaded");
      });
      image.addEventListener("error", () => {
        media.classList.add("has-error");
        image.remove();

        const errorText = document.createElement("span");
        errorText.className = "image-status";
        errorText.textContent = "Image failed";
        errorText.title = option.image;
        media.appendChild(errorText);
      });
      media.appendChild(image);
    } else {
      media.classList.add("is-empty");

      const emptyText = document.createElement("span");
      emptyText.className = "image-status";
      emptyText.textContent = "No image";
      media.appendChild(emptyText);
    }

    word.appendChild(media);

    const label = document.createElement("span");
    label.className = "word-label";
    label.textContent = option.text;
    word.appendChild(label);

    optionsLayer.appendChild(word);
  });
}

function startRoundTimer(round) {
  clearTimers();
  secondsLeft = round.secondsLimit;
  timerText.textContent = String(secondsLeft);

  timerId = setInterval(() => {
    secondsLeft -= 1;
    timerText.textContent = String(Math.max(0, secondsLeft));
  }, 1000);

  timeoutId = setTimeout(async () => {
    try {
      await resolveRocketCollision();
    } catch (error) {
      setStatus("error");
      log("collision-error", { message: error.message });
    }
  }, round.secondsLimit * 1000);
}

function showRound(round) {
  currentRound = round;
  isSelecting = false;
  rocketLane = 1;
  updateRocketPosition();
  roundText.textContent = `Round ${round.roundNumber}/${round.totalRounds}`;
  setStatus("playing");
  renderOptions(round);
  playAudio(round.audio);
  startRoundTimer(round);
  updateControls(true);
  log("round", {
    roundNumber: round.roundNumber,
    correctAnswerId: round.correctAnswerId,
    correctAnswerText: round.correctAnswerText,
    options: round.options,
  });
}

function finishGame(gameOver) {
  clearTimers();
  isSelecting = false;
  optionsLayer.replaceChildren();
  roundText.textContent = `Round ${Math.min(
    gameOver.roundIndex,
    gameOver.totalRounds,
  )}/${gameOver.totalRounds}`;
  timerText.textContent = "0";
  setStatus(gameOver.status);
  updateControls(false);
  log("game-over", gameOver);
}

async function startGame() {
  try {
    setStatus("starting");
    isSelecting = false;
    optionsLayer.replaceChildren();
    const data = await request("/game/audio-choice/start", {
      method: "POST",
      body: JSON.stringify({}),
    });

    if (data.sessionId) {
      try {
        sessionStorage.setItem(SESSION_STORAGE_KEY, data.sessionId);
      } catch (_error) {}
    }

    if (data.round) {
      showRound(data.round);
    }

    if (data.gameOver) {
      finishGame(data.gameOver);
    }
  } catch (error) {
    setStatus("error");
    log("start-error", { message: error.message });
  }
}

async function resolveRocketCollision() {
  if (!currentRound || isSelecting) {
    return;
  }

  const selectedOption = currentRound.options[rocketLane];

  if (!selectedOption) {
    return;
  }

  triggerRocketBlast();
  await selectWord(selectedOption.id);
}

async function selectWord(wordId) {
  if (!currentRound || isSelecting) {
    return;
  }

  const selectedRoundIndex = currentRound.roundIndex;
  isSelecting = true;
  optionsLayer.querySelectorAll(".word-option").forEach((word) => {
    word.style.animationPlayState = "paused";
  });
  updateControls(true);

  try {
    clearTimers();
    const data = await request("/game/audio-choice/select", {
      method: "POST",
      body: JSON.stringify({
        wordId,
        roundIndex: selectedRoundIndex,
      }),
    });

    if (data.stale) {
      isSelecting = false;
      updateControls(true);
      log("stale-select", data);
      return;
    }

    if (data.result) {
      const correctAnswerText =
        data.result.correctAnswerText ||
        getOptionTextById(currentRound, data.result.correctAnswerId);

      log("result", {
        ...data.result,
        correctAnswerText,
      });
    }

    if (data.round) {
      showRound(data.round);
    }

    if (data.gameOver) {
      finishGame(data.gameOver);
    }
  } catch (error) {
    isSelecting = false;
    updateControls(true);
    setStatus("error");
    log("select-error", { message: error.message });
  }
}

async function stopGame() {
  try {
    const data = await request("/game/audio-choice/stop", {
      method: "POST",
      body: JSON.stringify({}),
    });

    if (data.gameOver) {
      if (!data.gameOver.correctAnswerText) {
        data.gameOver.correctAnswerText = getOptionTextById(
          currentRound,
          data.gameOver.correctAnswerId,
        );
      }

      finishGame(data.gameOver);
    }
  } catch (error) {
    setStatus("error");
    log("stop-error", { message: error.message });
  }
}

startBtn.addEventListener("click", startGame);
leftBtn.addEventListener("click", () => moveRocket(-1));
rightBtn.addEventListener("click", () => moveRocket(1));

window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") {
    moveRocket(-1);
  }

  if (event.key === "ArrowRight") {
    moveRocket(1);
  }
});

replayBtn.addEventListener("click", () => {
  if (currentRound) {
    playAudio(currentRound.audio);
  }
});

stopBtn.addEventListener("click", stopGame);

updateRocketPosition();
updateControls(false);
