const Avatar = require('../models/Avatar');
const { processBase64Images } = require('../middleware/upload');

// @desc    Get all avatars
// @route   GET /api/avatars
// @access  Private
exports.getAvatars = async (req, res) => {
  try {
    // Return avatars that are either pre-defined or created by the requesting user
    const avatars = await Avatar.find({
      isActive: true,
      $or: [
        { pre_defined: true },
        { createdBy: req.user.id }
      ]
    }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: avatars.length,
      data: avatars,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching avatars',
        details: error.message,
      },
    });
  }
};

// @desc    Get single avatar by ID
// @route   GET /api/avatars/:id
// @access  Private
exports.getAvatar = async (req, res) => {
  try {
    const avatar = await Avatar.findById(req.params.id);

    if (!avatar) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Avatar not found' },
      });
    }

    res.status(200).json({
      success: true,
      data: avatar,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Avatar not found' },
      });
    }

    res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Error fetching avatar' },
    });
  }
};

// @desc    Create new avatar
// @route   POST /api/avatars
// @access  Private
exports.createAvatar = async (req, res) => {
  try {
    // Check if user is trying to set pre_defined to true without admin privileges
    if (req.body.pre_defined === true && !req.user.isAdmin) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Only admins can create pre-defined avatars',
        },
      });
    }

    // Process base64 image and upload to S3
    const processedBody = await processBase64Images(req.body, 'avatars');

    // Add createdBy field
    processedBody.createdBy = req.user.id;

    const avatar = await Avatar.create(processedBody);

    res.status(201).json({
      success: true,
      data: avatar,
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

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error creating avatar',
        details: error.message,
      },
    });
  }
};

// @desc    Update avatar
// @route   PUT /api/avatars/:id
// @access  Private/Admin
exports.updateAvatar = async (req, res) => {
  try {
    let avatar = await Avatar.findById(req.params.id);

    if (!avatar) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Avatar not found',
        },
      });
    }

    // Process base64 image and upload to S3
    const processedBody = await processBase64Images(req.body, 'avatars');

    avatar = await Avatar.findByIdAndUpdate(req.params.id, processedBody, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      data: avatar,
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

    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Avatar not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error updating avatar',
        details: error.message,
      },
    });
  }
};

// @desc    Delete avatar
// @route   DELETE /api/avatars/:id
// @access  Private/Admin
exports.deleteAvatar = async (req, res) => {
  try {
    const avatar = await Avatar.findById(req.params.id);

    if (!avatar) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Avatar not found',
        },
      });
    }

    avatar.isActive = false;
    await avatar.save();

    res.status(200).json({
      success: true,
      message: 'Avatar deleted successfully',
      data: {},
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Avatar not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error deleting avatar',
        details: error.message,
      },
    });
  }
};
