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
    pre_defined: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Creator is required'],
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

avatarSchema.index({ isActive: 1 });
avatarSchema.index({ pre_defined: 1 });
avatarSchema.index({ createdBy: 1 });

module.exports = mongoose.model('Avatar', avatarSchema);
