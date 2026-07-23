const mongoose = require('mongoose');

const gameTypeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Game type name is required'],
      trim: true,
    },
    identifier: {
      type: String,
      required: [true, 'Game type identifier is required'],
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^[a-z_]+$/, 'Identifier must contain only lowercase letters and underscores'],
    },
    coverImage: {
      type: String,
      required: [true, 'Cover image is required'],
    },
    audio: {
      type: String,
      default: '',
    },
    description: {
      type: String,
      default: '',
    },
    opens: {
      type: Number,
      default: 0,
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

gameTypeSchema.index({ isActive: 1 });

module.exports = mongoose.model('GameType', gameTypeSchema);
