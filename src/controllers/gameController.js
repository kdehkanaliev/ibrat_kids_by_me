const Game = require('../models/Game');
const GameType = require('../models/GameType');
const { processBase64Images } = require('../middleware/upload');
const { processWordBuilderContent, getLetterSoundMap } = require('../utils/wordBuilderHelper');
const { trackGameOpen } = require('../services/statsService');

const chainWordGame = {
  id: 'chain_word',
  name: 'Chain Word Game',
  type: 'chain_word',
  level: 1,
  difficulty: 'easy',
  content: {
    title: 'Chain Word Game',
    mode: 'ai_word_chain',
    playEndpoint: '/game/play',
    resetEndpoint: '/game/reset',
    requiresSessionId: true,
  },
  correctAnswer: {
    type: 'dynamic',
  },
  points: 10,
  isActive: true,
  isDynamic: true,
};

const audioChoiceRocketGame = {
  id: 'audio_choice',
  name: 'Audio Choice Rocket',
  type: 'audio_choice',
  level: 1,
  difficulty: 'easy',
  content: {
    title: 'Audio Choice Rocket',
    mode: 'rocket_audio_choice',
    startEndpoint: '/game/audio-choice/start',
    selectEndpoint: '/game/audio-choice/select',
    stateEndpoint: '/game/audio-choice/state',
    stopEndpoint: '/game/audio-choice/stop',
    publicPreviewPath: '/audio-choice-rest/',
    requiresSessionId: true,
    requiresAuth: true,
    totalRounds: 5,
    optionsPerRound: 3,
    secondsPerRound: 5,
    inputMode: 'rocket_lane_collision',
  },
  correctAnswer: {
    type: 'dynamic',
  },
  points: 10,
  timeLimit: 25,
  isActive: true,
  isDynamic: true,
};

const carGame = {
  id: 'car_game',
  name: 'Car Game',
  type: 'car_game',
  level: 1,
  difficulty: 'easy',
  content: {
    title: 'Car Game',
    mode: 'car_word_game',
    wordsEndpoint: '/api/carGame',
    requiresAuth: true,
    wordCategories: ['greetings', 'foods'],
  },
  correctAnswer: {
    type: 'dynamic',
  },
  points: 10,
  isActive: true,
  isDynamic: true,
};

const dynamicGames = [chainWordGame, audioChoiceRocketGame, carGame];

const getDynamicGame = (id) =>
  dynamicGames.find((game) => game.id === id || game.type === id);

const getDynamicGamesForFilters = (type, difficulty) =>
  dynamicGames.filter((game) => {
    if (type && type !== game.type && type !== game.id) return false;
    if (difficulty && difficulty !== game.difficulty) return false;

    return true;
  });

const shouldIncludeChainWordGame = (type, difficulty) =>
  getDynamicGamesForFilters(type, difficulty).some(
    (game) => game.id === chainWordGame.id,
  );

const shuffleArray = (arr = []) => {
  const array = [...arr];
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
};

const shuffleColorMatchContent = (game) => {
  const colors = game.content?.colors;
  const objects = game.content?.objects;

  if (!Array.isArray(colors) || !Array.isArray(objects)) return;

  const matches = game.correctAnswer?.matches;

  if (Array.isArray(matches) && matches.length) {
    const colorsById = new Map(colors.map((color) => [String(color.id), color]));
    const objectsById = new Map(objects.map((object) => [String(object.id), object]));
    const usedColorIds = new Set();
    const usedObjectIds = new Set();
    const pairs = [];

    matches.forEach((match) => {
      if (!Array.isArray(match) || match.length < 2) return;

      const [colorId, objectId] = match;
      const color = colorsById.get(String(colorId));
      const object = objectsById.get(String(objectId));

      if (color && object) {
        usedColorIds.add(String(colorId));
        usedObjectIds.add(String(objectId));
        pairs.push({ color, object });
      }
    });

    if (pairs.length) {
      const shuffledPairs = shuffleArray(pairs);

      game.content.colors = [
        ...shuffledPairs.map((pair) => pair.color),
        ...colors.filter((color) => !usedColorIds.has(String(color.id))),
      ];
      game.content.objects = [
        ...shuffledPairs.map((pair) => pair.object),
        ...objects.filter((object) => !usedObjectIds.has(String(object.id))),
      ];
      return;
    }
  }

  const pairCount = Math.min(colors.length, objects.length);
  const shuffledPairs = shuffleArray(
    colors.slice(0, pairCount).map((color, index) => ({
      color,
      object: objects[index],
    })),
  );

  game.content.colors = [
    ...shuffledPairs.map((pair) => pair.color),
    ...colors.slice(pairCount),
  ];
  game.content.objects = [
    ...shuffledPairs.map((pair) => pair.object),
    ...objects.slice(pairCount),
  ];
};

