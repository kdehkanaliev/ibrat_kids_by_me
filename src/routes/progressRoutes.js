const express = require('express');
const {
  createProgress,
  getUserProgress,
  getUserStats,
} = require('../controllers/progressController');
const { protect } = require('../middleware/auth');
const { progressValidation, paramValidation } = require('../middleware/validators');

const router = express.Router();

router.post('/', protect, progressValidation.create, createProgress);
router.get('/user/:userId', protect, paramValidation.userId, progressValidation.query, getUserProgress);
router.get('/user/:userId/stats', protect, paramValidation.userId, getUserStats);

module.exports = router;
