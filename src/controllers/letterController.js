const Letter = require('../models/Letter');

// @desc    Get all letters
// @route   GET /api/letters
// @access  Private
exports.getLetters = async (req, res) => {
  try {
    const letters = await Letter.find().sort({ letter: 1 });

    res.status(200).json({
      success: true,
      count: letters.length,
      data: letters,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching letters',
        details: error.message,
      },
    });
  }
};
