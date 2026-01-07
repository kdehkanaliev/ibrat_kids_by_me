const express = require('express');
const {
  createProgress,
  getUserProgress,
  getUserStats,
} = require('../controllers/progressController');
const { protect } = require('../middleware/auth');
const { progressValidation, paramValidation } = require('../middleware/validators');

const router = express.Router();

/**
 * @swagger
 * /api/progress:
 *   post:
 *     summary: Submit game attempt
 *     tags: [Progress]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, gameId, score, timeSpent, userAnswer, isCorrect]
 *             properties:
 *               userId: { type: string, description: "Mongo ObjectId" }
 *               gameId: { type: string, description: "Mongo ObjectId" }
 *               score: { type: integer, minimum: 0 }
 *               timeSpent: { type: integer, minimum: 0, description: "Seconds" }
 *               userAnswer: { type: string }
 *               isCorrect: { type: boolean }
 *     responses:
 *       201:
 *         description: Progress recorded
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Progress' }
 *       400:
 *         description: Validation error
 *       404:
 *         description: User or game not found
 *       500:
 *         description: Server error
 */
router.post('/', protect, progressValidation.create, createProgress);
/**
 * @swagger
 * /api/progress/user/{userId}:
 *   get:
 *     summary: Get user's game history
 *     tags: [Progress]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 50, maximum: 200 }
 *       - in: query
 *         name: gameType
 *         schema: { type: string, enum: [word_builder, multiple_choice, drag_drop, matching, fill_blank] }
 *     responses:
 *       200:
 *         description: User progress list
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 count: { type: integer }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Progress' }
 *       404:
 *         description: User not found
 *       500:
 *         description: Server error
 */
router.get('/user/:userId', protect, paramValidation.userId, progressValidation.query, getUserProgress);
/**
 * @swagger
 * /api/progress/user/{userId}/stats:
 *   get:
 *     summary: Get user statistics
 *     tags: [Progress]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: User stats
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data:
 *                   type: object
 *                   properties:
 *                     totalGamesPlayed: { type: integer }
 *                     totalScore: { type: integer }
 *                     averageScore: { type: number }
 *                     gamesCompleted: { type: integer }
 *                     gamesByType: { type: object, additionalProperties: { type: integer } }
 *                     averageTimePerGame: { type: number }
 *                     currentLevel: { type: integer }
 *       404:
 *         description: User not found
 *       500:
 *         description: Server error
 */
router.get('/user/:userId/stats', protect, paramValidation.userId, getUserStats);

module.exports = router;
