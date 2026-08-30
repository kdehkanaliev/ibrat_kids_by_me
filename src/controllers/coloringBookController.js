const ColoringBook = require('../models/ColoringBook');
const {
  isBase64Image,
  uploadBase64ToS3,
  isBase64Audio,
  uploadBase64AudioToS3,
} = require('../middleware/upload');

// @desc    Get all coloring books
// @route   GET /api/coloring-books
// @access  Private
exports.getColoringBooks = async (req, res) => {
  try {
    const { theme } = req.query;
    const query = { isActive: true };

    if (theme) {
      query.theme = theme;
    }

    const coloringBooks = await ColoringBook.find(query).sort({ order: 1, name: 1 });

    res.status(200).json({
      success: true,
      count: coloringBooks.length,
      data: coloringBooks,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching coloring books',
        details: error.message,
      },
    });
  }
};

// @desc    Get single coloring book
// @route   GET /api/coloring-books/:id
// @access  Private
exports.getColoringBook = async (req, res) => {
  try {
    const coloringBook = await ColoringBook.findById(req.params.id);

    if (!coloringBook) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Coloring book not found',
        },
      });
    }

    res.status(200).json({
      success: true,
      data: coloringBook,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Coloring book not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching coloring book',
        details: error.message,
      },
    });
  }
};

// @desc    Create coloring book
// @route   POST /api/coloring-books
// @access  Private/Admin
exports.createColoringBook = async (req, res) => {
  try {
    let bookData = { ...req.body };

    // Process svgImage if it's base64
    if (bookData.svgImage && isBase64Image(bookData.svgImage)) {
      bookData.svgImage = await uploadBase64ToS3(bookData.svgImage, 'coloring-books');
    }

    // Process thumbnail if it's base64
    if (bookData.thumbnail && isBase64Image(bookData.thumbnail)) {
      bookData.thumbnail = await uploadBase64ToS3(bookData.thumbnail, 'coloring-books');
    }

    // Process audio if it's base64
    if (bookData.finalResultAudio && isBase64Audio(bookData.finalResultAudio)) {
      bookData.finalResultAudio = await uploadBase64AudioToS3(bookData.finalResultAudio, 'coloring-books');
    }

    const coloringBook = await ColoringBook.create(bookData);

    res.status(201).json({
      success: true,
      data: coloringBook,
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
          message: 'Coloring book already exists',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error creating coloring book',
        details: error.message,
      },
    });
  }
};

// @desc    Update coloring book
// @route   PUT /api/coloring-books/:id
// @access  Private/Admin
exports.updateColoringBook = async (req, res) => {
  try {
    let coloringBook = await ColoringBook.findById(req.params.id);

    if (!coloringBook) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Coloring book not found',
        },
      });
    }

    let updateData = { ...req.body };

    // Process svgImage if it's base64
    if (updateData.svgImage && isBase64Image(updateData.svgImage)) {
      updateData.svgImage = await uploadBase64ToS3(updateData.svgImage, 'coloring-books');
    }

    // Process thumbnail if it's base64
    if (updateData.thumbnail && isBase64Image(updateData.thumbnail)) {
      updateData.thumbnail = await uploadBase64ToS3(updateData.thumbnail, 'coloring-books');
    }

    // Process audio if it's base64
    if (updateData.finalResultAudio && isBase64Audio(updateData.finalResultAudio)) {
      updateData.finalResultAudio = await uploadBase64AudioToS3(updateData.finalResultAudio, 'coloring-books');
    }

    coloringBook = await ColoringBook.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      data: coloringBook,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Coloring book not found',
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
        message: 'Error updating coloring book',
        details: error.message,
      },
    });
  }
};

// @desc    Delete coloring book (soft delete)
// @route   DELETE /api/coloring-books/:id
// @access  Private/Admin
exports.deleteColoringBook = async (req, res) => {
  try {
    const coloringBook = await ColoringBook.findById(req.params.id);

    if (!coloringBook) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Coloring book not found',
        },
      });
    }

    coloringBook.isActive = false;
    await coloringBook.save();

    res.status(200).json({
      success: true,
      message: 'Coloring book deleted successfully',
      data: {},
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Coloring book not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error deleting coloring book',
        details: error.message,
      },
    });
  }
};

// @desc    Reorder coloring books
// @route   PUT /api/coloring-books/reorder
// @access  Private/Admin
exports.reorderColoringBooks = async (req, res) => {
  try {
    const { ids } = req.body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'ids must be a non-empty array of coloring book IDs',
        },
      });
    }

    const session = await ColoringBook.startSession();
    session.startTransaction();

    try {
      for (let i = 0; i < ids.length; i++) {
        await ColoringBook.findByIdAndUpdate(
          ids[i],
          { order: i + 1 },
          { session }
        );
      }
      await session.commitTransaction();
      session.endSession();
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      throw error;
    }

    res.status(200).json({
      success: true,
      message: 'Coloring books reordered successfully',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error reordering coloring books',
        details: error.message,
      },
    });
  }
};
