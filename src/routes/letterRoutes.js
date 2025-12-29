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

const router = express.Router();

// GET endpoints - all authenticated users
router.get('/', protect, letterValidation.query, getLetters);
router.get('/:id', protect, paramValidation.mongoId, getLetter);

// POST endpoint - admin only
router.post('/', protect, adminOnly, letterValidation.create, createLetter);

// PUT endpoint - admin only
router.put('/:id', protect, adminOnly, paramValidation.mongoId, letterValidation.update, updateLetter);

// DELETE endpoint - admin only
router.delete('/:id', protect, adminOnly, paramValidation.mongoId, deleteLetter);

module.exports = router;
