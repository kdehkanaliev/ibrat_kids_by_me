const { Router } = require("express");
const { getAudioChoiceRocketData } = require("../controllers/game.controller");
const { protect } = require("../middleware/auth");
const { requireStar } = require("../middleware/starMiddleware");

const rocketRouter = Router();

rocketRouter.get("/rocketGame", protect, requireStar, getAudioChoiceRocketData);

module.exports = rocketRouter;
