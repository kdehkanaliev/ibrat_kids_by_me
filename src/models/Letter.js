const mongoose = require('mongoose');

const letterSchema = new mongoose.Schema(
  {
    letter: {
      type: String,
      required: [true, 'Letter is required'],
      uppercase: true,
      trim: true,
    },
    letter_sound: {
      type: String,
      default: '',
    },
    words: [
      {
        word: {
          type: String,
          required: [true, 'Word is required'],
        },
        image: {
          type: String,
          default: '',
        },
        audio: {
          type: String,
          default: '',
        },
      },
    ],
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

letterSchema.index({ letter: 1 });

module.exports = mongoose.model('Letter', letterSchema);
