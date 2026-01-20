const express = require('express');
const {
  getTasks,
  getTask,
  getRandomTask,
  createTask,
  updateTask,
  deleteTask,
  evaluatePronunciation,
} = require('../controllers/taskController');
const { protect, adminOnly } = require('../middleware/auth');
const { paramValidation } = require('../middleware/validators');
const { requireStar, withStarInfo } = require('../middleware/starMiddleware');
const { uploadAudio } = require('../middleware/upload');

const router = express.Router();

/**
 * @swagger
 * /api/tasks/random:
 *   get:
 *     summary: Get random task (costs 1 star)
 *     tags: [Tasks]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: type
 *         schema: { type: string, enum: [assemble_sentence, fill_in_gaps] }
 *         description: Optional task type filter
 *       - in: query
 *         name: level
 *         schema: { type: integer, minimum: 1, maximum: 10 }
 *         description: Optional level filter
 *       - in: query
 *         name: difficulty
 *         schema: { type: string, enum: [easy, medium, hard] }
 *         description: Optional difficulty filter
 *       - in: query
 *         name: skipStarDeduction
 *         schema: { type: string, enum: [true, false] }
 *         description: Skip star deduction (for nested activities)
 *     responses:
 *       200:
 *         description: Random task with star info
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Task' }
 *                 stars:
 *                   type: object
 *                   properties:
 *                     remaining: { type: integer, description: "Stars remaining (0-5)" }
 *                     resetAt: { type: string, format: date-time, description: "When stars will reset to 5" }
 *       404:
 *         description: No tasks found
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
router.get('/random', protect, requireStar, withStarInfo(getRandomTask));

/**
 * @swagger
 * /api/tasks:
 *   get:
 *     summary: Get tasks (with optional filters)
 *     tags: [Tasks]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: type
 *         schema: { type: string, enum: [assemble_sentence, fill_in_gaps] }
 *         description: Filter by task type
 *       - in: query
 *         name: level
 *         schema: { type: integer, minimum: 1, maximum: 10 }
 *         description: Filter by level
 *       - in: query
 *         name: difficulty
 *         schema: { type: string, enum: [easy, medium, hard] }
 *         description: Filter by difficulty
 *     responses:
 *       200:
 *         description: List of tasks
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 count: { type: integer }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Task' }
 *       500:
 *         description: Server error
 */
router.get('/', protect, getTasks);

/**
 * @swagger
 * /api/tasks/{id}:
 *   get:
 *     summary: Get single task by ID
 *     tags: [Tasks]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *         description: Task ID
 *       - in: query
 *         name: shuffle
 *         schema: { type: string, enum: [true, false] }
 *         description: Shuffle words array (default true)
 *     responses:
 *       200:
 *         description: Task details
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Task' }
 *       404:
 *         description: Task not found
 *       500:
 *         description: Server error
 */
router.get('/:id', protect, requireStar, paramValidation.mongoId, withStarInfo(getTask));

/**
 * @swagger
 * /api/tasks/evaluate-pronunciation:
 *   post:
 *     summary: Evaluate pronunciation of a word
 *     description: Upload an audio file and get AI-powered pronunciation evaluation. Returns a detailed score (0-100) with feedback.
 *     tags: [Tasks]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [word, audio]
 *             properties:
 *               word:
 *                 type: string
 *                 description: The target word to evaluate pronunciation against
 *                 example: "hello"
 *               audio:
 *                 type: string
 *                 format: binary
 *                 description: Audio file of the pronunciation attempt (MP3, WAV, OGG, WebM, AAC, M4A, FLAC)
 *     responses:
 *       200:
 *         description: Pronunciation evaluation completed
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     target_word: { type: string, example: "hello" }
 *                     score: { type: integer, minimum: 0, maximum: 100, example: 85 }
 *                     recognized_as: { type: string, example: "hello" }
 *                     issues:
 *                       type: array
 *                       items: { type: string }
 *                       example: ["Slight vowel quality difference in /e/"]
 *                     tips:
 *                       type: array
 *                       items: { type: string }
 *                       example: ["Try to hold the /e/ sound a bit longer", "Ensure clear /l/ articulation"]
 *                     confidence: { type: number, minimum: 0, maximum: 1, example: 0.95 }
 *                     status: { type: string, enum: [ok, unclear, unscorable], example: "ok" }
 *       400:
 *         description: Validation error (missing word or audio file)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: false }
 *                 error:
 *                   type: object
 *                   properties:
 *                     code: { type: string, example: "VALIDATION_ERROR" }
 *                     message: { type: string }
 *       500:
 *         description: Server error or API error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: false }
 *                 error:
 *                   type: object
 *                   properties:
 *                     code: { type: string, example: "SERVER_ERROR" }
 *                     message: { type: string }
 *                     details: { type: string }
 */
