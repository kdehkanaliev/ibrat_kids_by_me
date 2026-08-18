const mongoose = require('mongoose');

const clickPaymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    planId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PremiumPlan',
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'paid', 'failed', 'cancelled'],
      default: 'pending',
      index: true,
    },
    clickTransId: {
      type: Number,
      sparse: true,
    },
    clickPaydocId: {
      type: Number,
    },
    merchantTransId: {
      type: String,
      required: true,
      unique: true,
    },
    merchantPrepareId: {
      type: Number,
    },
    merchantConfirmId: {
      type: Number,
    },
    premiumExpiresAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

clickPaymentSchema.index({ clickTransId: 1 });
clickPaymentSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('ClickPayment', clickPaymentSchema);
