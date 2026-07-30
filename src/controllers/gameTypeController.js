const fs = require('fs');
const path = require('path');
const GameType = require('../models/GameType');
const Game = require('../models/Game');
const Scene = require('../models/Scene');
const DailyOpen = require('../models/DailyOpen');
const {
  isBase64Image,
  uploadBase64ToS3,
  uploadBufferToS3,
  deleteS3ObjectByUrl,
} = require('../middleware/upload');
const {
  addDisplayItems,
  getDynamicGame,
} = require('./gameController');

const chainWordGameType = {
  id: 'chain_word',
  name: 'Chain Word Game',
  identifier: 'chain_word',
  coverImage: '',
  description: 'AI-powered English word chain game',
  isActive: true,
  isDynamic: true,
};

const audioChoiceGameType = {
  id: 'audio_choice',
  name: 'Audio Choice Rocket',
  identifier: 'audio_choice',
  coverImage: '',
  description: 'Audio-based rocket lane selection game',
  isActive: true,
  isDynamic: true,
};

const carGameType = {
  id: 'car_game',
  name: 'Car Game',
  identifier: 'car_game',
  coverImage: '',
  description: 'Car game using greetings and food words',
  isActive: true,
  isDynamic: true,
};

const dynamicGameTypes = [chainWordGameType, audioChoiceGameType, carGameType];
const dynamicGameTypeIdentifiers = dynamicGameTypes.map(
  (gameType) => gameType.identifier,
);

const legacyDynamicGameTypeFiles = {
  chain_word: 'chain-word.json',
  audio_choice: 'audio-choice.json',
};

const getLegacyCoverImage = (identifier) => {
  const fileName = legacyDynamicGameTypeFiles[identifier];

  if (!fileName) {
    return '';
  }

  try {
    const filePath = path.join(__dirname, '..', '..', 'data', fileName);
    const fileContent = fs.readFileSync(filePath, 'utf8');
    const parsedContent = JSON.parse(fileContent);

    return typeof parsedContent.coverImage === 'string'
      ? parsedContent.coverImage
      : '';
  } catch (_error) {
    return '';
  }
};

const ensureStoredDynamicGameType = async (baseGameType) => {
  const storedGameType = await GameType.findOne({
    identifier: baseGameType.identifier,
  }).lean();

  if (storedGameType) {
    return storedGameType;
  }

  const legacyCoverImage = getLegacyCoverImage(baseGameType.identifier);

  if (!legacyCoverImage) {
    return null;
  }

  return GameType.findOneAndUpdate(
    { identifier: baseGameType.identifier },
    {
      $setOnInsert: {
        name: baseGameType.name,
        identifier: baseGameType.identifier,
        coverImage: legacyCoverImage,
        description: baseGameType.description,
        isActive: baseGameType.isActive,
      },
    },
    {
      upsert: true,
      new: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    },
  ).lean();
};

const getDynamicGameType = async (id) => {
  const baseGameType = dynamicGameTypes.find(
    (gameType) => gameType.identifier === id || gameType.id === id,
  );

  if (!baseGameType) {
    return null;
  }

  const storedGameType = await ensureStoredDynamicGameType(baseGameType);

  return {
    ...baseGameType,
    _id: storedGameType?._id || baseGameType.id,
    id: storedGameType?._id
      ? storedGameType._id.toString()
      : baseGameType.id,
    coverImage: storedGameType?.coverImage || baseGameType.coverImage,
    audio: storedGameType?.audio || baseGameType.audio || '',
    description: storedGameType?.description || baseGameType.description,
    isActive:
      typeof storedGameType?.isActive === 'boolean'
        ? storedGameType.isActive
        : baseGameType.isActive,
    createdAt: storedGameType?.createdAt,
    updatedAt: storedGameType?.updatedAt,
    isDynamic: true,
  };
};

