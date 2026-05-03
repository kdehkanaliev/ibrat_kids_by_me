const messagesEl = document.getElementById("messages");
const formEl = document.getElementById("wordForm");
const inputEl = document.getElementById("wordInput");
const sendButton = document.getElementById("sendButton");
const resetButton = document.getElementById("resetButton");
const nextLetterEl = document.getElementById("nextLetter");

let nextRequiredLetter = null;

function addMessage(type, label, text) {
  const bubble = document.createElement("div");
  bubble.className = `bubble ${type}`;

  if (label) {
    const small = document.createElement("small");
    small.textContent = label;
    bubble.appendChild(small);
  }

  bubble.append(document.createTextNode(text));
  messagesEl.appendChild(bubble);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function setBusy(isBusy) {
  inputEl.disabled = isBusy;
  sendButton.disabled = isBusy;
  resetButton.disabled = isBusy;
}

function setNextLetter(letter) {
  nextRequiredLetter = letter || null;
  nextLetterEl.textContent = nextRequiredLetter || "Any";
}

async function postJson(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: payload ? JSON.stringify(payload) : undefined,
  });

  const body = await response.json();

  if (!response.ok || body.success === false) {
    throw new Error(body.error?.message || body.message || "Request failed");
  }

  return body.data;
}

async function resetGame() {
  setBusy(true);

  try {
    await postJson("/game/reset");
    messagesEl.innerHTML = "";
    setNextLetter(null);
    addMessage("system", "", "Game reset. Start with any English word.");
    inputEl.focus();
  } catch (error) {
    addMessage("error", "Error", error.message);
  } finally {
    setBusy(false);
  }
}

formEl.addEventListener("submit", async (event) => {
  event.preventDefault();

  const word = inputEl.value.trim();

  if (!word) {
    return;
  }

  if (nextRequiredLetter && word.charAt(0).toLowerCase() !== nextRequiredLetter) {
    addMessage("error", "Local check", `Word must start with "${nextRequiredLetter}".`);
    return;
  }

  addMessage("user", "You", word);
  inputEl.value = "";
  setBusy(true);

  try {
    const data = await postJson("/game/play", { word });

    if (data.aiWord === "NO_WORD") {
      addMessage("system", "", "AI could not find a word. Reset the game to try again.");
      setNextLetter(null);
      return;
    }

    addMessage("ai", "AI", data.aiWord);
    setNextLetter(data.nextRequiredLetter);
  } catch (error) {
    addMessage("error", "Error", error.message);
  } finally {
    setBusy(false);
    inputEl.focus();
  }
});

resetButton.addEventListener("click", resetGame);

addMessage("system", "", "Press Reset, then send a word to test the chain game.");
inputEl.focus();
