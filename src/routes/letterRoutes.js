const express = require('express');
const { getLetters } = require('../controllers/letterController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.get('/', protect, getLetters);

module.exports = router;
