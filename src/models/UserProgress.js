const mongoose = require('mongoose');

const userProgressSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true,
    },
    gameId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Game',
      required: [true, 'Game ID is required'],
      index: true,
    },
    completed: {
      type: Boolean,
      default: false,
    },
    score: {
      type: Number,
      required: [true, 'Score is required'],
      min: [0, 'Score must be between 0 and 100'],
      max: [100, 'Score must be between 0 and 100'],
    },
    attempts: {
      type: Number,
      default: 1,
      min: [1, 'Attempts must be at least 1'],
    },
    timeSpent: {
      type: Number,
      min: [0, 'Time spent must be a positive number'],
    },
    userAnswer: {
      type: mongoose.Schema.Types.Mixed,
      required: [true, 'User answer is required'],
    },
    isCorrect: {
      type: Boolean,
      required: [true, 'isCorrect field is required'],
    },
    completedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

userProgressSchema.index({ userId: 1, gameId: 1 });
userProgressSchema.index({ userId: 1, createdAt: -1 });

userProgressSchema.pre('save', function (next) {
  if (this.completed && !this.completedAt) {
    this.completedAt = new Date();
  }
  next();
});

userProgressSchema.post('save', async function (doc) {
  try {
    const User = mongoose.model('User');
    const user = await User.findById(doc.userId);

    if (user && doc.isCorrect) {
      user.totalScore += doc.score;

      user.level = Math.floor(user.totalScore / 100) + 1;

      await user.save();
    }
  } catch (error) {
    console.error('Error updating user score:', error);
  }
});

module.exports = mongoose.model('UserProgress', userProgressSchema);
