const mongoose = require('mongoose');

// Word schema for sentence assembly
const wordSchema = new mongoose.Schema(
  {
    word: {
      type: String,
      required: [true, 'Word text is required'],
      trim: true,
    },
    audio: {
      type: String,
      required: [true, 'Word audio URL is required'],
      trim: true,
    },
    order: {
      type: Number,
      required: [true, 'Word order is required'],
      min: [0, 'Order must be a non-negative number'],
    },
  },
  { _id: false }
);

// Gap schema for fill-in-the-gaps tasks
const gapSchema = new mongoose.Schema(
  {
    order: {
      type: Number,
      required: [true, 'Gap order (word position) is required'],
      min: [1, 'Order must be at least 1 (1-indexed)'],
    },
    audio: {
      type: String,
      required: [true, 'Gap audio URL is required'],
      trim: true,
    },
    options: {
      type: [String],
      required: [true, 'Gap options are required'],
      validate: {
        validator: function (options) {
          return options && options.length >= 2;
        },
        message: 'At least 2 options are required for each gap',
      },
    },
    correctAnswerIndex: {
      type: Number,
      required: [true, 'Correct answer index is required'],
      min: [0, 'Correct answer index must be non-negative'],
    },
  },
  { _id: false }
);

const taskSchema = new mongoose.Schema(
  {
    // Task type
    type: {
      type: String,
      enum: {
        values: ['assemble_sentence', 'fill_in_gaps'],
        message: '{VALUE} is not a valid task type',
      },
      required: [true, 'Task type is required'],
      default: 'assemble_sentence',
    },

    // Basic info
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
    },

    description: {
      type: String,
      default: '',
      trim: true,
    },

    // Learning level
    level: {
      type: Number,
      min: [1, 'Level must be between 1 and 10'],
      max: [10, 'Level must be between 1 and 10'],
      default: 1,
    },

    difficulty: {
      type: String,
      enum: {
        values: ['easy', 'medium', 'hard'],
        message: '{VALUE} is not a valid difficulty',
      },
      default: 'easy',
    },

    // Assemble Sentence Content
    resultSentence: {
      type: String,
      required: function () {
        return this.type === 'assemble_sentence';
      },
      trim: true,
    },

    finalSentenceAudio: {
      type: String,
      required: function () {
        return this.type === 'assemble_sentence';
      },
      trim: true,
    },

    words: {
      type: [wordSchema],
      required: function () {
        return this.type === 'assemble_sentence';
      },
      validate: {
        validator: function (words) {
          if (this.type !== 'assemble_sentence') return true;
          return words && words.length > 0;
        },
        message: 'At least one word is required for assemble_sentence tasks',
      },
    },

    correctSequence: {
      type: [Number],
      required: function () {
        return this.type === 'assemble_sentence';
      },
      validate: {
        validator: function (sequence) {
          if (this.type !== 'assemble_sentence') return true;
          return sequence && sequence.length > 0;
        },
        message: 'Correct sequence must contain at least one order number',
      },
    },

    // Fill-in-the-gaps Content
    sentence: {
      type: String,
      required: function () {
        return this.type === 'fill_in_gaps';
      },
      trim: true,
    },

    sentenceAudio: {
      type: String,
      required: function () {
        return this.type === 'fill_in_gaps';
      },
      trim: true,
    },

    gaps: {
      type: [gapSchema],
      required: function () {
        return this.type === 'fill_in_gaps';
      },
      validate: {
        validator: function (gaps) {
          if (this.type !== 'fill_in_gaps') return true;
          return gaps && gaps.length > 0;
        },
        message: 'At least one gap is required for fill_in_gaps tasks',
      },
    },

    video: {
      type: String,
      default: '',
      trim: true,
    },

    audio: {
      type: String,
      default: '',
      trim: true,
    },

    // Metadata
    points: {
      type: Number,
      default: 10,
      min: [1, 'Points must be positive'],
    },

    timeLimit: {
      type: Number,
      default: 60,
      min: [1, 'Time limit must be positive'],
    },

    // Relationships
    relatedLetters: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Letter' }],
      default: [],
    },

    relatedCourse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
    },

    // Status
    isActive: {
      type: Boolean,
      default: true,
    },

    // Created by
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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

