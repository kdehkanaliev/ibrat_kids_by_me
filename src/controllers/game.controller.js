// src/controllers/game.controller.js
const gameService = require("../services/game.service");

function getSessionId(req) {
  return (
    req.headers["x-session-id"] ||
    req.body.sessionId ||
    (req.user && req.user._id && req.user._id.toString())
  );
}

async function playRound(req, res, next) {
  try {
    const result = await gameService.playRound({
      ...req.body,
      sessionId: getSessionId(req),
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
    const result = await gameService.resetGame({
      sessionId: getSessionId(req),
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
