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
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Game" }],
      default: [],
    },
    tasks: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Task" }],
      default: [],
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

courseSchema.index({ title: 1 });
courseSchema.index({ level: 1 });
courseSchema.index({ difficulty: 1 });
courseSchema.index({ isActive: 1 });

module.exports = mongoose.model("Course", courseSchema);
