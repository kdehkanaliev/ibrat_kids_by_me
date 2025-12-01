const express = require('express');
const {
  getGames,
  getGame,
  getRandomGame,
  createGame,
  updateGame,
  deleteGame,
} = require('../controllers/gameController');
const { protect, adminOnly } = require('../middleware/auth');
const { gameValidation, paramValidation } = require('../middleware/validators');

const router = express.Router();

router.get('/random', protect, gameValidation.query, getRandomGame);
router.get('/', protect, gameValidation.query, getGames);
router.get('/:id', protect, paramValidation.mongoId, getGame);

router.post('/', protect, adminOnly, gameValidation.create, createGame);
router.put('/:id', protect, adminOnly, paramValidation.mongoId, gameValidation.update, updateGame);
router.delete('/:id', protect, adminOnly, paramValidation.mongoId, deleteGame);

module.exports = router;
