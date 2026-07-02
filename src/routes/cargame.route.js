const { Router } = require("express");
const { words } = require("../controllers/cargame.controller");
const { protect } = require("../middleware/auth");
const { requireStar } = require("../middleware/starMiddleware");

const carRouter = Router();

carRouter.get("/carGame", protect, requireStar, words);

module.exports = carRouter;
