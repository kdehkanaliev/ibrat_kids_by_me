const express = require('express');
const {
  getColors,
  getColor,
  createColor,
  updateColor,
  deleteColor,
} = require('../controllers/colorController');
const { protect, adminOnly } = require('../middleware/auth');
const { colorValidation, paramValidation } = require('../middleware/validators');
const { requireStar, withStarInfo } = require('../middleware/starMiddleware');

const router = express.Router();

// GET endpoints - all authenticated users
/**
 * @swagger
 * /api/colors:
 *   get:
 *     summary: Get all colors
 *     tags: [Colors]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of colors
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 count: { type: integer }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Color' }
 *       500:
 *         description: Server error
 */
router.get('/', protect, getColors);

/**
 * @swagger
 * /api/colors/{id}:
 *   get:
 *     summary: Get single color by ID
 *     tags: [Colors]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Color details
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Color' }
 *       404:
 *         description: Color not found
 *       500:
 *         description: Server error
 */
router.get('/:id', protect, requireStar, paramValidation.mongoId, withStarInfo(getColor));

// POST endpoint - admin only
/**
 * @swagger
 * /api/colors:
 *   post:
 *     summary: Create color (admin only)
 *     tags: [Colors]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, hexCode]
 *             properties:
 *               name: { type: string, minLength: 2, description: "Color name in English" }
 *               hexCode: { type: string, pattern: "^#[0-9A-F]{6}$", description: "Hex color code (e.g., #FF5733)" }
 *               audio: { type: string, description: "Base64 audio or S3 URL for color name pronunciation" }
 *     responses:
 *       201:
 *         description: Color created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Color' }
 *       400:
 *         description: Validation / duplicate
 *       500:
 *         description: Server error
 */
router.post('/', protect, adminOnly, colorValidation.create, createColor);

// PUT endpoint - admin only
/**
 * @swagger
 * /api/colors/{id}:
 *   put:
 *     summary: Update color (admin only)
 *     tags: [Colors]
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
 *               name: { type: string, minLength: 2, description: "Color name in English" }
 *               hexCode: { type: string, pattern: "^#[0-9A-F]{6}$", description: "Hex color code" }
 *               audio: { type: string, description: "Base64 audio or S3 URL" }
 *     responses:
 *       200:
 *         description: Color updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Color' }
 *       400:
 *         description: Validation error
 *       404:
 *         description: Color not found
 *       500:
 *         description: Server error
 */
router.put('/:id', protect, adminOnly, paramValidation.mongoId, colorValidation.update, updateColor);

// DELETE endpoint - admin only
/**
 * @swagger
 * /api/colors/{id}:
 *   delete:
 *     summary: Soft-delete color (admin only)
 *     tags: [Colors]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Color marked as inactive
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 data: { type: object }
 *       404:
 *         description: Color not found
 *       500:
 *         description: Server error
 */
router.delete('/:id', protect, adminOnly, paramValidation.mongoId, deleteColor);

module.exports = router;
