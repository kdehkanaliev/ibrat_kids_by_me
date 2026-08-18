const mongoose = require('mongoose');

const gameSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Game name is required']
    },
    type: {
      type: String,
      required: [true, 'Game type is required'],
      trim: true,
      lowercase: true,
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
    random: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isPremium: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: function (_doc, ret) {
        if (ret._id) {
          ret.id = ret._id.toString();
        }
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
      if (!content.words || !Array.isArray(content.words)) {
        throw new Error('Word builder game must have words array');
      }
      if (content.words.length < 1) {
        throw new Error('Word builder game must have at least one word');
      }
      content.words.forEach((wordObj, index) => {
        if (!wordObj.word || typeof wordObj.word !== 'string') {
          throw new Error(`Word at index ${index} must have a word string`);
        }
        if (!wordObj.letters || !Array.isArray(wordObj.letters)) {
          throw new Error(`Word at index ${index} must have letters array`);
        }
        // Validate letters structure (each letter should be an object with letter and letter_audio)
        wordObj.letters.forEach((letterObj, letterIndex) => {
          if (typeof letterObj !== 'object' || !letterObj.letter) {
            throw new Error(`Letter at index ${letterIndex} in word ${index} must be an object with letter property`);
          }
        });
      });
      if (!correctAnswer.words || !Array.isArray(correctAnswer.words)) {
        throw new Error('Word builder game must have words array in correctAnswer');
      }
      correctAnswer.words.forEach((answerWord, index) => {
        if (!answerWord.word || !answerWord.order || !Array.isArray(answerWord.order)) {
          throw new Error(`Answer word at index ${index} must have word string and order array`);
        }
      });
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

    case 'look_and_find':
      if (!content.categories || !Array.isArray(content.categories)) {
        throw new Error('Look and find game must have categories array');
      }
      if (content.categories.length < 1) {
        throw new Error('Look and find game must have at least one category');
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
        throw new Error('Look and find game must have options array');
      }
      if (content.options.length < 2) {
        throw new Error('Look and find game must have at least two options');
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
        throw new Error('Look and find game must have answers array in correctAnswer');
      }
      if (correctAnswer.answers.length < 1) {
        throw new Error('Look and find game must have at least one correct answer');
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
      break;

    case 'squares':
      if (!content.gridSize || typeof content.gridSize !== 'object') {
        throw new Error('Squares game must have gridSize object');
      }
      if (typeof content.gridSize.rows !== 'number' || content.gridSize.rows < 1) {
        throw new Error('Squares game gridSize must have valid rows number');
      }
      if (typeof content.gridSize.cols !== 'number' || content.gridSize.cols < 1) {
        throw new Error('Squares game gridSize must have valid cols number');
      }
      if (!content.grid || !Array.isArray(content.grid)) {
        throw new Error('Squares game must have grid array');
      }
      if (content.grid.length !== content.gridSize.rows) {
        throw new Error('Squares game grid rows must match gridSize.rows');
      }
      content.grid.forEach((row, rowIndex) => {
        if (!Array.isArray(row)) {
          throw new Error(`Grid row at index ${rowIndex} must be an array`);
        }
        if (row.length !== content.gridSize.cols) {
          throw new Error(`Grid row at index ${rowIndex} must have ${content.gridSize.cols} columns`);
        }
      });
      if (!content.words || !Array.isArray(content.words)) {
        throw new Error('Squares game must have words array');
      }
      if (content.words.length < 1) {
        throw new Error('Squares game must have at least one word');
      }
      content.words.forEach((word, index) => {
        if (!word.id) {
          throw new Error(`Word at index ${index} must have an id`);
        }
        if (!word.text || typeof word.text !== 'string') {
          throw new Error(`Word at index ${index} must have a text string`);
        }
      });
      if (!correctAnswer.wordLocations || !Array.isArray(correctAnswer.wordLocations)) {
        throw new Error('Squares game must have wordLocations array in correctAnswer');
      }
      if (correctAnswer.wordLocations.length !== content.words.length) {
        throw new Error('Squares game must have wordLocation for each word');
      }
      correctAnswer.wordLocations.forEach((location, index) => {
        if (!location.wordId) {
          throw new Error(`Word location at index ${index} must have wordId`);
        }
        if (!location.path || !Array.isArray(location.path)) {
          throw new Error(`Word location at index ${index} must have path array`);
        }
        if (location.path.length < 1) {
          throw new Error(`Word location at index ${index} must have at least one coordinate`);
        }
        location.path.forEach((coord, coordIndex) => {
          if (!Array.isArray(coord) || coord.length !== 2) {
            throw new Error(`Path coordinate at index ${coordIndex} for word location ${index} must be [row, col] array`);
          }
          if (typeof coord[0] !== 'number' || typeof coord[1] !== 'number') {
            throw new Error(`Path coordinate at index ${coordIndex} for word location ${index} must contain numbers`);
          }
        });
      });
      break;

    case 'true_false':
      if (!content.instruction || typeof content.instruction !== 'string') {
        throw new Error('True/False game must have instruction string');
      }
      if (!content.items || !Array.isArray(content.items)) {
        throw new Error('True/False game must have items array');
      }
      if (content.items.length < 1) {
        throw new Error('True/False game must have at least one item');
      }
      content.items.forEach((item, index) => {
        if (!item.id) {
          throw new Error(`Item at index ${index} must have an id`);
        }
        if (!item.statement || typeof item.statement !== 'string') {
          throw new Error(`Item at index ${index} must have a statement string`);
        }
        if (typeof item.correctAnswer !== 'boolean') {
          throw new Error(`Item at index ${index} must have a boolean correctAnswer`);
        }
      });
      if (!correctAnswer.totalRequired || typeof correctAnswer.totalRequired !== 'number') {
        throw new Error('True/False game must have totalRequired number in correctAnswer');
      }
      if (correctAnswer.totalRequired < 1) {
        throw new Error('True/False game totalRequired must be at least 1');
      }
      if (correctAnswer.totalRequired > content.items.length) {
        throw new Error('True/False game totalRequired cannot exceed number of items');
      }
      break;

    case 'coloring_book':
      if (!content.coloringBookId || typeof content.coloringBookId !== 'string') {
        throw new Error('Coloring book game must have coloringBookId string');
      }
      if (!content.availableColors || !Array.isArray(content.availableColors)) {
        throw new Error('Coloring book game must have availableColors array');
      }
      if (content.availableColors.length < 1) {
        throw new Error('Coloring book game must have at least one available color');
      }
      // correctAnswer can be empty object since it's creative (no validation needed)
      break;

    case 'image_select':
      if (!content.title || typeof content.title !== 'string') {
        throw new Error('Image select game must have title string');
      }
      if (!content.steps || !Array.isArray(content.steps)) {
        throw new Error('Image select game must have steps array');
      }
      if (content.steps.length < 1) {
        throw new Error('Image select game must have at least one step');
      }
      content.steps.forEach((step, index) => {
        if (typeof step.step !== 'number') {
          throw new Error(`Step at index ${index} must have a step number`);
        }
        if (!step.word || typeof step.word !== 'string') {
          throw new Error(`Step at index ${index} must have a word string`);
        }
        if (!step.images || !Array.isArray(step.images)) {
          throw new Error(`Step at index ${index} must have images array`);
        }
        if (step.images.length < 2) {
          throw new Error(`Step at index ${index} must have at least 2 images`);
        }
        const correctImages = step.images.filter(img => img.is_correct === true);
        if (correctImages.length !== 1) {
          throw new Error(`Step at index ${index} must have exactly one correct image`);
        }
        step.images.forEach((img, imgIndex) => {
          if (!img.id) {
            throw new Error(`Image at index ${imgIndex} in step ${index} must have an id`);
          }
          if (!img.url || typeof img.url !== 'string') {
            throw new Error(`Image at index ${imgIndex} in step ${index} must have a url string`);
          }
          if (typeof img.is_correct !== 'boolean') {
            throw new Error(`Image at index ${imgIndex} in step ${index} must have a boolean is_correct`);
          }
        });
      });
      if (!correctAnswer.totalSteps || typeof correctAnswer.totalSteps !== 'number') {
        throw new Error('Image select game must have totalSteps number in correctAnswer');
      }
      break;

    case 'rolling_select':
      if (!content.title || typeof content.title !== 'string') {
        throw new Error('Rolling select game must have title string');
      }
      if (!content.items || !Array.isArray(content.items)) {
        throw new Error('Rolling select game must have items array');
      }
      if (content.items.length < 2) {
        throw new Error('Rolling select game must have at least 2 items');
      }
      content.items.forEach((item, index) => {
        if (!item.id) {
          throw new Error(`Item at index ${index} must have an id`);
        }
        if (!item.word || typeof item.word !== 'string') {
          throw new Error(`Item at index ${index} must have a word string`);
        }
        if (!item.image_url || typeof item.image_url !== 'string') {
          throw new Error(`Item at index ${index} must have an image_url string`);
        }
      });
      if (!content.steps || !Array.isArray(content.steps)) {
        throw new Error('Rolling select game must have steps array');
      }
      if (content.steps.length < 1) {
        throw new Error('Rolling select game must have at least one step');
      }
      const itemIds = new Set(content.items.map(item => item.id));
      content.steps.forEach((step, index) => {
        if (typeof step.step !== 'number') {
          throw new Error(`Step at index ${index} must have a step number`);
        }
        if (!step.target_item_id || typeof step.target_item_id !== 'string') {
          throw new Error(`Step at index ${index} must have a target_item_id string`);
        }
        if (!itemIds.has(step.target_item_id)) {
          throw new Error(`Step at index ${index} has target_item_id '${step.target_item_id}' that does not match any item id`);
        }
      });
      if (!correctAnswer.totalSteps || typeof correctAnswer.totalSteps !== 'number') {
        throw new Error('Rolling select game must have totalSteps number in correctAnswer');
      }
      break;

    case 'chain_word':
      if (!content.playEndpoint || typeof content.playEndpoint !== 'string') {
        throw new Error('Chain word game must have playEndpoint string');
      }
      if (!content.resetEndpoint || typeof content.resetEndpoint !== 'string') {
        throw new Error('Chain word game must have resetEndpoint string');
      }
      break;

    case 'audio_choice':
      if (!content.startEndpoint || typeof content.startEndpoint !== 'string') {
        throw new Error('Audio choice game must have startEndpoint string');
      }
      if (!content.selectEndpoint || typeof content.selectEndpoint !== 'string') {
        throw new Error('Audio choice game must have selectEndpoint string');
      }
      if (!content.stateEndpoint || typeof content.stateEndpoint !== 'string') {
        throw new Error('Audio choice game must have stateEndpoint string');
      }
      if (!content.stopEndpoint || typeof content.stopEndpoint !== 'string') {
        throw new Error('Audio choice game must have stopEndpoint string');
      }
      break;

    case 'car_game':
      if (!content.wordsEndpoint || typeof content.wordsEndpoint !== 'string') {
        throw new Error('Car game must have wordsEndpoint string');
      }
      break;

    default:
      throw new Error(`Unknown game type: ${type}`);
  }
}

module.exports = mongoose.model('Game', gameSchema);
