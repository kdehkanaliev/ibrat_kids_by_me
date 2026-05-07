const gameService = require("../services/game.service");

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
        const result = await gameService.playRound({
          word: word,
          sessionId: data?.sessionId || socket.id,
        });

        // ✅ USER MESSAGE (LOCAL SOCKET)
        const userMsg = {
          sender: "user",
          text: word,
          time: new Date(),
        };

        userState.messages.push(userMsg);
        socket.emit("message", userMsg);

        if (!result.aiWord || result.aiWord === "NO_WORD") {
          return socket.emit("error", {
            message: "AI cannot find word",
          });
        }

        const aiMsg = {
          sender: "ai",
          text: result.aiWord,
          avatar: result.aiAvatar,
          time: new Date(),
        };

        userState.messages.push(aiMsg);
        socket.emit("message", aiMsg);
      } catch (err) {
        socket.emit("error", {
          message: err.message,
        });
      }
    });
  });
};
