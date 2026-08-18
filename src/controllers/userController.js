const User = require('../models/User');
const Avatar = require('../models/Avatar');
const crypto = require('crypto');
const { getUserStars } = require('../services/starService');

// @desc    Register new user
// @route   POST /api/users
// @access  Public (but requires JWT for all routes as per requirements)
exports.createUser = async (req, res) => {
  try {
    const { name, email, password, age } = req.body;

    if (email) {
      const existingUser = await User.findOne({ email });
      if (existingUser) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'DUPLICATE_ENTRY',
            message: 'User with this email already exists',
          },
        });
      }
    }

    const user = await User.create({
      name,
      email,
      password,
      age,
    });

    const token = user.generateToken();

    res.status(201).json({
      success: true,
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          age: user.age,
          totalScore: user.totalScore,
          level: user.level,
          isAdmin: user.isAdmin,
          avatar: null,
          completedCourses: user.completedCourses,
          isPremium: user.isPremium,
          premiumExpiresAt: user.premiumExpiresAt,
          createdAt: user.createdAt,
        },
        token,
      },
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: messages.join(', '),
          details: error.errors,
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error creating user',
        details: error.message,
      },
    });
  }
};

// @desc    Login user
// @route   POST /api/users/login
// @access  Public
exports.loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Please provide email and password',
        },
      });
    }

    const user = await User.findOne({ email }).select('+password').populate('avatarId');

    if (!user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Invalid credentials',
        },
      });
    }

    const isMatch = await user.comparePassword(password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Invalid credentials',
        },
      });
    }

    const token = user.generateToken();

    // Check if premium has expired (compute in response, do not write on read)
    const premiumExpired = user.isPremium && user.premiumExpiresAt && user.premiumExpiresAt < new Date();

    res.status(200).json({
      success: true,
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          age: user.age,
          totalScore: user.totalScore,
          level: user.level,
          isAdmin: user.isAdmin,
          avatar: user.avatarId ? {
            id: user.avatarId._id,
            name: user.avatarId.name,
            imageUrl: user.avatarId.imageUrl,
          } : null,
          completedCourses: user.completedCourses,
          isPremium: premiumExpired ? false : user.isPremium,
          premiumExpiresAt: user.premiumExpiresAt,
        },
        token,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error logging in',
        details: error.message,
      },
    });
  }
};

// @desc    Create guest user
// @route   POST /api/users/guest
// @access  Public
exports.createGuest = async (req, res) => {
  try {
    const { avatarId } = req.body;

    let avatar = null;

    if (avatarId) {
      avatar = await Avatar.findOne({
        _id: avatarId,
        isActive: true,
        pre_defined: true,
      });

      if (!avatar) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: 'Avatar not found',
          },
        });
      }
    } else {
      avatar = await Avatar.findOne({
        name: /^Koko$/i,
        isActive: true,
        pre_defined: true,
      });
    }

    // Generate unique guest name
    const randomId = crypto.randomBytes(6).toString('hex');
    const guestName = `Guest_${randomId}`;

    const user = await User.create({
      name: guestName,
      guest: true,
      avatarId: avatar ? avatar._id : undefined,
    });

    const token = user.generateToken();

    res.status(201).json({
      success: true,
      data: {
        user: {
          id: user._id,
          name: user.name,
          guest: user.guest,
          totalScore: user.totalScore,
          level: user.level,
          avatar: avatar ? {
            id: avatar._id,
            name: avatar.name,
            imageUrl: avatar.imageUrl,
          } : null,
          completedCourses: user.completedCourses,
          createdAt: user.createdAt,
        },
        token,
      },
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid avatar ID format',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error creating guest user',
        details: error.message,
      },
    });
  }
};

// @desc    Convert guest user to regular user
// @route   POST /api/users/convert
// @access  Private (requires guest JWT)
exports.convertGuest = async (req, res) => {
  try {
    const { username, email, password } = req.body;

    // Check if current user is a guest
    if (!req.user.guest) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'BAD_REQUEST',
          message: 'Only guest users can be converted',
        },
      });
    }

    // Check if username already exists
    const existingUserByName = await User.findOne({ name: username });
    if (existingUserByName && existingUserByName._id.toString() !== req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'DUPLICATE_ENTRY',
          message: 'Username already taken',
        },
      });
    }

    // Check if email already exists
    const existingUserByEmail = await User.findOne({ email });
    if (existingUserByEmail) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'DUPLICATE_ENTRY',
          message: 'Email already exists',
        },
      });
    }

    // Update guest user to regular user
    const user = await User.findById(req.user._id);

    user.name = username;
    user.email = email;
    user.password = password;
    user.guest = false;

    await user.save();

    const token = user.generateToken();

    await user.populate('avatarId');

    res.status(200).json({
      success: true,
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          age: user.age,
          totalScore: user.totalScore,
          level: user.level,
          isAdmin: user.isAdmin,
          guest: user.guest,
          avatar: user.avatarId ? {
            id: user.avatarId._id,
            name: user.avatarId.name,
            imageUrl: user.avatarId.imageUrl,
          } : null,
          completedCourses: user.completedCourses,
          isPremium: user.isPremium,
          premiumExpiresAt: user.premiumExpiresAt,
        },
        token,
      },
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: messages.join(', '),
          details: error.errors,
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error converting guest user',
        details: error.message,
      },
    });
  }
};

