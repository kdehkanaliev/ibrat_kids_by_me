const tokenInput = document.getElementById("tokenInput");
const wordInput = document.getElementById("wordInput");
const audioInput = document.getElementById("audioInput");
const submitBtn = document.getElementById("submitBtn");
const clearBtn = document.getElementById("clearBtn");
const scoreText = document.getElementById("scoreText");
const statusText = document.getElementById("statusText");
const correctText = document.getElementById("correctText");
const recognizedText = document.getElementById("recognizedText");
const logEl = document.getElementById("log");

function log(event, payload) {
  const line = `[${new Date().toLocaleTimeString()}] ${event} ${
    payload ? JSON.stringify(payload, null, 2) : ""
  }`;
  logEl.textContent = `${line}\n\n${logEl.textContent}`;
}

function getAuthHeaders() {
  const token = tokenInput.value.trim();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function renderResult(data) {
  scoreText.textContent =
    typeof data.score === "number" ? String(data.score) : "-";
  statusText.textContent = data.status || "-";
  correctText.textContent =
    typeof data.correct === "boolean" ? String(data.correct) : "-";
  recognizedText.textContent = data.recognized_as || "-";
}

function resetResult() {
  scoreText.textContent = "-";
  statusText.textContent = "idle";
  correctText.textContent = "-";
  recognizedText.textContent = "-";
}

async function parseResponse(response) {
  const payload = await response.json();

  if (!response.ok || !payload.success) {
    throw new Error(payload.error?.message || "Request failed");
  }

  return payload.data;
}

async function submitEvaluation() {
  const word = wordInput.value.trim();
  const audio = audioInput.files[0];

  if (!word) {
    log("validation-error", { message: "Target word is required" });
    return;
  }

  if (!audio) {
    log("validation-error", { message: "Audio file is required" });
    return;
  }

  const formData = new FormData();
  formData.append("word", word);
  formData.append("audio", audio);

  submitBtn.disabled = true;
  statusText.textContent = "loading";

  try {
    const response = await fetch("/api/tasks/evaluate-pronunciation", {
      method: "POST",
      headers: getAuthHeaders(),
      body: formData,
    });
    const data = await parseResponse(response);
    renderResult(data);
    log("evaluated", data);
  } catch (error) {
    statusText.textContent = "error";
    log("error", { message: error.message });
  } finally {
    submitBtn.disabled = false;
  }
}

submitBtn.addEventListener("click", submitEvaluation);
clearBtn.addEventListener("click", () => {
  wordInput.value = "";
  audioInput.value = "";
  logEl.textContent = "";
  resetResult();
});

resetResult();
