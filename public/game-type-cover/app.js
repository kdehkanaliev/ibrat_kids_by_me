const tokenInput = document.getElementById("tokenInput");
const gameTypeSelect = document.getElementById("gameTypeSelect");
const coverInput = document.getElementById("coverInput");
const uploadBtn = document.getElementById("uploadBtn");
const sendEmptyBtn = document.getElementById("sendEmptyBtn");
const refreshBtn = document.getElementById("refreshBtn");
const nameText = document.getElementById("nameText");
const urlText = document.getElementById("urlText");
const coverPreview = document.getElementById("coverPreview");
const emptyPreview = document.getElementById("emptyPreview");
const imageBox = document.querySelector(".imageBox");
const logEl = document.getElementById("log");

function log(event, payload) {
  const line = `[${new Date().toLocaleTimeString()}] ${event} ${
    payload ? JSON.stringify(payload, null, 2) : ""
  }`;
  logEl.textContent = `${line}\n\n${logEl.textContent}`;
}

function getHeaders() {
  const token = tokenInput.value.trim();

  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function parseResponse(response) {
  const payload = await response.json();

  if (!response.ok || !payload.success) {
    throw new Error(payload.error?.message || "Request failed");
  }

  return payload.data;
}

function renderGameType(gameType) {
  nameText.textContent = gameType.name || gameType.identifier || "Game type";
  urlText.textContent = gameType.coverImage || "No cover image";

  if (gameType.coverImage) {
    coverPreview.src = gameType.coverImage;
    coverPreview.alt = `${gameType.name} cover image`;
    imageBox.classList.add("hasImage");
  } else {
    coverPreview.removeAttribute("src");
    coverPreview.alt = "";
    emptyPreview.textContent = "No image";
    imageBox.classList.remove("hasImage");
  }
}

async function fetchGameType() {
  const gameType = gameTypeSelect.value;
  const response = await fetch(`/api/game-types/${gameType}`, {
    headers: getHeaders(),
  });
  const data = await parseResponse(response);
  renderGameType(data);
  log("loaded", data);
}

async function uploadCover(includeFile) {
  const gameType = gameTypeSelect.value;
  const formData = new FormData();
  const file = coverInput.files[0];

  if (includeFile && file) {
    formData.append("coverImage", file);
  }

  uploadBtn.disabled = true;
  sendEmptyBtn.disabled = true;

  try {
    const response = await fetch(`/api/game-types/${gameType}/cover-image`, {
      method: "PUT",
      headers: getHeaders(),
      body: formData,
    });
    const data = await parseResponse(response);
    renderGameType(data);
    log(includeFile && file ? "uploaded" : "sent-empty", data);
  } catch (error) {
    log("error", { message: error.message });
  } finally {
    uploadBtn.disabled = false;
    sendEmptyBtn.disabled = false;
  }
}

uploadBtn.addEventListener("click", () => uploadCover(true));
sendEmptyBtn.addEventListener("click", () => uploadCover(false));
refreshBtn.addEventListener("click", () => {
  fetchGameType().catch((error) => log("refresh-error", { message: error.message }));
});
gameTypeSelect.addEventListener("change", () => {
  fetchGameType().catch((error) => log("load-error", { message: error.message }));
});

fetchGameType().catch((error) => log("load-error", { message: error.message }));
