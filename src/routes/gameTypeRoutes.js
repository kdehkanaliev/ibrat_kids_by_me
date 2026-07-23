const express = require('express');
const {
  getGameTypes,
  getGameType,
  getGamesByType,
  updateChainWordCoverImage,
  updateAudioChoiceCoverImage,
  updateCarGameCoverImage,
  updateCarGameAudio,
  createGameType,
  updateGameType,
  deleteGameType,
  getGameTypeStatistics,
  getGameTypeDailyStatistics,
} = require('../controllers/gameTypeController');
const { protect, adminOnly } = require('../middleware/auth');
const { gameTypeValidation, paramValidation } = require('../middleware/validators');
const { requireStar, withStarInfo } = require('../middleware/starMiddleware');
const { uploadCoverImage, uploadAudio } = require('../middleware/upload');

const router = express.Router();

// GET endpoints - all authenticated users
/**
 * @swagger
 * /api/game-types:
 *   get:
 *     summary: Get all game types
 *     tags: [Game Types]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of game types
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 count: { type: integer }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/GameType' }
 *       500:
 *         description: Server error
 */
router.get('/', protect, getGameTypes);

router.get('/chain_word', protect, getGameType);
router.get('/chain_word/games', protect, getGamesByType);
router.put('/chain_word/cover-image', protect, adminOnly, uploadCoverImage, updateChainWordCoverImage);
router.get('/audio_choice', protect, getGameType);
router.get('/audio_choice/games', protect, getGamesByType);
router.put('/audio_choice/cover-image', protect, adminOnly, uploadCoverImage, updateAudioChoiceCoverImage);
router.get('/car_game', protect, getGameType);
router.get('/car_game/games', protect, getGamesByType);
router.put('/car_game/cover-image', protect, adminOnly, uploadCoverImage, updateCarGameCoverImage);
router.put('/car_game/audio', protect, adminOnly, uploadAudio, updateCarGameAudio);

// Statistics endpoint - must be before /:id to avoid route conflict
router.get('/statistics', protect, adminOnly, getGameTypeStatistics);
router.get('/statistics/daily', protect, adminOnly, getGameTypeDailyStatistics);

/**
 * @swagger
 * /api/game-types/{id}:
 *   get:
 *     summary: Get single game type by ID
 *     tags: [Game Types]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Game type details
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/GameType' }
 *       404:
 *         description: Game type not found
 *       500:
 *         description: Server error
 */
router.get('/:id', protect, requireStar, paramValidation.mongoId, withStarInfo(getGameType));

/**
 * @swagger
 * /api/game-types/{id}/games:
 *   get:
 *     summary: Get all games by game type (filters games by the identifier field)
 *     tags: [Game Types]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *         description: Game type ID
 *       - in: query
 *         name: difficulty
 *         schema:
 *           type: string
 *           enum: [easy, medium, hard]
 *         description: Filter by difficulty level
 *       - in: query
 *         name: level
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 10
 *         description: Filter by level (1-10)
 *     responses:
 *       200:
 *         description: List of games for this type
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 gameType: { type: string, description: "Game type name" }
 *                 identifier: { type: string, description: "Game type identifier used for filtering" }
 *                 count: { type: integer }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Game' }
 *       404:
 *         description: Game type not found
 *       500:
 *         description: Server error
 */
router.get('/:id/games', protect, paramValidation.mongoId, getGamesByType);

// POST endpoint - admin only
/**
 * @swagger
 * /api/game-types:
 *   post:
 *     summary: Create game type (admin only)
 *     tags: [Game Types]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, identifier, coverImage]
 *             properties:
 *               name: { type: string, minLength: 2, description: "Display name for the game type (e.g., Match Card, Word Builder)" }
 *               identifier: { type: string, pattern: "^[a-z_]+$", description: "Unique identifier (lowercase letters and underscores only, e.g., match_card, word_builder)" }
 *               coverImage: { type: string, description: "Base64 image or S3 URL for cover image" }
 *               description: { type: string, description: "Optional description of the game type" }
 *     responses:
 *       201:
 *         description: Game type created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/GameType' }
 *       400:
 *         description: Validation / duplicate identifier
 *       500:
 *         description: Server error
 */
router.post('/', protect, adminOnly, gameTypeValidation.create, createGameType);

// PUT endpoint - admin only
/**
 * @swagger
 * /api/game-types/{id}:
 *   put:
 *     summary: Update game type (admin only)
 *     tags: [Game Types]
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
 *               name: { type: string, minLength: 2, description: "Display name for the game type" }
 *               identifier: { type: string, pattern: "^[a-z_]+$", description: "Unique identifier (lowercase letters and underscores only)" }
 *               coverImage: { type: string, description: "Base64 image or S3 URL" }
 *               description: { type: string, description: "Description of the game type" }
 *     responses:
 *       200:
 *         description: Game type updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/GameType' }
 *       400:
 *         description: Validation / duplicate identifier
 *       404:
 *         description: Game type not found
 *       500:
 *         description: Server error
 */
router.put('/:id', protect, adminOnly, paramValidation.mongoId, gameTypeValidation.update, updateGameType);

// DELETE endpoint - admin only
/**
 * @swagger
 * /api/game-types/{id}:
 *   delete:
 *     summary: Soft-delete game type (admin only)
 *     tags: [Game Types]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Game type marked as inactive
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 data: { type: object }
 *       404:
 *         description: Game type not found
 *       500:
 *         description: Server error
 */
router.delete('/:id', protect, adminOnly, paramValidation.mongoId, deleteGameType);

module.exports = router;
