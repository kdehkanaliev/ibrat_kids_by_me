const mongoose = require('mongoose');

const dailyOpenSchema = new mongoose.Schema({
  identifier: {
    type: String,
    required: true,
  },
  date: {
    type: String,
    required: true,
  },
  count: {
    type: Number,
    default: 0,
  },
});

dailyOpenSchema.index({ identifier: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('DailyOpen', dailyOpenSchema);
