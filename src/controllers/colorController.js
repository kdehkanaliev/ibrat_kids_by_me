const Color = require('../models/Color');
const {
  isBase64Audio,
  uploadBase64AudioToS3,
} = require('../middleware/upload');

// @desc    Get all colors
// @route   GET /api/colors
// @access  Private
exports.getColors = async (req, res) => {
  try {
    const query = { isActive: true };

    const colors = await Color.find(query).sort({ name: 1 });

    res.status(200).json({
      success: true,
      count: colors.length,
      data: colors,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching colors',
        details: error.message,
      },
    });
  }
};

// @desc    Get single color
// @route   GET /api/colors/:id
// @access  Private
exports.getColor = async (req, res) => {
  try {
    const color = await Color.findById(req.params.id);

    if (!color) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Color not found',
        },
      });
    }

    res.status(200).json({
      success: true,
      data: color,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Color not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching color',
        details: error.message,
      },
    });
  }
};

// @desc    Create color
// @route   POST /api/colors
// @access  Private/Admin
exports.createColor = async (req, res) => {
  try {
    let colorData = { ...req.body };

    // Process audio if it's base64
    if (colorData.audio && isBase64Audio(colorData.audio)) {
      colorData.audio = await uploadBase64AudioToS3(colorData.audio, 'colors');
    }

    const color = await Color.create(colorData);

    res.status(201).json({
      success: true,
      data: color,
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: messages.join(', '),
          details: error.errors,
        },
      });
    }

    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'DUPLICATE_ENTRY',
          message: 'Color already exists',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error creating color',
        details: error.message,
      },
    });
  }
};

// @desc    Update color
// @route   PUT /api/colors/:id
// @access  Private/Admin
exports.updateColor = async (req, res) => {
  try {
    let color = await Color.findById(req.params.id);

    if (!color) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Color not found',
        },
      });
    }

    let updateData = { ...req.body };

    // Process audio if it's base64
    if (updateData.audio && isBase64Audio(updateData.audio)) {
      updateData.audio = await uploadBase64AudioToS3(updateData.audio, 'colors');
    }

    color = await Color.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      data: color,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Color not found',
        },
      });
    }

    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: messages.join(', '),
          details: error.errors,
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error updating color',
        details: error.message,
      },
    });
  }
};

// @desc    Delete color (soft delete)
// @route   DELETE /api/colors/:id
// @access  Private/Admin
exports.deleteColor = async (req, res) => {
  try {
    const color = await Color.findById(req.params.id);

    if (!color) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Color not found',
        },
      });
    }

    color.isActive = false;
    await color.save();

    res.status(200).json({
      success: true,
      message: 'Color deleted successfully',
      data: {},
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Color not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error deleting color',
        details: error.message,
      },
    });
  }
};
