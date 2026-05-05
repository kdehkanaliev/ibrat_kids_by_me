// src/controllers/game.controller.js
const gameService = require("../services/game.service");

async function playRound(req, res, next) {
  try {
    const result = await gameService.playRound({
      ...req.body,
      sessionId: req.headers["x-session-id"] || req.body.sessionId,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

async function resetGame(req, res, next) {
  try {
    const result = gameService.resetGame({
      sessionId: req.headers["x-session-id"] || req.body.sessionId,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  playRound: playRound,
  resetGame: resetGame,
};