const replaceCoverImage = async ({
  req,
  res,
  baseGameType,
  folder,
  label,
}) => {
  if (!req.file) {
    const currentGameType = await getDynamicGameType(baseGameType.identifier);

    return res.status(200).json({
      success: true,
      data: currentGameType,
    });
  }

  const previousGameType = await getDynamicGameType(baseGameType.identifier);
  const previousCoverImage = previousGameType?.coverImage || '';
  const nextCoverImage = await uploadBufferToS3(
    req.file.buffer,
    folder,
    req.file.mimetype,
    req.file.originalname || 'cover-image',
  );

  if (previousCoverImage && previousCoverImage !== nextCoverImage) {
    try {
      await deleteS3ObjectByUrl(previousCoverImage);
    } catch (deleteError) {
      console.warn(
        `Could not delete previous ${label} cover image:`,
        deleteError.message,
      );
    }
  }

  await GameType.findOneAndUpdate(
    { identifier: baseGameType.identifier },
    {
      $set: {
        name: baseGameType.name,
        identifier: baseGameType.identifier,
        coverImage: nextCoverImage,
        description: baseGameType.description,
        isActive: baseGameType.isActive,
      },
    },
    {
      upsert: true,
      new: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    },
  );

  const updatedGameType = await getDynamicGameType(baseGameType.identifier);

  return res.status(200).json({
    success: true,
    data: updatedGameType,
  });
};

const replaceAudio = async ({
  req,
  res,
  baseGameType,
  folder,
  label,
}) => {
  if (!req.file) {
    const currentGameType = await getDynamicGameType(baseGameType.identifier);

    return res.status(200).json({
      success: true,
      data: currentGameType,
    });
  }

  const previousGameType = await getDynamicGameType(baseGameType.identifier);
  const previousAudio = previousGameType?.audio || '';
  const nextAudio = await uploadBufferToS3(
    req.file.buffer,
    folder,
    req.file.mimetype,
    req.file.originalname || 'audio',
  );

  if (previousAudio && previousAudio !== nextAudio) {
    try {
      await deleteS3ObjectByUrl(previousAudio);
    } catch (deleteError) {
      console.warn(
        `Could not delete previous ${label} audio:`,
        deleteError.message,
      );
    }
  }

  await GameType.findOneAndUpdate(
    { identifier: baseGameType.identifier },
    {
      $set: {
        name: baseGameType.name,
        identifier: baseGameType.identifier,
        coverImage: previousGameType?.coverImage || baseGameType.coverImage,
        audio: nextAudio,
        description: baseGameType.description,
        isActive: baseGameType.isActive,
      },
    },
    {
      upsert: true,
      new: true,
      runValidators: false,
      setDefaultsOnInsert: true,
    },
  );

  const updatedGameType = await getDynamicGameType(baseGameType.identifier);

  return res.status(200).json({
    success: true,
    data: updatedGameType,
  });
};