const shuffleGameContent = (game) => {
  if (!game.random) return;

  if (['matching_pairs', 'match_card'].includes(game.type)) {
    return;
  }

  switch (game.type) {
    case 'look_and_find':
      if (game.content?.options && Array.isArray(game.content.options)) {
        game.content.options = shuffleArray(game.content.options);
      }
      break;

    case 'odd_one_out':
    case 'sort_it':
      if (game.content?.items && Array.isArray(game.content.items)) {
        game.content.items = shuffleArray(game.content.items);
      }
      break;

    case 'word_builder':
      // New structure: letters are inside each word object
      if (game.content?.words && Array.isArray(game.content.words)) {
        game.content.words.forEach((wordObj) => {
          if (wordObj.letters && Array.isArray(wordObj.letters)) {
            wordObj.letters = shuffleArray(wordObj.letters);
          }
        });
      }
      break;

    case 'shadow_match':
      if (game.content?.objects && Array.isArray(game.content.objects)) {
        game.content.objects = shuffleArray(game.content.objects);
      }
      if (game.content?.shadows && Array.isArray(game.content.shadows)) {
        game.content.shadows = shuffleArray(game.content.shadows);
      }
      break;

    case 'color_match':
      shuffleColorMatchContent(game);
      break;

    case 'image_select':
      if (game.content?.steps && Array.isArray(game.content.steps)) {
        game.content.steps = shuffleArray(game.content.steps);
        game.content.steps.forEach((step) => {
          if (step.images && Array.isArray(step.images)) {
            step.images = shuffleArray(step.images);
          }
        });
      }
      break;

    case 'rolling_select':
      if (game.content?.steps && Array.isArray(game.content.steps)) {
        game.content.steps = shuffleArray(game.content.steps);
      }
      if (game.content?.items && Array.isArray(game.content.items)) {
        game.content.items = shuffleArray(game.content.items);
      }
      break;

    default:
      break;
  }
};

const addDisplayItems = (game) => {
  if (game.type === 'rolling_select' && game.content?.items && Array.isArray(game.content.items)) {
    game.content.display_items = [
      shuffleArray(game.content.items),
      shuffleArray(game.content.items),
      shuffleArray(game.content.items),
    ];
  }
};

async function patchWordBuilderAudio(game) {
  if (game.type !== 'word_builder' || !game.content?.words) return;
  const soundMap = await getLetterSoundMap();
  for (const word of game.content.words) {
    if (!word.letters) continue;
    for (const letter of word.letters) {
      if (letter.letter) {
        letter.letter_audio = soundMap[letter.letter.toUpperCase()] || null;
      }
    }
  }
}

const processGameForResponse = async (game) => {
  shuffleGameContent(game);
  addDisplayItems(game);
  if (game.type === 'word_builder') {
    await patchWordBuilderAudio(game);
  }
};

// @desc    Get all games with filters
// @route   GET /api/games
// @access  Private
exports.getGames = async (req, res) => {
  try {
    const { type, difficulty } = req.query;
    const dynamicGamesForFilters = getDynamicGamesForFilters(type, difficulty);

    if (type && getDynamicGame(type)) {
      if (!dynamicGamesForFilters.length) {
        return res.status(200).json({
          success: true,
          count: 0,
          data: [],
        });
      }

      dynamicGamesForFilters.forEach((g) => {
        console.log(`[STATS] getGames dynamic: ${g.type} from ${req.originalUrl}`);
        incrementGameTypeOpens(g.type);
      });

      return res.status(200).json({
        success: true,
        count: dynamicGamesForFilters.length,
        data: dynamicGamesForFilters,
      });
    }

    const query = { isActive: true };

    if (type) {
      query.type = type;
    }

    if (difficulty) {
      query.difficulty = difficulty;
    }

    const games = await Game.find(query).sort({ createdAt: -1 }).lean();

    for (const game of games) {
      await processGameForResponse(game);
    }

    if (dynamicGamesForFilters.length) {
      games.push(...dynamicGamesForFilters);
    }

    res.status(200).json({
      success: true,
      count: games.length,
      data: games,
    });
  } catch (error) {
    const { type, difficulty } = req.query;

    const dynamicGamesForFilters = getDynamicGamesForFilters(type, difficulty);

    if (dynamicGamesForFilters.length) {
      return res.status(200).json({
        success: true,
        count: dynamicGamesForFilters.length,
        data: dynamicGamesForFilters,
        warning: 'Old games database is unavailable',
      });
    }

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
    const dynamicGame = getDynamicGame(req.params.id);

    if (dynamicGame) {
      console.log(`[STATS] getGame dynamic: ${dynamicGame.type} from ${req.originalUrl}`);
      incrementGameTypeOpens(dynamicGame.type);
      return res.status(200).json({
        success: true,
        data: dynamicGame,
      });
    }

    const game = await Game.findById(req.params.id).lean();

    if (!game) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Game not found' },
      });
    }

    incrementGameTypeOpens(game.type);
    console.log(`[STATS] getGame regular: ${game.type} from ${req.originalUrl}`);

    if (!req.user?.isAdmin) {
      await processGameForResponse(game);
    }

    res.status(200).json({
      success: true,
      data: game,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Error fetching game' },
    });
  }
};

