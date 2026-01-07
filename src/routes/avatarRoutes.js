const express = require('express');
const {
  getAvatars,
  getAvatar,
  createAvatar,
  updateAvatar,
  deleteAvatar,
} = require('../controllers/avatarController');
const { protect, adminOnly } = require('../middleware/auth');
const { avatarValidation, paramValidation } = require('../middleware/validators');

const router = express.Router();

/**
 * @swagger
 * /api/avatars:
 *   get:
 *     summary: Get all avatars
 *     tags: [Avatars]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of avatars
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 count: { type: integer }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Avatar' }
 *       500:
 *         description: Server error
 */
router.get('/', protect, getAvatars);
/**
 * @swagger
 * /api/avatars/{id}:
 *   get:
 *     summary: Get avatar by ID
 *     tags: [Avatars]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Avatar details
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Avatar' }
 *       404:
 *         description: Avatar not found
 *       500:
 *         description: Server error
 */
router.get('/:id', protect, paramValidation.mongoId, getAvatar);

/**
 * @swagger
 * /api/avatars:
 *   post:
 *     summary: Create new avatar
 *     tags: [Avatars]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, imageUrl]
 *             properties:
 *               name: { type: string }
 *               imageUrl: { type: string, format: uri }
 *               pre_defined: { type: boolean, default: false }
 *     responses:
 *       201:
 *         description: Avatar created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Avatar' }
 *       400:
 *         description: Validation error
 *       403:
 *         description: Forbidden (admin-only pre_defined)
 *       500:
 *         description: Server error
 */
router.post('/', protect, avatarValidation.create, createAvatar);
/**
 * @swagger
 * /api/avatars/{id}:
 *   put:
 *     summary: Update avatar (admin only)
 *     tags: [Avatars]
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
 *               name: { type: string }
 *               imageUrl: { type: string, format: uri }
 *               pre_defined: { type: boolean }
 *     responses:
 *       200:
 *         description: Avatar updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Avatar' }
 *       400:
 *         description: Validation error
 *       404:
 *         description: Avatar not found
 *       500:
 *         description: Server error
 */
router.put('/:id', protect, adminOnly, paramValidation.mongoId, avatarValidation.update, updateAvatar);
/**
 * @swagger
 * /api/avatars/{id}:
 *   delete:
 *     summary: Soft-delete avatar (admin only)
 *     tags: [Avatars]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Avatar marked as inactive
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 data: { type: object }
 *       404:
 *         description: Avatar not found
 *       500:
 *         description: Server error
 */
router.delete('/:id', protect, adminOnly, paramValidation.mongoId, deleteAvatar);

module.exports = router;