// Pre-save validation hook
taskSchema.pre('save', function (next) {
  // Validate assemble_sentence task type
  if (this.type === 'assemble_sentence' && this.words && this.correctSequence) {
    const wordOrders = this.words.map((w) => w.order).sort((a, b) => a - b);

    // Check if all sequence numbers exist in word orders
    for (const seqNum of this.correctSequence) {
      if (!wordOrders.includes(seqNum)) {
        return next(
          new Error(
            `Correct sequence contains order number ${seqNum} which doesn't exist in words array`
          )
        );
      }
    }
  }

  // Validate fill_in_gaps task type
  if (this.type === 'fill_in_gaps' && this.gaps && this.sentence) {
    // Validate each gap's correctAnswerIndex is within options bounds
    for (const gap of this.gaps) {
      if (gap.correctAnswerIndex >= gap.options.length) {
        return next(
          new Error(
            `Gap at order ${gap.order} has correctAnswerIndex ${gap.correctAnswerIndex} but only ${gap.options.length} options`
          )
        );
      }
    }

    // Validate gap orders are within sentence word count
    const wordCount = this.sentence.trim().split(/\s+/).length;
    for (const gap of this.gaps) {
      if (gap.order > wordCount) {
        return next(
          new Error(
            `Gap order ${gap.order} exceeds sentence word count (${wordCount})`
          )
        );
      }
    }

    // Validate no duplicate gap orders
    const gapOrders = this.gaps.map((g) => g.order);
    const uniqueOrders = new Set(gapOrders);
    if (gapOrders.length !== uniqueOrders.size) {
      return next(
        new Error('Duplicate gap orders found - each gap must have a unique position')
      );
    }
  }

  next();
});

// Indexes for common queries
taskSchema.index({ level: 1, difficulty: 1 });
taskSchema.index({ type: 1, isActive: 1 });
taskSchema.index({ isActive: 1 });
taskSchema.index({ createdAt: -1 });
taskSchema.index({ relatedCourse: 1 });

// Middleware to maintain bidirectional relationship with Course
taskSchema.post('save', async function (doc) {
  try {
    if (doc.relatedCourse) {
      const Course = mongoose.model('Course');
      await Course.findByIdAndUpdate(
        doc.relatedCourse,
        { $addToSet: { tasks: doc._id } },
        { runValidators: false }
      );
    }
  } catch (error) {
    console.error('Error updating course tasks on task save:', error);
  }
});

// Store old document before update for comparison
taskSchema.pre('findOneAndUpdate', async function (next) {
  try {
    this._oldDoc = await this.model.findOne(this.getQuery());
    next();
  } catch (error) {
    next(error);
  }
});

taskSchema.post('findOneAndUpdate', async function (doc) {
  try {
    if (!doc) return;

    const update = this.getUpdate();
    const newCourseId = update.$set?.relatedCourse || update.relatedCourse;
    const oldCourseId = this._oldDoc?.relatedCourse;

    if (newCourseId && newCourseId.toString() !== oldCourseId?.toString()) {
      const Course = mongoose.model('Course');

      // Remove from old course
      if (oldCourseId) {
        await Course.findByIdAndUpdate(
          oldCourseId,
          { $pull: { tasks: doc._id } },
          { runValidators: false }
        );
      }

      // Add to new course
      await Course.findByIdAndUpdate(
        newCourseId,
        { $addToSet: { tasks: doc._id } },
        { runValidators: false }
      );
    }
  } catch (error) {
    console.error('Error updating course tasks on task update:', error);
  }
});

taskSchema.post('findOneAndDelete', async function (doc) {
  try {
    if (doc && doc.relatedCourse) {
      const Course = mongoose.model('Course');
      await Course.findByIdAndUpdate(
        doc.relatedCourse,
        { $pull: { tasks: doc._id } },
        { runValidators: false }
      );
    }
  } catch (error) {
    console.error('Error removing task from course on task delete:', error);
  }
});

taskSchema.post('deleteOne', { document: true, query: false }, async function (doc) {
  try {
    if (doc.relatedCourse) {
      const Course = mongoose.model('Course');
      await Course.findByIdAndUpdate(
        doc.relatedCourse,
        { $pull: { tasks: doc._id } },
        { runValidators: false }
      );
    }
  } catch (error) {
    console.error('Error removing task from course on task delete:', error);
  }
});

module.exports = mongoose.model('Task', taskSchema);