// @desc    Get random game
// @route   GET /api/games/random
// @access  Private
exports.getRandomGame = async (req, res) => {
  try {
    const { type } = req.query;
    const dynamicGame = getDynamicGame(type);

    if (dynamicGame) {
      console.log(`[STATS] getRandomGame dynamic: ${dynamicGame.type} from ${req.originalUrl}`);
      incrementGameTypeOpens(dynamicGame.type);
      return res.status(200).json({
        success: true,
        data: dynamicGame,
      });
    }

    const query = { isActive: true };
    if (type) query.type = type;

    const games = await Game.aggregate([
      { $match: query },
      { $sample: { size: 1 } },
    ]);

    if (!games.length) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'No games found' },
      });
    }

    const game = games[0];

    incrementGameTypeOpens(game.type);

    await processGameForResponse(game);

    res.status(200).json({
      success: true,
      data: game,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Error fetching random game' },
    });
  }
};

// @desc    Create new game
// @route   POST /api/games
// @access  Private/Admin
exports.createGame = async (req, res) => {
  try {
    // Validate that the game type exists
    if (req.body.type) {
      const gameTypeIdentifier = req.body.type.toLowerCase();
      const gameType =
        getDynamicGame(gameTypeIdentifier) ||
        (await GameType.findOne({
          identifier: gameTypeIdentifier,
          isActive: true,
        }));

      if (!gameType) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_GAME_TYPE',
            message: `Game type '${req.body.type}' does not exist. Please create the game type first.`,
          },
        });
      }
    }

    // Process base64 images in content and upload to S3
    let processedBody = await processBase64Images(req.body, 'games');

    // Process word_builder games: split words, add letter audio, generate TTS
    if (processedBody.type === 'word_builder' && processedBody.content?.words) {
      const { content, correctAnswer } = await processWordBuilderContent(processedBody.content);
      processedBody.content = content;
      // Only auto-generate correctAnswer if not provided
      if (!processedBody.correctAnswer) {
        processedBody.correctAnswer = correctAnswer;
      }
    }

    const game = await Game.create(processedBody);

    res.status(201).json({
      success: true,
      data: game,
    });
  } catch (error) {
    console.log(error);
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

    // Validate that the game type exists if it's being updated
    if (req.body.type) {
      const gameTypeIdentifier = req.body.type.toLowerCase();
      const gameType =
        getDynamicGame(gameTypeIdentifier) ||
        (await GameType.findOne({
          identifier: gameTypeIdentifier,
          isActive: true,
        }));

      if (!gameType) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_GAME_TYPE',
            message: `Game type '${req.body.type}' does not exist. Please create the game type first.`,
          },
        });
      }
    }

    // Process base64 images in content and upload to S3
    let processedBody = await processBase64Images(req.body, 'games');

    // Process word_builder games: split words, add letter audio, generate TTS
    if (processedBody.type === 'word_builder' && processedBody.content?.words) {
      const { content, correctAnswer } = await processWordBuilderContent(processedBody.content);
      processedBody.content = content;
      // Only auto-generate correctAnswer if not provided
      if (!processedBody.correctAnswer) {
        processedBody.correctAnswer = correctAnswer;
      }
    }

    game = await Game.findByIdAndUpdate(req.params.id, processedBody, {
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

function incrementGameTypeOpens(identifier) {
  trackGameOpen(identifier);
}

// @desc    Toggle premium status of a game
// @route   PATCH /api/games/:id/premium
// @access  Private/Admin
exports.togglePremium = async (req, res) => {
  try {
    const { isPremium } = req.body;

    if (typeof isPremium !== 'boolean') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'isPremium must be a boolean',
        },
      });
    }

    const game = await Game.findByIdAndUpdate(
      req.params.id,
      { isPremium },
      { new: true, runValidators: true }
    );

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
        message: 'Error toggling premium status',
        details: error.message,
      },
    });
  }
};

exports.addDisplayItems = addDisplayItems;
exports.patchWordBuilderAudio = patchWordBuilderAudio;
exports.chainWordGame = chainWordGame;
exports.audioChoiceRocketGame = audioChoiceRocketGame;
exports.carGame = carGame;
exports.getDynamicGame = getDynamicGame;