router.post('/evaluate-pronunciation', protect, uploadAudio, evaluatePronunciation);

/**
 * @swagger
 * /api/tasks:
 *   post:
 *     summary: Create new task (admin only)
 *     tags: [Tasks]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title, type]
 *             properties:
 *               title:
 *                 type: string
 *                 description: Task title
 *               description:
 *                 type: string
 *                 description: Task description
 *               type:
 *                 type: string
 *                 enum: [assemble_sentence, fill_in_gaps]
 *                 description: Task type
 *               level:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 10
 *                 description: Learning level
 *               difficulty:
 *                 type: string
 *                 enum: [easy, medium, hard]
 *                 description: Task difficulty
 *               resultSentence:
 *                 type: string
 *                 description: The correct complete sentence
 *               finalSentenceAudio:
 *                 type: string
 *                 description: S3 URL for the complete sentence audio
 *               words:
 *                 type: array
 *                 description: Array of word objects for assembly
 *                 items:
 *                   type: object
 *                   required: [word, audio, order]
 *                   properties:
 *                     word:
 *                       type: string
 *                       description: The word text
 *                     audio:
 *                       type: string
 *                       description: S3 URL for word audio
 *                     order:
 *                       type: integer
 *                       description: Word position in correct sequence
 *               correctSequence:
 *                 type: array
 *                 items:
 *                   type: integer
 *                 description: Array of order numbers showing correct sequence (required for assemble_sentence)
 *               sentence:
 *                 type: string
 *                 description: The complete sentence with all words (required for fill_in_gaps)
 *               sentenceAudio:
 *                 type: string
 *                 description: S3 URL for sentence audio (required for fill_in_gaps)
 *               gaps:
 *                 type: array
 *                 description: Array of gap objects for fill-in-the-gaps tasks
 *                 items:
 *                   type: object
 *                   required: [order, audio, options, correctAnswerIndex]
 *                   properties:
 *                     order:
 *                       type: integer
 *                       minimum: 1
 *                       description: Word position in sentence (1-indexed)
 *                     audio:
 *                       type: string
 *                       description: S3 URL for gap word audio
 *                     options:
 *                       type: array
 *                       items:
 *                         type: string
 *                       description: Array of word options (at least 2)
 *                     correctAnswerIndex:
 *                       type: integer
 *                       minimum: 0
 *                       description: Index of correct option (0-indexed)
 *               video:
 *                 type: string
 *                 description: S3 URL for instructional video
 *               audio:
 *                 type: string
 *                 description: S3 URL for additional audio
 *               points:
 *                 type: integer
 *                 minimum: 1
 *                 description: Points awarded for completion
 *               timeLimit:
 *                 type: integer
 *                 minimum: 1
 *                 description: Time limit in seconds
 *               relatedLetters:
 *                 type: array
 *                 items:
 *                   type: string
 *                   pattern: "^[0-9a-fA-F]{24}$"
 *                 description: Related letter IDs
 *               relatedCourse:
 *                 type: string
 *                 pattern: "^[0-9a-fA-F]{24}$"
 *                 description: Related course ID
 *     responses:
 *       201:
 *         description: Task created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Task' }
 *       400:
 *         description: Validation error
 *       500:
 *         description: Server error
 */
