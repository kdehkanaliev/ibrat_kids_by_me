const mongoose = require('mongoose');

const coloringBookSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Coloring book name is required'],
      trim: true,
    },
    svgImage: {
      type: String,
      required: [true, 'SVG image is required'],
    },
    finalResultAudio: {
      type: String,
      default: '',
    },
    theme: {
      type: String,
      enum: {
        values: ['animals', 'nature', 'objects', 'vehicles', 'food', 'people', 'buildings', 'toys', 'other'],
        message: '{VALUE} is not a valid theme',
      },
      required: [true, 'Theme is required'],
    },
    thumbnail: {
      type: String,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    order: {
      type: Number,
      default: 0,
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

coloringBookSchema.index({ theme: 1 });
coloringBookSchema.index({ isActive: 1 });
coloringBookSchema.index({ order: 1 });

module.exports = mongoose.model('ColoringBook', coloringBookSchema);
