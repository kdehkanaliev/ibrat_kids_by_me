const UserProgress = require('../models/UserProgress');
const User = require('../models/User');
const Game = require('../models/Game');

// @desc    Submit game attempt
// @route   POST /api/progress
// @access  Private
exports.createProgress = async (req, res) => {
  try {
    const { userId, gameId, score, timeSpent, userAnswer, isCorrect } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'User not found',
        },
      });
    }

    const game = await Game.findById(gameId);
    if (!game) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Game not found',
        },
      });
    }

    const existingProgress = await UserProgress.findOne({ userId, gameId });

    let progress;

    if (existingProgress) {
      existingProgress.attempts += 1;
      existingProgress.score = score;
      existingProgress.timeSpent = timeSpent;
      existingProgress.userAnswer = userAnswer;
      existingProgress.isCorrect = isCorrect;
      existingProgress.completed = isCorrect;

      progress = await existingProgress.save();
    } else {
      progress = await UserProgress.create({
        userId,
        gameId,
        score,
        timeSpent,
        userAnswer,
        isCorrect,
        completed: isCorrect,
      });
    }

    res.status(201).json({
      success: true,
      data: progress,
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
        message: 'Error creating progress',
        details: error.message,
      },
    });
  }
};

// @desc    Get user's game history
// @route   GET /api/progress/user/:userId
// @access  Private
exports.getUserProgress = async (req, res) => {
  try {
    const { userId } = req.params;
    const { limit = 50, gameType } = req.query;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'User not found',
        },
      });
    }

    const query = { userId };

    let progressQuery = UserProgress.find(query)
      .populate('gameId')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit));

    let progressRecords = await progressQuery;

    if (gameType) {
      progressRecords = progressRecords.filter(
        (record) => record.gameId && record.gameId.type === gameType
      );
    }

    res.status(200).json({
      success: true,
      count: progressRecords.length,
      data: progressRecords,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching user progress',
        details: error.message,
      },
    });
  }
};

// @desc    Get user statistics
// @route   GET /api/progress/user/:userId/stats
// @access  Private
exports.getUserStats = async (req, res) => {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'User not found',
        },
      });
    }

    const progressRecords = await UserProgress.find({ userId }).populate('gameId');

    const totalGamesPlayed = progressRecords.length;
    const gamesCompleted = progressRecords.filter((p) => p.completed).length;
    const totalScore = progressRecords.reduce((sum, p) => sum + p.score, 0);
    const averageScore = totalGamesPlayed > 0 ? totalScore / totalGamesPlayed : 0;

    const totalTimeSpent = progressRecords.reduce(
      (sum, p) => sum + (p.timeSpent || 0),
      0
    );
    const averageTimePerGame =
      totalGamesPlayed > 0 ? totalTimeSpent / totalGamesPlayed : 0;

    const gamesByType = {};
    progressRecords.forEach((progress) => {
      if (progress.gameId && progress.gameId.type) {
        const type = progress.gameId.type;
        gamesByType[type] = (gamesByType[type] || 0) + 1;
      }
    });

    res.status(200).json({
      success: true,
      data: {
        totalGamesPlayed,
        totalScore: user.totalScore,
        averageScore: Math.round(averageScore * 10) / 10,
        gamesCompleted,
        gamesByType,
        averageTimePerGame: Math.round(averageTimePerGame * 10) / 10,
        currentLevel: user.level,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching user statistics',
        details: error.message,
      },
    });
  }
};