// @desc    Get all game types
// @route   GET /api/game-types
// @access  Private
exports.getGameTypes = async (req, res) => {
  try {
    const gameTypes = await GameType.find({}).sort({ name: 1 }).lean();
    const regularGameTypes = gameTypes.filter(
      (gameType) => !dynamicGameTypeIdentifiers.includes(gameType.identifier),
    );
    const resolvedDynamicGameTypes = await Promise.all(
      dynamicGameTypes.map((gameType) => getDynamicGameType(gameType.identifier)),
    );
    const allGameTypes = [...regularGameTypes, ...resolvedDynamicGameTypes];

    res.status(200).json({
      success: true,
      count: allGameTypes.length,
      data: allGameTypes,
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
    const dynamicGameType = await getDynamicGameType(req.params.id);

    if (dynamicGameType) {
      console.log(`[STATS] getGameType dynamic: ${dynamicGameType.identifier} from ${req.originalUrl}`);
      GameType.findOneAndUpdate(
        { identifier: dynamicGameType.identifier },
        { $inc: { opens: 1 } },
      ).catch(() => {});

      const today = new Date().toISOString().slice(0, 10);
      DailyOpen.findOneAndUpdate(
        { identifier: dynamicGameType.identifier, date: today },
        { $inc: { count: 1 } },
        { upsert: true },
      ).catch(() => {});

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

    console.log(`[STATS] getGameType regular: ${gameType.identifier} from ${req.originalUrl}`);
    GameType.findOneAndUpdate(
      { _id: gameType._id },
      { $inc: { opens: 1 } },
    ).catch(() => {});

    const today = new Date().toISOString().slice(0, 10);
    DailyOpen.findOneAndUpdate(
      { identifier: gameType.identifier, date: today },
      { $inc: { count: 1 } },
      { upsert: true },
    ).catch(() => {});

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
    const dynamicGameType = await getDynamicGameType(req.params.id);

    if (dynamicGameType) {
      const dynamicGame = getDynamicGame(dynamicGameType.identifier);
      const gameData = dynamicGame
        ? {
            ...dynamicGame,
            content:
              dynamicGameType.identifier === 'car_game'
                ? {
                    ...dynamicGame.content,
                    carAudio: dynamicGameType.audio || '',
                  }
                : dynamicGame.content,
          }
        : null;

      if (gameData) {
        console.log(`[STATS] getGamesByType dynamic: ${dynamicGameType.identifier} from ${req.originalUrl}`);
        GameType.findOneAndUpdate(
          { identifier: dynamicGameType.identifier },
          { $inc: { opens: 1 } },
        ).catch(() => {});

        const today = new Date().toISOString().slice(0, 10);
        DailyOpen.findOneAndUpdate(
          { identifier: dynamicGameType.identifier, date: today },
          { $inc: { count: 1 } },
          { upsert: true },
        ).catch(() => {});
      }

      return res.status(200).json({
        success: true,
        gameType: dynamicGameType.name,
        identifier: dynamicGameType.identifier,
        count: gameData ? 1 : 0,
        data: gameData ? [gameData] : [],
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

    console.log(`[STATS] getGamesByType regular: ${gameType.identifier} from ${req.originalUrl}`);
    GameType.findOneAndUpdate(
      { _id: gameType._id },
      { $inc: { opens: 1 } },
    ).catch(() => {});

    const today = new Date().toISOString().slice(0, 10);
    DailyOpen.findOneAndUpdate(
      { identifier: gameType.identifier, date: today },
      { $inc: { count: 1 } },
      { upsert: true },
    ).catch(() => {});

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
    return await replaceCoverImage({
      req,
      res,
      baseGameType: chainWordGameType,
      folder: 'game-types/chain-word',
      label: 'Chain Word',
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
    return await replaceCoverImage({
      req,
      res,
      baseGameType: audioChoiceGameType,
      folder: 'game-types/audio-choice',
      label: 'Audio Choice',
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

// @desc    Update Car Game cover image
// @route   PUT /api/game-types/car_game/cover-image
// @access  Private/Admin
exports.updateCarGameCoverImage = async (req, res) => {
  try {
    return await replaceCoverImage({
      req,
      res,
      baseGameType: carGameType,
      folder: 'game-types/car-game',
      label: 'Car Game',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error updating Car Game cover image',
        details: error.message,
      },
    });
  }
};

// @desc    Update Car Game audio
// @route   PUT /api/game-types/car_game/audio
// @access  Private/Admin
exports.updateCarGameAudio = async (req, res) => {
  try {
    return await replaceAudio({
      req,
      res,
      baseGameType: carGameType,
      folder: 'game-types/car-game/audio',
      label: 'Car Game',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error updating Car Game audio',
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

// @desc    Get game type statistics (sorted by opens)
// @route   GET /api/game-types/statistics
// @access  Private/Admin
exports.getGameTypeStatistics = async (req, res) => {
  try {
    const gameTypes = await GameType.find({})
      .select('name identifier opens')
      .sort({ opens: -1 })
      .lean();

    const dbIdentifiers = new Set(gameTypes.map((gt) => gt.identifier));

    const dynamicStats = dynamicGameTypes
      .filter((dgt) => !dbIdentifiers.has(dgt.identifier))
      .map((dgt) => ({
        id: dgt.id,
        name: dgt.name,
        identifier: dgt.identifier,
        opens: 0,
      }));

    const allStats = [
      ...gameTypes.map((gt) => ({
        id: gt._id.toString(),
        name: gt.name,
        identifier: gt.identifier,
        opens: gt.opens || 0,
      })),
      ...dynamicStats,
    ].sort((a, b) => b.opens - a.opens);

    res.status(200).json({
      success: true,
      data: allStats,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching game type statistics',
        details: error.message,
      },
    });
  }
};

// @desc    Get game type daily statistics
// @route   GET /api/game-types/statistics/daily
// @access  Private/Admin
exports.getGameTypeDailyStatistics = async (req, res) => {
  try {
    let { from, to, identifier } = req.query;

    from = from && from.trim() ? from.trim() : undefined;
    to = to && to.trim() ? to.trim() : undefined;

    const query = {};
    if (identifier) query.identifier = identifier;
    if (from || to) {
      query.date = {};
      if (from) query.date.$gte = from;
      if (to) query.date.$lte = to;
    }

    const dailyOpens = await DailyOpen.find(query)
      .sort({ date: -1, identifier: 1 })
      .lean();

    res.status(200).json({
      success: true,
      data: dailyOpens.map((entry) => ({
        identifier: entry.identifier,
        date: entry.date,
        count: entry.count,
      })),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching daily statistics',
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
