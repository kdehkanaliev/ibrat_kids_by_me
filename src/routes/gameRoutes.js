const express = require('express');
const {
  getGames,
  getGame,
  getRandomGame,
  createGame,
  updateGame,
  deleteGame,
  togglePremium,
} = require('../controllers/gameController');
const { protect, adminOnly } = require('../middleware/auth');
const { gameValidation, paramValidation } = require('../middleware/validators');
const { requireStar, withStarInfo } = require('../middleware/starMiddleware');

const router = express.Router();
const getStaticGame = (id) => (req, res, next) => {
  req.params.id = id;
  return getGame(req, res, next);
};

/**
 * @swagger
 * /api/games/random:
 *   get:
 *     summary: Get random game (costs 1 star)
 *     tags: [Games]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: type
 *         schema: { type: string }
 *         description: Optional game type filter
 *       - in: query
 *         name: skipStarDeduction
 *         schema: { type: string, enum: [true, false] }
 *         description: Skip star deduction (for nested activities)
 *     responses:
 *       200:
 *         description: Random game with star info
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Game' }
 *                 stars:
 *                   type: object
 *                   properties:
 *                     remaining: { type: integer, description: "Stars remaining (0-5)" }
 *                     resetAt: { type: string, format: date-time, description: "When stars will reset to 5" }
 *       404:
 *         description: No games found
 *       429:
 *         description: No stars remaining
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 error:
 *                   type: object
 *                   properties:
 *                     code: { type: string, example: "RATE_LIMITED" }
 *                     message: { type: string }
 *                     starsRemaining: { type: integer }
 *                     resetAt: { type: string, format: date-time }
 *       500:
 *         description: Server error
 */
router.get('/random', protect, requireStar, gameValidation.query, withStarInfo(getRandomGame));
router.get('/chain_word', protect, requireStar, withStarInfo(getStaticGame('chain_word')));
router.get('/audio_choice', protect, requireStar, withStarInfo(getStaticGame('audio_choice')));
router.get('/car_game', protect, requireStar, withStarInfo(getStaticGame('car_game')));
/**
 * @swagger
 * /api/games:
 *   get:
 *     summary: Get games (with optional filters)
 *     tags: [Games]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: type
 *         schema: { type: string }
 *         description: Filter by game type
 *       - in: query
 *         name: difficulty
 *         schema: { type: string, enum: [easy, medium, hard] }
 *         description: Filter by difficulty
 *     responses:
 *       200:
 *         description: List of games
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 count: { type: integer }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Game' }
 *       500:
 *         description: Server error
 */
router.get('/', protect, gameValidation.query, getGames);
/**
 * @swagger
 * /api/games/{id}:
 *   get:
 *     summary: Get single game by ID
 *     tags: [Games]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Game details
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Game' }
 *       404:
 *         description: Game not found
 *       500:
 *         description: Server error
 */
router.get('/:id', protect, requireStar, paramValidation.mongoId, withStarInfo(getGame));

/**
 * @swagger
 * /api/games:
 *   post:
 *     summary: Create new game (admin only)
 *     tags: [Games]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [type, content]
 *             properties:
 *               type:
 *                 type: string
 *                 enum: [word_builder, multiple_choice, drag_drop, matching, fill_blank]
 *               difficulty: { type: string, enum: [easy, medium, hard] }
 *               content: { type: object }
 *               correctAnswer: { type: string }
 *               explanation: { type: string }
 *     responses:
 *       201:
 *         description: Game created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Game' }
 *       400:
 *         description: Validation error
 *       500:
 *         description: Server error
 */
router.post('/', protect, adminOnly, gameValidation.create, createGame);
/**
 * @swagger
 * /api/games/{id}:
 *   put:
 *     summary: Update game (admin only)
 *     tags: [Games]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               type:
 *                 type: string
 *                 enum: [word_builder, multiple_choice, drag_drop, matching, fill_blank]
 *               difficulty: { type: string, enum: [easy, medium, hard] }
 *               content: { type: object }
 *               correctAnswer: { type: string }
 *               explanation: { type: string }
 *     responses:
 *       200:
 *         description: Game updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Game' }
 *       400:
 *         description: Validation error
 *       404:
 *         description: Game not found
 *       500:
 *         description: Server error
 */
router.put('/:id', protect, adminOnly, paramValidation.mongoId, gameValidation.update, updateGame);
router.patch('/:id/premium', protect, adminOnly, paramValidation.mongoId, togglePremium);
/**
 * @swagger
 * /api/games/{id}:
 *   delete:
 *     summary: Soft-delete game (admin only)
 *     tags: [Games]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Game marked as inactive
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 data: { type: object }
 *       404:
 *         description: Game not found
 *       500:
 *         description: Server error
 */
router.delete('/:id', protect, adminOnly, paramValidation.mongoId, deleteGame);

module.exports = router;
