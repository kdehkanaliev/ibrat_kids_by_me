const mongoose = require('mongoose');

const objectSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Object name is required'],
    trim: true,
  },
  image_url: {
    type: String,
    required: [true, 'Object image URL is required'],
  },
});

const dropZoneSchema = new mongoose.Schema({
  object_id: {
    type: mongoose.Schema.Types.ObjectId,
    required: [true, 'Object ID is required'],
  },
  x_min: {
    type: Number,
    required: [true, 'x_min is required'],
  },
  y_min: {
    type: Number,
    required: [true, 'y_min is required'],
  },
  x_max: {
    type: Number,
    required: [true, 'x_max is required'],
  },
  y_max: {
    type: Number,
    required: [true, 'y_max is required'],
  },
});

const sceneSchema = new mongoose.Schema(
  {
    statements: {
      type: [String],
      required: [true, 'At least one statement is required'],
      validate: {
        validator: function (v) {
          return v && v.length > 0;
        },
        message: 'At least one statement is required',
      },
    },
    image_url: {
      type: String,
      required: [true, 'Scene background image URL is required'],
    },
    objects: [objectSchema],
    drop_zones: [dropZoneSchema],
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

sceneSchema.index({ isActive: 1 });

module.exports = mongoose.model('Scene', sceneSchema);