// @desc    Get user profile
// @route   GET /api/users/:id
// @access  Private
exports.getUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).populate('avatarId');

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'User not found',
        },
      });
    }

    res.status(200).json({
      success: true,
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        age: user.age,
        totalScore: user.totalScore,
        level: user.level,
        isAdmin: user.isAdmin,
        avatar: user.avatarId ? {
          id: user.avatarId._id,
          name: user.avatarId.name,
          imageUrl: user.avatarId.imageUrl,
        } : null,
        completedCourses: user.completedCourses,
        isPremium: user.isPremium,
        premiumExpiresAt: user.premiumExpiresAt,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching user',
        details: error.message,
      },
    });
  }
};

// @desc    Update user profile
// @route   PUT /api/users/:id
// @access  Private
exports.updateUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'User not found',
        },
      });
    }

    if (req.user._id.toString() !== req.params.id && !req.user.isAdmin) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Not authorized to update this user',
        },
      });
    }

    ['name', 'email', 'age'].forEach((field) => {
      if (req.body[field] !== undefined) {
        user[field] = req.body[field];
      }
    });
    await user.save();

    await user.populate('avatarId');

    res.status(200).json({
      success: true,
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        age: user.age,
        totalScore: user.totalScore,
        level: user.level,
        isAdmin: user.isAdmin,
        avatar: user.avatarId ? {
          id: user.avatarId._id,
          name: user.avatarId.name,
          imageUrl: user.avatarId.imageUrl,
        } : null,
        completedCourses: user.completedCourses,
        isPremium: user.isPremium,
        premiumExpiresAt: user.premiumExpiresAt,
        updatedAt: user.updatedAt,
      },
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: messages.join(', '),
          details: error.errors,
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error updating user',
        details: error.message,
      },
    });
  }
};

// @desc    Get all users
// @route   GET /api/users
// @access  Private
exports.getAllUsers = async (req, res) => {
  try {
    const users = await User.find().select('-password').populate('avatarId');

    res.status(200).json({
      success: true,
      data: users.map(user => ({
        id: user._id,
        name: user.name,
        email: user.email,
        age: user.age,
        totalScore: user.totalScore,
        level: user.level,
        isAdmin: user.isAdmin,
        avatar: user.avatarId ? {
          id: user.avatarId._id,
          name: user.avatarId.name,
          imageUrl: user.avatarId.imageUrl,
        } : null,
        completedCourses: user.completedCourses,
        isPremium: user.isPremium,
        premiumExpiresAt: user.premiumExpiresAt,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      })),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching users',
        details: error.message,
      },
    });
  }
};

// @desc    Get current logged in user
// @route   GET /api/users/me
// @access  Private
exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate('avatarId');

    // Get user's star information
    let starInfo = null;
    try {
      const starData = await getUserStars(user._id.toString());
      starInfo = {
        remaining: starData.stars,
        resetAt: starData.resetAt.toISOString(),
      };
    } catch (starError) {
      console.error('Error fetching star info:', starError);
      // Continue without star info if Redis is unavailable
    }

    const responseData = {
      id: user._id,
      name: user.name,
      email: user.email,
      age: user.age,
      totalScore: user.totalScore,
      level: user.level,
      isAdmin: user.isAdmin,
      avatar: user.avatarId ? {
        id: user.avatarId._id,
        name: user.avatarId.name,
        imageUrl: user.avatarId.imageUrl,
      } : null,
      completedCourses: user.completedCourses,
    };

    // Include stars if available
    if (starInfo) {
      responseData.stars = starInfo;
    }

    // Check if premium has expired (compute in response, do not write on read)
    const premiumExpired = user.isPremium && user.premiumExpiresAt && user.premiumExpiresAt < new Date();
    responseData.isPremium = premiumExpired ? false : user.isPremium;
    responseData.premiumExpiresAt = user.premiumExpiresAt;

    res.status(200).json({
      success: true,
      data: responseData,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching user',
        details: error.message,
      },
    });
  }
};

// @desc    Update user avatar
// @route   PATCH /api/users/:id
// @access  Private
exports.patchUserAvatar = async (req, res) => {
  try {
    const { avatarId } = req.body;

    if (!avatarId) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Avatar ID is required',
        },
      });
    }

    // Check if avatar exists
    const avatar = await Avatar.findById(avatarId);
    if (!avatar) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Avatar not found',
        },
      });
    }

    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'User not found',
        },
      });
    }

    if (req.user._id.toString() !== req.params.id && !req.user.isAdmin) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Not authorized to update this user',
        },
      });
    }

    user.avatarId = avatarId;
    await user.save();

    await user.populate('avatarId');

    res.status(200).json({
      success: true,
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        age: user.age,
        totalScore: user.totalScore,
        level: user.level,
        isAdmin: user.isAdmin,
        avatar: user.avatarId ? {
          id: user.avatarId._id,
          name: user.avatarId.name,
          imageUrl: user.avatarId.imageUrl,
        } : null,
        isPremium: user.isPremium,
        premiumExpiresAt: user.premiumExpiresAt,
        updatedAt: user.updatedAt,
      },
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid avatar ID format',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error updating user avatar',
        details: error.message,
      },
    });
  }
};
