const express = require('express');
const {
  getCourses,
  getCourse,
  createCourse,
  updateCourse,
  deleteCourse,
  completeCourse,
} = require('../controllers/courseController');
const { protect, adminOnly } = require('../middleware/auth');
const { courseValidation, paramValidation } = require('../middleware/validators');
const { uploadCourse } = require('../middleware/upload');
const { requireStar, withStarInfo } = require('../middleware/starMiddleware');

const router = express.Router();

/**
 * @swagger
 * /api/courses:
 *   get:
 *     summary: Get all courses (with optional filters)
 *     tags: [Courses]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: level
 *         schema: { type: integer }
 *         description: Filter by course level
 *       - in: query
 *         name: difficulty
 *         schema: { type: string, enum: [easy, medium, hard] }
 *         description: Filter by difficulty
 *       - in: query
 *         name: path
 *         schema: { type: integer }
 *         description: Filter by path
 *     responses:
 *       200:
 *         description: List of courses
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 count: { type: integer }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Course' }
 *       500:
 *         description: Server error
 */
router.get('/', protect, courseValidation.query, getCourses);

/**
 * @swagger
 * /api/courses/{id}/complete:
 *   post:
 *     summary: Mark a course as completed
 *     tags: [Courses]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Course completed successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 data:
 *                   type: object
 *                   properties:
 *                     completedCourses:
 *                       type: array
 *                       items: { type: string }
 *       403:
 *         description: Course is locked
 *       404:
 *         description: Course not found
 *       500:
 *         description: Server error
 */
router.post('/:id/complete', protect, paramValidation.mongoId, completeCourse);

/**
 * @swagger
 * /api/courses/{id}:
 *   get:
 *     summary: Get course by ID
 *     tags: [Courses]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Course details
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Course' }
 *       404:
 *         description: Course not found
 *       500:
 *         description: Server error
 */
router.get('/:id', protect, requireStar, paramValidation.mongoId, withStarInfo(getCourse));

/**
 * @swagger
 * /api/courses:
 *   post:
 *     summary: Create new course (admin only)
 *     tags: [Courses]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [title, level, difficulty]
 *             properties:
 *               title: { type: string }
 *               description: { type: string }
 *               level: { type: integer }
 *               difficulty: { type: string, enum: [easy, medium, hard] }
 *               path: { type: integer, description: "Path number for grouping courses" }
 *               duration: { type: integer }
 *               introduction_text: { type: string }
 *               games: { type: string, description: "JSON array of game IDs" }
 *               tasks: { type: string, description: "JSON array of task IDs" }
 *               thumbnail: { type: string, format: binary }
 *               title_text_image: { type: string, format: binary }
 *               background_image: { type: string, format: binary }
 *               introduction_video: { type: string, format: binary }
 *               introduction_video_start_second: { type: number }
 *               introduction_video_end_second: { type: number }
 *               course_videos: { type: array, items: { type: string, format: binary } }
 *               course_videos_data: { type: string, description: "JSON metadata for each video (title, description, tests, words, start_second, end_second)" }
 *     responses:
 *       201:
 *         description: Course created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Course' }
 *       400:
 *         description: Validation / crop error
 *       500:
 *         description: Server error
 */
router.post('/', protect, adminOnly, uploadCourse, createCourse);
/**
 * @swagger
 * /api/courses/{id}:
 *   put:
 *     summary: Update course (admin only)
 *     tags: [Courses]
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
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               title: { type: string }
 *               description: { type: string }
 *               level: { type: integer }
 *               difficulty: { type: string, enum: [easy, medium, hard] }
 *               path: { type: integer, description: "Path number for grouping courses" }
 *               duration: { type: integer }
 *               introduction_text: { type: string }
 *               games: { type: string, description: "JSON array of game IDs" }
 *               tasks: { type: string, description: "JSON array of task IDs" }
 *               thumbnail: { type: string, format: binary }
 *               title_text_image: { type: string, format: binary }
 *               background_image: { type: string, format: binary }
 *               introduction_video: { type: string, format: binary }
 *               introduction_video_start_second: { type: number }
 *               introduction_video_end_second: { type: number }
 *               course_videos: { type: array, items: { type: string, format: binary } }
 *               course_videos_data: { type: string, description: "JSON metadata for each video (title, description, tests, words, start_second, end_second)" }
 *     responses:
 *       200:
 *         description: Course updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Course' }
 *       400:
 *         description: Validation / crop error
 *       404:
 *         description: Course not found
 *       500:
 *         description: Server error
 */
router.put('/:id', protect, adminOnly, paramValidation.mongoId, uploadCourse, updateCourse);
/**
 * @swagger
 * /api/courses/{id}:
 *   delete:
 *     summary: Soft-delete course (admin only)
 *     tags: [Courses]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *     responses:
 *       200:
 *         description: Course marked as inactive
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 data: { type: object }
 *       404:
 *         description: Course not found
 *       500:
 *         description: Server error
 */
router.delete('/:id', protect, adminOnly, paramValidation.mongoId, deleteCourse);

module.exports = router;
