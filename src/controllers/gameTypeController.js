const GameType = require('../models/GameType');
const Game = require('../models/Game');
const Scene = require('../models/Scene');
const {
  isBase64Image,
  uploadBase64ToS3,
  deleteS3ObjectByUrl,
} = require('../middleware/upload');
const {
  addDisplayItems,
  chainWordGame,
  audioChoiceRocketGame,
} = require('./gameController');
const chainWordStore = require('../store/chainWord.store');
const audioChoiceStore = require('../store/audioChoice.store');

const getChainWordGameType = () => ({
  id: 'chain_word',
  name: 'Chain Word Game',
  identifier: 'chain_word',
  coverImage: chainWordStore.getCoverImage(),
  description: 'AI-powered English word chain game',
  isActive: true,
  isDynamic: true,
});

const getAudioChoiceGameType = () => ({
  id: 'audio_choice',
  name: 'Audio Choice Rocket',
  identifier: 'audio_choice',
  coverImage: audioChoiceStore.getCoverImage(),
  description: 'Audio-based rocket lane selection game',
  isActive: true,
  isDynamic: true,
});

const dynamicGameTypes = [getChainWordGameType, getAudioChoiceGameType];

const getDynamicGameType = (id) => {
  const gameTypeFactory = dynamicGameTypes.find(
    (factory) => factory().identifier === id || factory().id === id,
  );

  return gameTypeFactory ? gameTypeFactory() : null;
};

// @desc    Get all game types
// @route   GET /api/game-types
// @access  Private
exports.getGameTypes = async (req, res) => {
  try {
    // Empty object fetches all documents
    const gameTypes = await GameType.find({}).sort({ name: 1 }).lean();

    dynamicGameTypes.forEach((getGameType) => {
      const dynamicGameType = getGameType();
      const alreadyExists = gameTypes.some(
        (gameType) => gameType.identifier === dynamicGameType.identifier,
      );

      if (!alreadyExists) {
        gameTypes.push(dynamicGameType);
      }
    });

    res.status(200).json({
      success: true,
      count: gameTypes.length,
      data: gameTypes,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: "SERVER_ERROR",
        message: "Error fetching game types",
        details: error.message,
      },
    });
  }
};

// @desc    Get single game type
// @route   GET /api/game-types/:id
// @access  Private
exports.getGameType = async (req, res) => {
  try {
    const dynamicGameType = getDynamicGameType(req.params.id);

    if (dynamicGameType) {
      return res.status(200).json({
        success: true,
        data: dynamicGameType,
      });
    }

    const gameType = await GameType.findById(req.params.id);

    if (!gameType) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Game type not found',
        },
      });
    }

    res.status(200).json({
      success: true,
      data: gameType,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Game type not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching game type',
        details: error.message,
      },
    });
  }
};

// @desc    Get games by game type
// @route   GET /api/game-types/:id/games
// @access  Private
exports.getGamesByType = async (req, res) => {
  try {
    const dynamicGameType = getDynamicGameType(req.params.id);

    if (dynamicGameType) {
      const dynamicGame =
        dynamicGameType.identifier === 'chain_word'
          ? chainWordGame
          : audioChoiceRocketGame;

      return res.status(200).json({
        success: true,
        gameType: dynamicGameType.name,
        identifier: dynamicGameType.identifier,
        count: 1,
        data: [dynamicGame],
      });
    }

    const gameType = await GameType.findById(req.params.id);

    if (!gameType) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Game type not found',
        },
      });
    }

    // For drag_and_drop, return scenes instead of games
    if (gameType.identifier === 'drag_and_drop') {
      const scenes = await Scene.find({ isActive: true }).sort({ createdAt: -1 });

      return res.status(200).json({
        success: true,
        gameType: gameType.name,
        identifier: gameType.identifier,
        count: scenes.length,
        data: scenes,
      });
    }

    const { difficulty, level } = req.query;
    const query = {
      isActive: true,
      type: gameType.identifier // Filter by game type identifier
    };

    // Filter by difficulty if provided
    if (difficulty) {
      query.difficulty = difficulty;
    }

    // Filter by level if provided
    if (level) {
      query.level = parseInt(level);
    }

    const games = await Game.find(query).sort({ level: 1, name: 1 }).lean();

    games.forEach(addDisplayItems);

    res.status(200).json({
      success: true,
      gameType: gameType.name,
      identifier: gameType.identifier,
      count: games.length,
      data: games,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Game type not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching games by type',
        details: error.message,
      },
    });
  }
};

