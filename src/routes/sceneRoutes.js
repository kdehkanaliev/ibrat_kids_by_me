const express = require('express');
const {
  getScenes,
  getScene,
  createScene,
  deleteScene,
} = require('../controllers/sceneController');
const { protect, adminOnly } = require('../middleware/auth');
const { sceneValidation, paramValidation } = require('../middleware/validators');
const { uploadScene } = require('../middleware/upload');
const { requireStar, withStarInfo } = require('../middleware/starMiddleware');

const router = express.Router();

/**
 * @swagger
 * /api/scenes:
 *   get:
 *     summary: Get all scenes (paginated)
 *     tags: [Scenes]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 20
 *         description: Number of scenes to return
 *       - in: query
 *         name: offset
 *         schema:
 *           type: integer
 *           minimum: 0
 *           default: 0
 *         description: Number of scenes to skip
 *     responses:
 *       200:
 *         description: Paginated list of scenes
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 count: { type: integer }
 *                 total: { type: integer }
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id: { type: string }
 *                       statements: { type: array, items: { type: string } }
 *                       image_url: { type: string, format: uri }
 *       500:
 *         description: Server error
 */
router.get('/', protect, sceneValidation.query, getScenes);

/**
 * @swagger
 * /api/scenes/{id}:
 *   get:
 *     summary: Get single scene by ID (costs 1 star)
 *     tags: [Scenes]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *       - in: query
 *         name: skipStarDeduction
 *         schema: { type: string, enum: ["true", "false"] }
 *         description: Skip star deduction (for preview)
 *     responses:
 *       200:
 *         description: Full scene details with objects and drop zones
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Scene' }
 *                 stars:
 *                   type: object
 *                   properties:
 *                     remaining: { type: integer }
 *                     resetAt: { type: string, format: date-time }
 *       404:
 *         description: Scene not found
 *       429:
 *         description: No stars remaining
 *       500:
 *         description: Server error
 */
router.get('/:id', protect, requireStar, paramValidation.mongoId, withStarInfo(getScene));

/**
 * @swagger
 * /api/scenes:
 *   post:
 *     summary: Create a scene (admin only, multipart/form-data)
 *     tags: [Scenes]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [statements, scene_image, object_images, objects_data, drop_zones]
 *             properties:
 *               statements:
 *                 type: string
 *                 description: 'JSON array of statements, e.g. ["Place the cat","Place the dog"]'
 *               scene_image:
 *                 type: string
 *                 format: binary
 *                 description: Scene background image file
 *               object_images:
 *                 type: array
 *                 items: { type: string, format: binary }
 *                 description: Object image files (order must match objects_data)
 *               objects_data:
 *                 type: string
 *                 description: 'JSON array of objects, e.g. [{"name":"cat"},{"name":"dog"}]'
 *               drop_zones:
 *                 type: string
 *                 description: 'JSON array of drop zones, e.g. [{"object_index":0,"x_min":0.1,"y_min":0.2,"x_max":0.4,"y_max":0.5}]'
 *     responses:
 *       201:
 *         description: Scene created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Scene' }
 *       400:
 *         description: Validation error
 *       500:
 *         description: Server error
 */
router.post('/', protect, adminOnly, uploadScene, createScene);

/**
 * @swagger
 * /api/scenes/{id}:
 *   delete:
 *     summary: Soft-delete a scene (admin only)
 *     tags: [Scenes]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Scene marked as inactive
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 data: { type: object }
 *       404:
 *         description: Scene not found
 *       500:
 *         description: Server error
 */
router.delete('/:id', protect, adminOnly, paramValidation.mongoId, deleteScene);

module.exports = router;
