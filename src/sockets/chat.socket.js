const gameService = require("../services/game.service");
const gameStore = require("../store/game.store");

// 🔥 GLOBAL messages emas, per socket bo‘lishi kerak
module.exports = (io) => {
  io.on("connection", (socket) => {
    // 🧠 EACH USER HAS OWN STATE
    const userState = {
      messages: [],
    };

    socket.emit("history", userState.messages);

    socket.on("message", async (data) => {
      try {
        const word = data.word.toLowerCase();

        const expectedLetter = gameStore.getLastLetter();

        // ❌ WRONG INPUT
        if (expectedLetter && word[0] !== expectedLetter) {
          return socket.emit("error", {
            message: `Word must start with "${expectedLetter}"`,
          });
        }

        // ❌ duplicate
        if (gameStore.hasUsedWord(word)) {
          return socket.emit("error", {
            message: "Word already used",
          });
        }

        // ✅ USER MESSAGE (LOCAL SOCKET)
        const userMsg = {
          sender: "user",
          text: word,
          time: new Date(),
        };

        userState.messages.push(userMsg);
        socket.emit("message", userMsg);

        // 🔥 GLOBAL STATE UPDATE
        gameStore.addUsedWord(word);

        const lastLetter = word[word.length - 1];
        gameStore.setLastLetter(lastLetter);

        // 🤖 AI
        const aiWord = await gameService.generateWord(
          word,
          lastLetter,
          gameStore.getUsedWords(),
        );

        if (!aiWord || aiWord === "NO_WORD") {
          return socket.emit("error", {
            message: "AI cannot find word",
          });
        }

        if (aiWord[0] !== lastLetter) {
          return socket.emit("error", {
            message: "AI returned invalid word",
          });
        }

        const aiMsg = {
          sender: "ai",
          text: aiWord,
          time: new Date(),
        };

        userState.messages.push(aiMsg);
        socket.emit("message", aiMsg);

        gameStore.addUsedWord(aiWord);
        gameStore.setLastLetter(aiWord[aiWord.length - 1]);
      } catch (err) {
        socket.emit("error", {
          message: err.message,
        });
      }
    });
  });
};