// @desc    Update Chain Word cover image
// @route   PUT /api/game-types/chain_word/cover-image
// @access  Private/Admin
exports.updateChainWordCoverImage = async (req, res) => {
  try {
    const { coverImage } = req.body;

    if (typeof coverImage !== 'string' || !coverImage.trim()) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'coverImage must be a non-empty string',
        },
      });
    }

    chainWordStore.setCoverImage(coverImage.trim());

    res.status(200).json({
      success: true,
      data: getChainWordGameType(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error updating Chain Word cover image',
        details: error.message,
      },
    });
  }
};

// @desc    Update Audio Choice cover image
// @route   PUT /api/game-types/audio_choice/cover-image
// @access  Private/Admin
exports.updateAudioChoiceCoverImage = async (req, res) => {
  try {
    const { coverImage } = req.body;

    if (typeof coverImage !== 'string' || !coverImage.trim()) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'coverImage must be a non-empty string',
        },
      });
    }

    const previousCoverImage = audioChoiceStore.getCoverImage();
    const nextCoverImage = isBase64Image(coverImage)
      ? await uploadBase64ToS3(coverImage, 'game-types/audio-choice')
      : coverImage.trim();

    if (previousCoverImage && previousCoverImage !== nextCoverImage) {
      try {
        await deleteS3ObjectByUrl(previousCoverImage);
      } catch (deleteError) {
        console.warn(
          'Could not delete previous Audio Choice cover image:',
          deleteError.message,
        );
      }
    }

    audioChoiceStore.setCoverImage(nextCoverImage);

    res.status(200).json({
      success: true,
      data: getAudioChoiceGameType(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error updating Audio Choice cover image',
        details: error.message,
      },
    });
  }
};

// @desc    Create game type
// @route   POST /api/game-types
// @access  Private/Admin
exports.createGameType = async (req, res) => {
  try {
    let gameTypeData = { ...req.body };

    // Process coverImage if it's base64
    if (gameTypeData.coverImage && isBase64Image(gameTypeData.coverImage)) {
      gameTypeData.coverImage = await uploadBase64ToS3(gameTypeData.coverImage, 'game-types');
    }

    const gameType = await GameType.create(gameTypeData);

    res.status(201).json({
      success: true,
      data: gameType,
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
          message: 'Game type with this name already exists',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error creating game type',
        details: error.message,
      },
    });
  }
};

// @desc    Update game type
// @route   PUT /api/game-types/:id
// @access  Private/Admin
exports.updateGameType = async (req, res) => {
  try {
    let gameType = await GameType.findById(req.params.id);

    if (!gameType) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Game type not found',
        },
      });
    }

    let updateData = { ...req.body };

    // Process coverImage if it's base64
    if (updateData.coverImage && isBase64Image(updateData.coverImage)) {
      updateData.coverImage = await uploadBase64ToS3(updateData.coverImage, 'game-types');
    }

    gameType = await GameType.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      data: gameType,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Game type not found',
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
          message: 'Game type with this name already exists',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error updating game type',
        details: error.message,
      },
    });
  }
};

// @desc    Delete game type (soft delete)
// @route   DELETE /api/game-types/:id
// @access  Private/Admin
exports.deleteGameType = async (req, res) => {
  try {
    const gameType = await GameType.findById(req.params.id);

    if (!gameType) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Game type not found',
        },
      });
    }

    gameType.isActive = false;
    await gameType.save();

    res.status(200).json({
      success: true,
      message: 'Game type deleted successfully',
      data: {},
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Game type not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error deleting game type',
        details: error.message,
      },
    });
  }
};
