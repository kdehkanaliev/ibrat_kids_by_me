const startBtn = document.getElementById("startBtn");
const replayBtn = document.getElementById("replayBtn");
const stopBtn = document.getElementById("stopBtn");
const tokenInput = document.getElementById("tokenInput");
const roundText = document.getElementById("roundText");
const timerText = document.getElementById("timerText");
const statusText = document.getElementById("statusText");
const optionsLayer = document.getElementById("optionsLayer");
const logEl = document.getElementById("log");

const sessionId = `audio-choice-${Date.now()}-${Math.random()
  .toString(16)
  .slice(2)}`;

let currentAudio = null;
let currentRound = null;
let timerId = null;
let timeoutId = null;
let secondsLeft = 7;
let isSelecting = false;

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
}

function setOptionsDisabled(disabled) {
  optionsLayer.querySelectorAll("button").forEach((button) => {
    button.disabled = disabled;
  });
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
    const button = document.createElement("button");
    button.className = "word-option";
    button.type = "button";
    button.textContent = option.text;
    button.style.setProperty("--fall-duration", `${round.secondsLimit}s`);
    button.addEventListener("click", () => selectWord(option.id));
    optionsLayer.appendChild(button);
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
      const data = await request("/game/audio-choice/state");

      if (data.gameOver) {
        finishGame(data.gameOver);
      }
    } catch (error) {
      setStatus("error");
      log("timeout-check-error", { message: error.message });
    }
  }, round.secondsLimit * 1000 + 200);
}

function showRound(round) {
  currentRound = round;
  isSelecting = false;
  roundText.textContent = `Round ${round.roundNumber}/${round.totalRounds}`;
  setStatus("playing");
  renderOptions(round);
  playAudio(round.audio);
  startRoundTimer(round);
  updateControls(true);
  log("round", {
    roundNumber: round.roundNumber,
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

async function selectWord(wordId) {
  if (!currentRound || isSelecting) {
    return;
  }

  const selectedRoundIndex = currentRound.roundIndex;
  isSelecting = true;
  setOptionsDisabled(true);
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
      setOptionsDisabled(false);
      updateControls(true);
      log("stale-select", data);
      return;
    }

    if (data.result) {
      log("result", data.result);
    }

    if (data.round) {
      showRound(data.round);
    }

    if (data.gameOver) {
      finishGame(data.gameOver);
    }
  } catch (error) {
    isSelecting = false;
    setOptionsDisabled(false);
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
      finishGame(data.gameOver);
    }
  } catch (error) {
    setStatus("error");
    log("stop-error", { message: error.message });
  }
}

startBtn.addEventListener("click", startGame);

replayBtn.addEventListener("click", () => {
  if (currentRound) {
    playAudio(currentRound.audio);
  }
});

stopBtn.addEventListener("click", stopGame);

updateControls(false);
