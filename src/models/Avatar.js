const mongoose = require('mongoose');

const avatarSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Avatar name is required'],
      trim: true,
    },
    imageUrl: {
      type: String,
      required: [true, 'Avatar image URL is required'],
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

avatarSchema.index({ isActive: 1 });

module.exports = mongoose.model('Avatar', avatarSchema);