router.post('/', protect, adminOnly, createTask);

/**
 * @swagger
 * /api/tasks/{id}:
 *   put:
 *     summary: Update task (admin only)
 *     tags: [Tasks]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *         description: Task ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *                 description: Task title
 *               description:
 *                 type: string
 *                 description: Task description
 *               type:
 *                 type: string
 *                 enum: [assemble_sentence, fill_in_gaps]
 *                 description: Task type
 *               level:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 10
 *                 description: Learning level
 *               difficulty:
 *                 type: string
 *                 enum: [easy, medium, hard]
 *                 description: Task difficulty
 *               resultSentence:
 *                 type: string
 *                 description: The correct complete sentence
 *               finalSentenceAudio:
 *                 type: string
 *                 description: S3 URL for the complete sentence audio
 *               words:
 *                 type: array
 *                 description: Array of word objects for assembly
 *                 items:
 *                   type: object
 *                   required: [word, audio, order]
 *                   properties:
 *                     word:
 *                       type: string
 *                       description: The word text
 *                     audio:
 *                       type: string
 *                       description: S3 URL for word audio
 *                     order:
 *                       type: integer
 *                       description: Word position in correct sequence
 *               correctSequence:
 *                 type: array
 *                 items:
 *                   type: integer
 *                 description: Array of order numbers showing correct sequence (required for assemble_sentence)
 *               sentence:
 *                 type: string
 *                 description: The complete sentence with all words (required for fill_in_gaps)
 *               sentenceAudio:
 *                 type: string
 *                 description: S3 URL for sentence audio (required for fill_in_gaps)
 *               gaps:
 *                 type: array
 *                 description: Array of gap objects for fill-in-the-gaps tasks
 *                 items:
 *                   type: object
 *                   required: [order, audio, options, correctAnswerIndex]
 *                   properties:
 *                     order:
 *                       type: integer
 *                       minimum: 1
 *                       description: Word position in sentence (1-indexed)
 *                     audio:
 *                       type: string
 *                       description: S3 URL for gap word audio
 *                     options:
 *                       type: array
 *                       items:
 *                         type: string
 *                       description: Array of word options (at least 2)
 *                     correctAnswerIndex:
 *                       type: integer
 *                       minimum: 0
 *                       description: Index of correct option (0-indexed)
 *               video:
 *                 type: string
 *                 description: S3 URL for instructional video
 *               audio:
 *                 type: string
 *                 description: S3 URL for additional audio
 *               points:
 *                 type: integer
 *                 minimum: 1
 *                 description: Points awarded for completion
 *               timeLimit:
 *                 type: integer
 *                 minimum: 1
 *                 description: Time limit in seconds
 *               relatedLetters:
 *                 type: array
 *                 items:
 *                   type: string
 *                   pattern: "^[0-9a-fA-F]{24}$"
 *                 description: Related letter IDs
 *               relatedCourse:
 *                 type: string
 *                 pattern: "^[0-9a-fA-F]{24}$"
 *                 description: Related course ID
 *               isActive:
 *                 type: boolean
 *                 description: Task active status
 *     responses:
 *       200:
 *         description: Task updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/Task' }
 *       400:
 *         description: Validation error
 *       404:
 *         description: Task not found
 *       500:
 *         description: Server error
 */
router.put('/:id', protect, adminOnly, paramValidation.mongoId, updateTask);

/**
 * @swagger
 * /api/tasks/{id}:
 *   delete:
 *     summary: Soft-delete task (admin only)
 *     tags: [Tasks]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: "^[0-9a-fA-F]{24}$" }
 *         description: Task ID
 *     responses:
 *       200:
 *         description: Task marked as inactive
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 data: { type: object }
 *       404:
 *         description: Task not found
 *       500:
 *         description: Server error
 */
router.delete('/:id', protect, adminOnly, paramValidation.mongoId, deleteTask);

module.exports = router;
