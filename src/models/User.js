const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide a name'],
      minlength: [2, 'Name must be at least 2 characters'],
      trim: true,
    },
    email: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
      match: [
        /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
        'Please provide a valid email',
      ],
    },
    password: {
      type: String,
      required: function() {
        return !this.guest && this.provider === 'email';
      },
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    provider: {
      type: String,
      enum: [
        'email',
        'google',
        'apple',
        'google.com',
        'apple.com',
        'password',
        'firebase',
      ],
      default: 'email',
    },
    providerId: {
      type: String,
      index: true,
    },
    firebaseUid: {
      type: String,
      index: true,
    },
    googleProviderId: {
      type: String,
      index: true,
    },
    appleProviderId: {
      type: String,
      index: true,
    },
    avatar: {
      type: String,
      trim: true,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    age: {
      type: Number,
      min: [1, 'Age must be a positive number'],
    },
    totalScore: {
      type: Number,
      default: 0,
      min: 0,
    },
    level: {
      type: Number,
      default: 1,
      min: 1,
    },
    isAdmin: {
      type: Boolean,
      default: false,
    },
    guest: {
      type: Boolean,
      default: false,
    },
    avatarId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Avatar',
    },
    completedCourses: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Course' }],
      default: [],
    },
    isPremium: {
      type: Boolean,
      default: false,
    },
    premiumExpiresAt: {
      type: Date,
    },
    subscriptionProductId: {
      type: String,
      default: null,
    },
    subscriptionExpiresAt: {
      type: Date,
      default: null,
    },
    subscriptionStatus: {
      type: String,
      enum: ['ACTIVE', 'EXPIRED', 'CANCELED', null],
      default: null,
    },
    cancelAtPeriodEnd: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.pre('save', async function (next) {
  if (!this.isModified('password') || !this.password) {
    return next();
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.comparePassword = async function (enteredPassword) {
  if (!this.password) {
    return false;
  }
  return await bcrypt.compare(enteredPassword, this.password);
};

userSchema.methods.generateToken = function () {
  return jwt.sign(
    { id: this._id, isAdmin: this.isAdmin, guest: this.guest },
    process.env.JWT_SECRET
  );
};

userSchema.methods.generateRefreshToken = function () {
  return jwt.sign(
    { id: this._id },
    process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET
  );
};

module.exports = mongoose.model('User', userSchema);
