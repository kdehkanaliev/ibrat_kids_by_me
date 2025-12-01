const Game = require('../models/Game');

// @desc    Get all games with filters
// @route   GET /api/games
// @access  Private
exports.getGames = async (req, res) => {
  try {
    const { type, level, difficulty } = req.query;

    const query = { isActive: true };

    if (type) {
      query.type = type;
    }

    if (level) {
      query.level = parseInt(level);
    }

    if (difficulty) {
      query.difficulty = difficulty;
    }

    const games = await Game.find(query).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: games.length,
      data: games,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching games',
        details: error.message,
      },
    });
  }
};

// @desc    Get single game by ID
// @route   GET /api/games/:id
// @access  Private
exports.getGame = async (req, res) => {
  try {
    const game = await Game.findById(req.params.id);

    if (!game) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Game not found',
        },
      });
    }

    res.status(200).json({
      success: true,
      data: game,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Game not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching game',
        details: error.message,
      },
    });
  }
};

// @desc    Get random game
// @route   GET /api/games/random
// @access  Private
exports.getRandomGame = async (req, res) => {
  try {
    const { type, level } = req.query;

    const query = { isActive: true };

    if (type) {
      query.type = type;
    }

    if (level) {
      query.level = parseInt(level);
    }

    const games = await Game.aggregate([
      { $match: query },
      { $sample: { size: 1 } },
    ]);

    if (games.length === 0) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'No games found matching criteria',
        },
      });
    }

    res.status(200).json({
      success: true,
      data: games[0],
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching random game',
        details: error.message,
      },
    });
  }
};

// @desc    Create new game
// @route   POST /api/games
// @access  Private/Admin
exports.createGame = async (req, res) => {
  try {
    const game = await Game.create(req.body);

    res.status(201).json({
      success: true,
      data: game,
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
        message: 'Error creating game',
        details: error.message,
      },
    });
  }
};

// @desc    Update game
// @route   PUT /api/games/:id
// @access  Private/Admin
exports.updateGame = async (req, res) => {
  try {
    let game = await Game.findById(req.params.id);

    if (!game) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Game not found',
        },
      });
    }

    game = await Game.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      data: game,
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
          message: 'Game not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error updating game',
        details: error.message,
      },
    });
  }
};

// @desc    Delete game
// @route   DELETE /api/games/:id
// @access  Private/Admin
exports.deleteGame = async (req, res) => {
  try {
    const game = await Game.findById(req.params.id);

    if (!game) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Game not found',
        },
      });
    }

    game.isActive = false;
    await game.save();

    res.status(200).json({
      success: true,
      message: 'Game deleted successfully',
      data: {},
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Game not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error deleting game',
        details: error.message,
      },
    });
  }
};
