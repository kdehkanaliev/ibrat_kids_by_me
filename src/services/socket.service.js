const gameService = require("./game.service");

const http = require("http");
const { Server } = require("socket.io");

function Socket() {
  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.on("play", async (data) => {
      try {
        const sessionId = data?.sessionId || socket.id;
        const result = await gameService.playRound({
          ...data,
          sessionId: sessionId,
          sessionKey: gameService.createSessionKey(
            "socket",
            sessionId,
            sessionId,
          ),
        });

        socket.emit("result", {
          success: true,
          data: result,
        });
      } catch (err) {
        socket.emit("error", {
          message: err.message,
        });
      }
    });

    socket.on("reset", async (data) => {
      const sessionId = data?.sessionId || socket.id;
      const result = await gameService.resetGame({
        sessionId: sessionId,
        sessionKey: gameService.createSessionKey(
          "socket",
          sessionId,
          sessionId,
        ),
      });

      socket.emit("reset", {
        message: "Game reset",
        success: true,
        data: result,
      });
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
    });
  });
}

module.exports = { Socket };
