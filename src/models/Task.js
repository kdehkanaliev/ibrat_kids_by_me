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

const taskSchema = new mongoose.Schema(
  {
    // Task type
    type: {
      type: String,
      enum: {
        values: ['assemble_sentence'],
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
      required: [true, 'Result sentence is required'],
      trim: true,
    },

    finalSentenceAudio: {
      type: String,
      required: [true, 'Final sentence audio URL is required'],
      trim: true,
    },

    words: {
      type: [wordSchema],
      required: [true, 'Words array is required'],
      validate: {
        validator: function (words) {
          return words && words.length > 0;
        },
        message: 'At least one word is required',
      },
    },

    correctSequence: {
      type: [Number],
      required: [true, 'Correct sequence is required'],
      validate: {
        validator: function (sequence) {
          return sequence && sequence.length > 0;
        },
        message: 'Correct sequence must contain at least one order number',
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
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Pre-save validation hook
taskSchema.pre('save', function (next) {
  // Validate that correctSequence matches the words array
  if (this.words && this.correctSequence) {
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
  next();
});

// Indexes for common queries
taskSchema.index({ level: 1, difficulty: 1 });
taskSchema.index({ type: 1, isActive: 1 });
taskSchema.index({ isActive: 1 });
taskSchema.index({ createdAt: -1 });
taskSchema.index({ relatedCourse: 1 });

module.exports = mongoose.model('Task', taskSchema);
