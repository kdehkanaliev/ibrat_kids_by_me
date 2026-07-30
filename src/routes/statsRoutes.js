const express = require('express');
const { protect } = require('../middleware/auth');
const { trackGameOpen } = require('../services/statsService');

const router = express.Router();

router.post('/track', protect, async (req, res) => {
  try {
    const { identifier, name } = req.body;

    if (!identifier) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'identifier is required',
        },
      });
    }

    await trackGameOpen(identifier, name);

    res.status(200).json({ success: true });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error tracking game open',
        details: error.message,
      },
    });
  }
});

module.exports = router;
