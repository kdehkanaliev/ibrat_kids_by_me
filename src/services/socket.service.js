const gameService = require("./game.service");

const http = require("http");
const { Server } = require("socket.io");

function Socket() {
  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.on("play", async (data) => {
      try {
        const result = await gameService.playRound(data);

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

    // 🔄 RESET
    socket.on("reset", () => {
      gameService.resetGame();

      io.emit("reset", {
        message: "Game reset",
      });
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
    });
  });
}

module.exports = { Socket };
