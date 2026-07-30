const Letter = require('../models/Letter');
const {
  processBase64Images,
  isBase64Audio,
  uploadBase64AudioToS3,
  isBase64Video,
  uploadBase64VideoToS3,
  uploadBase64VideoToS3WithCrop,
} = require('../middleware/upload');
const { clearLetterSoundCache } = require('../utils/wordBuilderHelper');

// @desc    Get all letters
// @route   GET /api/letters
// @access  Private
exports.getLetters = async (req, res) => {
  try {
    const { letter } = req.query;
    const query = { isActive: true };

    if (letter) {
      query.letter = letter.toUpperCase();
    }

    const letters = await Letter.find(query).populate('games').sort({ letter: 1 });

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

// @desc    Get single letter
// @route   GET /api/letters/:id
// @access  Private
exports.getLetter = async (req, res) => {
  try {
    const letter = await Letter.findById(req.params.id).populate('games');

    if (!letter) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Letter not found',
        },
      });
    }

    res.status(200).json({
      success: true,
      data: letter,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Letter not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching letter',
        details: error.message,
      },
    });
  }
};

// @desc    Create letter
// @route   POST /api/letters
// @access  Private/Admin
exports.createLetter = async (req, res) => {
  try {
    let letterData = { ...req.body };

    // Process letter_sound if it's base64 audio
    if (letterData.letter_sound && isBase64Audio(letterData.letter_sound)) {
      letterData.letter_sound = await uploadBase64AudioToS3(letterData.letter_sound, 'letters');
    }

    // Process letter_video if it's base64 video with optional cropping
    if (letterData.letter_video && isBase64Video(letterData.letter_video)) {
      const cropOptions = {
        start_second: parseFloat(letterData.letter_video_start_second) || null,
        end_second: parseFloat(letterData.letter_video_end_second) || null,
      };
      letterData.letter_video = await uploadBase64VideoToS3WithCrop(
        letterData.letter_video,
        'letters',
        cropOptions
      );
    }

    // Clean up crop params from letterData
    delete letterData.letter_video_start_second;
    delete letterData.letter_video_end_second;

    // Process base64 images and audio in words array
    letterData = await processBase64Images(letterData, 'letters');

    let letter = await Letter.create(letterData);

    if (letterData.letter_sound) {
      clearLetterSoundCache();
    }

    letter = await letter.populate('games');

    res.status(201).json({
      success: true,
      data: letter,
    });
  } catch (error) {
    // Handle video crop validation errors
    if (error.status === 400) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: error.message,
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

    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'DUPLICATE_ENTRY',
          message: 'Letter already exists',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error creating letter',
        details: error.message,
      },
    });
  }
};

// @desc    Update letter
// @route   PUT /api/letters/:id
// @access  Private/Admin
exports.updateLetter = async (req, res) => {
  try {
    let letter = await Letter.findById(req.params.id);

    if (!letter) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Letter not found',
        },
      });
    }

    let updateData = { ...req.body };

    // Process letter_sound if it's base64 audio
    if (updateData.letter_sound && isBase64Audio(updateData.letter_sound)) {
      updateData.letter_sound = await uploadBase64AudioToS3(updateData.letter_sound, 'letters');
    }

    // Process letter_video if it's base64 video with optional cropping
    if (updateData.letter_video && isBase64Video(updateData.letter_video)) {
      const cropOptions = {
        start_second: parseFloat(updateData.letter_video_start_second) || null,
        end_second: parseFloat(updateData.letter_video_end_second) || null,
      };
      updateData.letter_video = await uploadBase64VideoToS3WithCrop(
        updateData.letter_video,
        'letters',
        cropOptions
      );
    }

    // Clean up crop params from updateData
    delete updateData.letter_video_start_second;
    delete updateData.letter_video_end_second;

    // Process base64 images and audio in words array
    updateData = await processBase64Images(updateData, 'letters');

    letter = await Letter.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    }).populate('games');

    res.status(200).json({
      success: true,
      data: letter,
    });
  } catch (error) {
    // Handle video crop validation errors
    if (error.status === 400) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: error.message,
        },
      });
    }

    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Letter not found',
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
        message: 'Error updating letter',
        details: error.message,
      },
    });
  }
};

// @desc    Delete letter (soft delete)
// @route   DELETE /api/letters/:id
// @access  Private/Admin
exports.deleteLetter = async (req, res) => {
  try {
    const letter = await Letter.findById(req.params.id);

    if (!letter) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Letter not found',
        },
      });
    }

    letter.isActive = false;
    await letter.save();

    clearLetterSoundCache();

    res.status(200).json({
      success: true,
      message: 'Letter deleted successfully',
      data: {},
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Letter not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error deleting letter',
        details: error.message,
      },
    });
  }
};
