const express = require('express');
const {
  getLetters,
  getLetter,
  createLetter,
  updateLetter,
  deleteLetter,
} = require('../controllers/letterController');
const { protect, adminOnly } = require('../middleware/auth');
const { letterValidation, paramValidation } = require('../middleware/validators');
const { requireStar, withStarInfo } = require('../middleware/starMiddleware');

const router = express.Router();

// GET endpoints - all authenticated users
/**
 * @swagger
 * /api/letters:
 *   get:
 *     summary: Get all letters (with optional filter)
 *     tags: [Letters]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: letter
 *         schema: { type: string, maxLength: 1 }
 *         description: Filter by single letter (A-Z)
 *     responses:
 *       200:
 *         description: List of letters
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 count: { type: integer }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Letter' }
 *       500:
 *         description: Server error
 */
router.get('/', protect, letterValidation.query, getLetters);
/**
 * @swagger
 * /api/letters/{id}:
 *   get:
 *     summary: Get single letter by ID
 *     tags: [Letters]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Letter details
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Letter' }
 *       404:
 *         description: Letter not found
 *       500:
 *         description: Server error
 */
router.get('/:id', protect, requireStar, paramValidation.mongoId, withStarInfo(getLetter));

// POST endpoint - admin only
/**
 * @swagger
 * /api/letters:
 *   post:
 *     summary: Create letter (admin only)
 *     tags: [Letters]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [letter]
 *             properties:
 *               letter: { type: string, maxLength: 1, description: "Single uppercase letter" }
 *               letter_sound: { type: string, description: "Base64 audio or S3 URL" }
 *               letter_video: { type: string, description: "Base64 video or S3 URL" }
 *               letter_video_start_second: { type: number }
 *               letter_video_end_second: { type: number }
 *               words: { type: array, items: { type: object } }
 *               games: { type: array, items: { type: string } }
 *     responses:
 *       201:
 *         description: Letter created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Letter' }
 *       400:
 *         description: Validation / duplicate
 *       500:
 *         description: Server error
 */
router.post('/', protect, adminOnly, letterValidation.create, createLetter);

// PUT endpoint - admin only
/**
 * @swagger
 * /api/letters/{id}:
 *   put:
 *     summary: Update letter (admin only)
 *     tags: [Letters]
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
 *               letter: { type: string, maxLength: 1 }
 *               letter_sound: { type: string, description: "Base64 audio or S3 URL" }
 *               letter_video: { type: string, description: "Base64 video or S3 URL" }
 *               letter_video_start_second: { type: number }
 *               letter_video_end_second: { type: number }
 *               words: { type: array, items: { type: object } }
 *               games: { type: array, items: { type: string } }
 *     responses:
 *       200:
 *         description: Letter updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Letter' }
 *       400:
 *         description: Validation / crop error
 *       404:
 *         description: Letter not found
 *       500:
 *         description: Server error
 */
router.put('/:id', protect, adminOnly, paramValidation.mongoId, letterValidation.update, updateLetter);

// DELETE endpoint - admin only
/**
 * @swagger
 * /api/letters/{id}:
 *   delete:
 *     summary: Soft-delete letter (admin only)
 *     tags: [Letters]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Letter marked as inactive
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 data: { type: object }
 *       404:
 *         description: Letter not found
 *       500:
 *         description: Server error
 */
router.delete('/:id', protect, adminOnly, paramValidation.mongoId, deleteLetter);

module.exports = router;
