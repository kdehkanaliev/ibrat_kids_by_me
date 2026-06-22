const mongoose = require("mongoose");

const testSchema = new mongoose.Schema({
  question: {
    type: String,
    required: [true, "Test question is required"],
  },
  options: {
    type: [String],
    required: [true, "Test options are required"],
    validate: {
      validator: function (arr) {
        return arr.length >= 2;
      },
      message: "At least 2 options are required",
    },
  },
  correct_answer: {
    type: String,
    required: [true, "Correct answer is required"],
  },
  points: {
    type: Number,
    default: 10,
    min: [1, "Points must be a positive number"],
  },
});

const courseVideoSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, "Video title is required"],
  },
  description: {
    type: String,
    default: "",
  },
  video_url: {
    type: String,
    required: [true, "Video URL is required"],
  },
  tests: {
    type: [testSchema],
    default: [],
  },
  words: {
    type: [mongoose.Schema.Types.Mixed],
    default: [],
    validate: {
      validator: function (arr) {
        return arr.every((word) => {
          if (typeof word === 'string') {
            return word.trim().length > 0;
          }

          return (
            word &&
            typeof word === 'object' &&
            typeof word.text === 'string' &&
            word.text.trim().length > 0
          );
        });
      },
      message: "All words must be non-empty strings or objects with a text field",
    },
  },
});

const courseSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Course title is required"],
      trim: true,
    },
    title_text_image: {
      type: String,
      default: "",
    },
    description: {
      type: String,
      default: "",
    },
    level: {
      type: Number,
      min: [1, "Level must be at least 1"],
      max: [10, "Level must be at most 10"],
      default: 1,
    },
    difficulty: {
      type: String,
      enum: {
        values: ["easy", "medium", "hard"],
        message: "{VALUE} is not a valid difficulty",
      },
      default: "easy",
    },
    thumbnail: {
      type: String,
      default: "",
    },
    background_image: {
      type: String,
      default: "",
    },
    duration: {
      type: Number,
      min: [0, "Duration must be a positive number"],
      default: 0,
    },
    introduction_video: {
      type: String,
      default: "",
    },
    introduction_text: {
      type: String,
      default: "",
    },
    course_videos: {
      type: [courseVideoSchema],
      default: [],
    },
    games: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
      validate: {
        validator: function (arr) {
          return arr.every((game) => {
            if (typeof game === 'string') {
              return game.trim().length > 0;
            }

            return mongoose.Types.ObjectId.isValid(game);
          });
        },
        message: "Games must contain valid game IDs or dynamic game identifiers",
      },
    },
    tasks: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Task" }],
      default: [],
    },
    order: {
      type: Number,
      min: [1, "Order must be at least 1"],
    },
    path: {
      type: Number,
      required: [true, "Course path is required"],
      min: [1, "Path must be at least 1"],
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

courseSchema.index({ title: 1 });
courseSchema.index({ level: 1 });
courseSchema.index({ difficulty: 1 });
courseSchema.index({ isActive: 1 });
courseSchema.index({ path: 1 });
courseSchema.index(
  { path: 1, order: 1 },
  {
    name: 'active_course_path_order_unique',
    unique: true,
    partialFilterExpression: {
      isActive: true,
      path: { $type: 'number' },
      order: { $type: 'number' },
    },
  },
);

courseSchema.pre('validate', function (next) {
  if (this.isActive && (this.order === undefined || this.order === null)) {
    this.invalidate('order', 'Course order is required for active courses');
  }

  next();
});

// Middleware to maintain bidirectional relationship with Task
courseSchema.post('save', async function (doc) {
  try {
    if (doc.tasks && doc.tasks.length > 0) {
      const Task = mongoose.model('Task');
      await Task.updateMany(
        { _id: { $in: doc.tasks } },
        { $set: { relatedCourse: doc._id } },
        { runValidators: false }
      );
    }
  } catch (error) {
    console.error('Error updating task relatedCourse on course save:', error);
  }
});

// Store old document before update for comparison
courseSchema.pre('findOneAndUpdate', async function (next) {
  try {
    this._oldDoc = await this.model.findOne(this.getQuery());
    next();
  } catch (error) {
    next(error);
  }
});

courseSchema.post('findOneAndUpdate', async function (doc) {
  try {
    if (!doc) return;

    const update = this.getUpdate();
    const newTaskIds = update.$set?.tasks || update.tasks;

    if (newTaskIds && Array.isArray(newTaskIds)) {
      const Task = mongoose.model('Task');
      const oldTaskIds = this._oldDoc?.tasks || [];

      // Find tasks that were removed
      const removedTaskIds = oldTaskIds.filter(
        id => !newTaskIds.some(newId => newId.toString() === id.toString())
      );

      // Find tasks that were added
      const addedTaskIds = newTaskIds.filter(
        newId => !oldTaskIds.some(id => id.toString() === newId.toString())
      );

      // Clear relatedCourse from removed tasks
      if (removedTaskIds.length > 0) {
        await Task.updateMany(
          { _id: { $in: removedTaskIds } },
          { $unset: { relatedCourse: '' } },
          { runValidators: false }
        );
      }

      // Set relatedCourse for added tasks
      if (addedTaskIds.length > 0) {
        await Task.updateMany(
          { _id: { $in: addedTaskIds } },
          { $set: { relatedCourse: doc._id } },
          { runValidators: false }
        );
      }
    }
  } catch (error) {
    console.error('Error updating task relatedCourse on course update:', error);
  }
});

courseSchema.post('findOneAndDelete', async function (doc) {
  try {
    if (doc && doc.tasks && doc.tasks.length > 0) {
      const Task = mongoose.model('Task');
      await Task.updateMany(
        { _id: { $in: doc.tasks } },
        { $unset: { relatedCourse: '' } },
        { runValidators: false }
      );
    }
  } catch (error) {
    console.error('Error clearing task relatedCourse on course delete:', error);
  }
});

courseSchema.post('deleteOne', { document: true, query: false }, async function (doc) {
  try {
    if (doc.tasks && doc.tasks.length > 0) {
      const Task = mongoose.model('Task');
      await Task.updateMany(
        { _id: { $in: doc.tasks } },
        { $unset: { relatedCourse: '' } },
        { runValidators: false }
      );
    }
  } catch (error) {
    console.error('Error clearing task relatedCourse on course delete:', error);
  }
});

module.exports = mongoose.model("Course", courseSchema);
