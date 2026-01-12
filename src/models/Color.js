const mongoose = require('mongoose');

const colorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Color name is required'],
      trim: true,
    },
    hexCode: {
      type: String,
      required: [true, 'Color hex code is required'],
      trim: true,
      uppercase: true,
      validate: {
        validator: function (v) {
          return /^#[0-9A-F]{6}$/i.test(v);
        },
        message: 'Hex code must be in format #RRGGBB',
      },
    },
    audio: {
      type: String,
      default: '',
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

colorSchema.index({ name: 1 });
colorSchema.index({ isActive: 1 });

module.exports = mongoose.model('Color', colorSchema);
