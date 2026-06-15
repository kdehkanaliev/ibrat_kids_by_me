const gameService = require("../services/game.service");

module.exports = (io) => {
  io.on("connection", (socket) => {
    const userState = {
      messages: [],
    };

    socket.emit("history", userState.messages);

    socket.on("message", async (data) => {
      try {
        const word = data.word.toLowerCase();
        const sessionId = data?.sessionId || socket.id;
        const result = await gameService.playRound({
          word: word,
          sessionId: sessionId,
          sessionKey: gameService.createSessionKey(
            "socket",
            sessionId,
            sessionId,
          ),
        });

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
