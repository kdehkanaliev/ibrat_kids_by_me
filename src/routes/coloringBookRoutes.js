const express = require('express');
const {
  getColoringBooks,
  getColoringBook,
  createColoringBook,
  updateColoringBook,
  deleteColoringBook,
  reorderColoringBooks,
} = require('../controllers/coloringBookController');
const { protect, adminOnly } = require('../middleware/auth');
const { coloringBookValidation, paramValidation } = require('../middleware/validators');
const { requireStar, withStarInfo } = require('../middleware/starMiddleware');

const router = express.Router();

// GET endpoints - all authenticated users
/**
 * @swagger
 * /api/coloring-books:
 *   get:
 *     summary: Get all coloring books (with optional theme filter)
 *     tags: [Coloring Books]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: theme
 *         schema:
 *           type: string
 *           enum: [animals, nature, objects, vehicles, food, people, buildings, toys, other]
 *         description: Filter by theme
 *     responses:
 *       200:
 *         description: List of coloring books
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 count: { type: integer }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/ColoringBook' }
 *       500:
 *         description: Server error
 */
router.get('/', protect, getColoringBooks);

// PUT endpoint - admin only (reorder)
/**
 * @swagger
 * /api/coloring-books/reorder:
 *   put:
 *     summary: Reorder coloring books (admin only)
 *     tags: [Coloring Books]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [ids]
 *             properties:
 *               ids:
 *                 type: array
 *                 items: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *                 description: Ordered array of coloring book IDs
 *     responses:
 *       200:
 *         description: Coloring books reordered
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *       400:
 *         description: Invalid ids
 *       500:
 *         description: Server error
 */
router.put('/reorder', protect, adminOnly, coloringBookValidation.reorder, reorderColoringBooks);

/**
 * @swagger
 * /api/coloring-books/{id}:
 *   get:
 *     summary: Get single coloring book by ID
 *     tags: [Coloring Books]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Coloring book details
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/ColoringBook' }
 *       404:
 *         description: Coloring book not found
 *       500:
 *         description: Server error
 */
router.get('/:id', protect, requireStar, paramValidation.mongoId, withStarInfo(getColoringBook));

// POST endpoint - admin only
/**
 * @swagger
 * /api/coloring-books:
 *   post:
 *     summary: Create coloring book (admin only)
 *     tags: [Coloring Books]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, svgImage, theme]
 *             properties:
 *               name: { type: string, minLength: 2, description: "Object/scene name (e.g., Lion, Tree)" }
 *               svgImage: { type: string, description: "Base64 SVG or S3 URL - SVG with defined regions/paths" }
 *               finalResultAudio: { type: string, description: "Base64 audio or S3 URL for object name pronunciation" }
 *               theme:
 *                 type: string
 *                 enum: [animals, nature, objects, vehicles, food, people, buildings, toys, other]
 *                 description: "Category/theme of the coloring book"
 *               thumbnail: { type: string, description: "Base64 image or S3 URL for preview thumbnail" }
 *     responses:
 *       201:
 *         description: Coloring book created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/ColoringBook' }
 *       400:
 *         description: Validation / duplicate
 *       500:
 *         description: Server error
 */
router.post('/', protect, adminOnly, coloringBookValidation.create, createColoringBook);

// PUT endpoint - admin only
/**
 * @swagger
 * /api/coloring-books/{id}:
 *   put:
 *     summary: Update coloring book (admin only)
 *     tags: [Coloring Books]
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
 *               name: { type: string, minLength: 2 }
 *               svgImage: { type: string, description: "Base64 SVG or S3 URL" }
 *               finalResultAudio: { type: string, description: "Base64 audio or S3 URL" }
 *               theme:
 *                 type: string
 *                 enum: [animals, nature, objects, vehicles, food, people, buildings, toys, other]
 *               thumbnail: { type: string, description: "Base64 image or S3 URL" }
 *     responses:
 *       200:
 *         description: Coloring book updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/ColoringBook' }
 *       400:
 *         description: Validation error
 *       404:
 *         description: Coloring book not found
 *       500:
 *         description: Server error
 */
router.put('/:id', protect, adminOnly, paramValidation.mongoId, coloringBookValidation.update, updateColoringBook);

// DELETE endpoint - admin only
/**
 * @swagger
 * /api/coloring-books/{id}:
 *   delete:
 *     summary: Soft-delete coloring book (admin only)
 *     tags: [Coloring Books]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Coloring book marked as inactive
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 data: { type: object }
 *       404:
 *         description: Coloring book not found
 *       500:
 *         description: Server error
 */
router.delete('/:id', protect, adminOnly, paramValidation.mongoId, deleteColoringBook);

module.exports = router;
