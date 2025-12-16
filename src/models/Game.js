const mongoose = require('mongoose');

const gameSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: [true, 'Game type is required'],
      enum: {
        values: [
          'match_card',
          'odd_one_out',
          'write_letter',
          'word_builder',
          'shadow_match',
          'color_match',
          'sort_it',
          'group_match',
          'matching_pairs',
        ],
        message: '{VALUE} is not a valid game type',
      },
    },
    level: {
      type: Number,
      min: [1, 'Level must be between 1 and 10'],
      max: [10, 'Level must be between 1 and 10'],
    },
    difficulty: {
      type: String,
      enum: {
        values: ['easy', 'medium', 'hard'],
        message: '{VALUE} is not a valid difficulty',
      },
      required: [true, 'Difficulty is required'],
    },
    content: {
      type: mongoose.Schema.Types.Mixed,
      required: [true, 'Game content is required'],
    },
    correctAnswer: {
      type: mongoose.Schema.Types.Mixed,
      required: [true, 'Correct answer is required'],
    },
    points: {
      type: Number,
      default: 10,
      min: [1, 'Points must be a positive number'],
    },
    timeLimit: {
      type: Number,
      min: [1, 'Time limit must be a positive number'],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: function (_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

gameSchema.index({ type: 1, level: 1 });
gameSchema.index({ difficulty: 1 });
gameSchema.index({ isActive: 1 });

gameSchema.pre('save', function (next) {
  try {
    validateGameContent(this.type, this.content, this.correctAnswer);
    next();
  } catch (error) {
    next(error);
  }
});

function validateGameContent(type, content, correctAnswer) {
  if (!content || typeof content !== 'object') {
    throw new Error('Content must be a valid object');
  }

  if (!correctAnswer || typeof correctAnswer !== 'object') {
    throw new Error('Correct answer must be a valid object');
  }

  switch (type) {
    case 'match_card':
      if (!content.pairs || !Array.isArray(content.pairs)) {
        throw new Error('Match card game must have pairs array');
      }
      if (!correctAnswer.matches || !Array.isArray(correctAnswer.matches)) {
        throw new Error('Match card game must have matches array in correctAnswer');
      }
      break;

    case 'odd_one_out':
      if (!content.items || !Array.isArray(content.items)) {
        throw new Error('Odd one out game must have items array');
      }
      if (typeof correctAnswer.oddOneId === 'undefined') {
        throw new Error('Odd one out game must have oddOneId in correctAnswer');
      }
      break;

    case 'write_letter':
      if (!content.letter || typeof content.letter !== 'string') {
        throw new Error('Write letter game must have letter string');
      }
      if (typeof correctAnswer.tolerance === 'undefined') {
        throw new Error('Write letter game must have tolerance in correctAnswer');
      }
      break;

    case 'word_builder':
      if (!content.targetWord || typeof content.targetWord !== 'string') {
        throw new Error('Word builder game must have targetWord string');
      }
      if (!content.letters || !Array.isArray(content.letters)) {
        throw new Error('Word builder game must have letters array');
      }
      if (!correctAnswer.word || !correctAnswer.order) {
        throw new Error('Word builder game must have word and order in correctAnswer');
      }
      break;

    case 'shadow_match':
      if (!content.objects || !Array.isArray(content.objects)) {
        throw new Error('Shadow match game must have objects array');
      }
      if (!content.shadows || !Array.isArray(content.shadows)) {
        throw new Error('Shadow match game must have shadows array');
      }
      if (!correctAnswer.matches || !Array.isArray(correctAnswer.matches)) {
        throw new Error('Shadow match game must have matches array in correctAnswer');
      }
      break;

    case 'color_match':
      if (!content.colors || !Array.isArray(content.colors)) {
        throw new Error('Color match game must have colors array');
      }
      if (!content.objects || !Array.isArray(content.objects)) {
        throw new Error('Color match game must have objects array');
      }
      if (!correctAnswer.matches || !Array.isArray(correctAnswer.matches)) {
        throw new Error('Color match game must have matches array in correctAnswer');
      }
      break;

    case 'sort_it':
      if (!content.categories || !Array.isArray(content.categories)) {
        throw new Error('Sort it game must have categories array');
      }
      if (!content.items || !Array.isArray(content.items)) {
        throw new Error('Sort it game must have items array');
      }
      if (!correctAnswer || typeof correctAnswer !== 'object') {
        throw new Error('Sort it game must have category mappings in correctAnswer');
      }
      break;

    case 'group_match':
      if (!content.categories || !Array.isArray(content.categories)) {
        throw new Error('Group match game must have categories array');
      }
      if (content.categories.length < 1) {
        throw new Error('Group match game must have at least one category');
      }
      content.categories.forEach((category, index) => {
        if (!category.id) {
          throw new Error(`Category at index ${index} must have an id`);
        }
        if (!category.text && !category.imageUrl) {
          throw new Error(`Category at index ${index} must have either text or imageUrl`);
        }
      });

      if (!content.options || !Array.isArray(content.options)) {
        throw new Error('Group match game must have options array');
      }
      if (content.options.length < 2) {
        throw new Error('Group match game must have at least two options');
      }
      content.options.forEach((option, index) => {
        if (!option.id) {
          throw new Error(`Option at index ${index} must have an id`);
        }
        if (!option.text && !option.imageUrl) {
          throw new Error(`Option at index ${index} must have either text or imageUrl`);
        }
      });

      if (!correctAnswer.answers || !Array.isArray(correctAnswer.answers)) {
        throw new Error('Group match game must have answers array in correctAnswer');
      }
      if (correctAnswer.answers.length < 1) {
        throw new Error('Group match game must have at least one correct answer');
      }
      correctAnswer.answers.forEach((answer, index) => {
        if (!answer.categoryId) {
          throw new Error(`Answer at index ${index} must have a categoryId`);
        }
        if (!answer.optionIds || !Array.isArray(answer.optionIds)) {
          throw new Error(`Answer at index ${index} must have optionIds array`);
        }
        if (answer.optionIds.length < 1) {
          throw new Error(`Answer at index ${index} must have at least one optionId`);
        }
      });
      break;

    case 'matching_pairs':
      if (!content.pairs || !Array.isArray(content.pairs)) {
        throw new Error('Matching pairs game must have pairs array in content');
      }
      if (content.pairs.length < 2) {
        throw new Error('Matching pairs game must have at least two pairs in content');
      }
      if (!correctAnswer.pairs || !Array.isArray(correctAnswer.pairs)) {
        throw new Error('Matching pairs game must have pairs array in correctAnswer');
      }
      if (correctAnswer.pairs.length < 2) {
        throw new Error('Matching pairs game must have at least two pairs in correctAnswer');
      }
      break;

    default:
      throw new Error(`Unknown game type: ${type}`);
  }
}

module.exports = mongoose.model('Game', gameSchema);
