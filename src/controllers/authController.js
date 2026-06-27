const { OAuth2Client } = require('google-auth-library');
const appleSignin = require('apple-signin-auth');
const getFirebaseAdmin = require('../../config/firebase');
const User = require('../models/User');

const googleClient = new OAuth2Client(
  process.env.GOOGLE_WEB_CLIENT_ID || process.env.GOOGLE_CLIENT_ID
);

const isConfiguredValue = (value) => {
  return Boolean(value) && !String(value).startsWith('your_');
};

const parseClientIds = (...values) => {
  return values
    .filter(Boolean)
    .flatMap((value) => String(value).split(','))
    .map((value) => value.trim())
    .filter(isConfiguredValue);
};

const getGoogleClientIds = () => {
  return parseClientIds(
    process.env.GOOGLE_CLIENT_IDS,
    process.env.GOOGLE_WEB_CLIENT_ID,
    process.env.GOOGLE_ANDROID_CLIENT_ID,
    process.env.GOOGLE_IOS_CLIENT_ID,
    process.env.GOOGLE_CLIENT_ID
  );
};

const getAppleClientIds = () => {
  return parseClientIds(process.env.APPLE_CLIENT_IDS, process.env.APPLE_CLIENT_ID);
};

const getFirebaseWebConfig = () => {
  const projectId =
    process.env.FIREBASE_WEB_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
  const authDomain =
    process.env.FIREBASE_WEB_AUTH_DOMAIN ||
    (projectId ? `${projectId}.firebaseapp.com` : null);

  return {
    apiKey: isConfiguredValue(process.env.FIREBASE_WEB_API_KEY)
      ? process.env.FIREBASE_WEB_API_KEY
      : null,
    authDomain: isConfiguredValue(authDomain) ? authDomain : null,
    projectId: isConfiguredValue(projectId) ? projectId : null,
    appId: isConfiguredValue(process.env.FIREBASE_WEB_APP_ID)
      ? process.env.FIREBASE_WEB_APP_ID
      : null,
    messagingSenderId: isConfiguredValue(
      process.env.FIREBASE_WEB_MESSAGING_SENDER_ID
    )
      ? process.env.FIREBASE_WEB_MESSAGING_SENDER_ID
      : null,
    measurementId: isConfiguredValue(process.env.FIREBASE_WEB_MEASUREMENT_ID)
      ? process.env.FIREBASE_WEB_MEASUREMENT_ID
      : null,
  };
};

const normalizeFirebaseProvider = (provider) => {
  if (typeof provider === 'string' && provider.trim()) {
    return provider.trim();
  }

  return 'firebase';
};

const normalizeEmail = (email) => {
  if (!email || typeof email !== 'string') {
    return null;
  }
  return email.trim().toLowerCase();
};

const nameFromEmail = (email) => {
  const fallbackName = email.split('@')[0].trim();
  return fallbackName.length >= 2 ? fallbackName : 'User';
};

const normalizeName = (name, email) => {
  if (typeof name === 'string' && name.trim().length >= 2) {
    return name.trim();
  }

  return nameFromEmail(email);
};

const formatAvatar = (user) => {
  if (user.avatarId) {
    return {
      id: user.avatarId._id,
      name: user.avatarId.name,
      imageUrl: user.avatarId.imageUrl,
    };
  }

  if (user.avatar) {
    return {
      imageUrl: user.avatar,
    };
  }

  return null;
};

const formatAuthUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  age: user.age,
  totalScore: user.totalScore,
  level: user.level,
  isAdmin: user.isAdmin,
  guest: user.guest,
  avatar: formatAvatar(user),
  completedCourses: user.completedCourses,
});

const sendAuthResponse = async (res, user, statusCode = 200) => {
  await user.populate('avatarId');

  const token = user.generateToken();
  const refreshToken = user.generateRefreshToken();

  return res.status(statusCode).json({
    success: true,
    data: {
      user: formatAuthUser(user),
      token,
      accessToken: token,
      refreshToken,
    },
  });
};

const upsertSocialUser = async ({
  provider,
  providerId,
  email,
  name,
  avatar,
}) => {
  const providerIdField =
    provider === 'google' ? 'googleProviderId' : 'appleProviderId';

  let user = await User.findOne({ email }).select('+password');

  if (!user) {
    user = await User.findOne({ [providerIdField]: providerId }).select(
      '+password'
    );
  }

  if (user) {
    if (user[providerIdField] && user[providerIdField] !== providerId) {
      const error = new Error(
        `This email is already linked to another ${provider} account`
      );
      error.statusCode = 409;
      error.code = 'SOCIAL_ACCOUNT_CONFLICT';
      throw error;
    }

    user[providerIdField] = providerId;

    if (!user.provider) {
      user.provider = 'email';
    }

    if (!user.providerId) {
      user.providerId = providerId;
    }

    if (avatar && !user.avatar) {
      user.avatar = avatar;
    }

    if (!user.emailVerified) {
      user.emailVerified = true;
    }

    if (!user.name && name) {
      user.name = name;
    }

    if (!user.email) {
      user.email = email;
    }

    await user.save();
    return user;
  }

  user = await User.create({
    name,
    email,
    password: null,
    provider,
    providerId,
    [providerIdField]: providerId,
    avatar,
    emailVerified: true,
  });

  return user;
};

const handleTokenError = (res, message) => {
  return res.status(401).json({
    success: false,
    error: {
      code: 'UNAUTHORIZED',
      message,
    },
  });
};

const handleServerConfigError = (res, error) => {
  return res.status(error.statusCode || 500).json({
    success: false,
    error: {
      code: error.code || 'SERVER_ERROR',
      message: error.message || 'Server auth configuration error',
    },
  });
};

const upsertFirebaseUser = async ({
  uid,
  email,
  name,
  avatar,
  provider,
  emailVerified,
}) => {
  let user = await User.findOne({ email }).select('+password');

  if (!user) {
    user = await User.findOne({ firebaseUid: uid }).select('+password');
  }

  if (user) {
    if (user.firebaseUid && user.firebaseUid !== uid) {
      const error = new Error(
        'This email is already linked to another Firebase account'
      );
      error.statusCode = 409;
      error.code = 'FIREBASE_ACCOUNT_CONFLICT';
      throw error;
    }

    if (!user.firebaseUid) {
      user.firebaseUid = uid;
    }

    if (!user.providerId) {
      user.providerId = uid;
    }

    user.provider = provider;

    if (avatar && !user.avatar) {
      user.avatar = avatar;
    }

    if (!user.emailVerified && emailVerified) {
      user.emailVerified = true;
    }

    if (!user.name && name) {
      user.name = name;
    }

    await user.save();
    return user;
  }

  return User.create({
    name,
    email,
    password: null,
    avatar: avatar || null,
    firebaseUid: uid,
    provider,
    providerId: uid,
    emailVerified,
  });
};

// @desc    Public config for browser-based Firebase auth test page
// @route   GET /auth/firebase-config
// @access  Public
exports.firebaseAuthConfig = (req, res) => {
  const firebaseWebConfig = getFirebaseWebConfig();
  const firebaseReady = Boolean(
    firebaseWebConfig.apiKey &&
      firebaseWebConfig.authDomain &&
      firebaseWebConfig.projectId &&
      firebaseWebConfig.appId
  );

  return res.status(200).json({
    success: true,
    data: {
      firebaseReady,
      firebaseWebConfig,
      missingFirebaseWebConfig: Object.entries({
        FIREBASE_WEB_API_KEY: firebaseWebConfig.apiKey,
        FIREBASE_WEB_AUTH_DOMAIN: firebaseWebConfig.authDomain,
        FIREBASE_WEB_PROJECT_ID: firebaseWebConfig.projectId,
        FIREBASE_WEB_APP_ID: firebaseWebConfig.appId,
      })
        .filter(([, value]) => !value)
        .map(([key]) => key),
      endpoint: '/auth/firebase',
    },
  });
};

// @desc    Login/register with Firebase Authentication
// @route   POST /auth/firebase
// @access  Public
exports.firebaseAuth = async (req, res) => {
  try {
    const { idToken } = req.body;

    if (!idToken) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Firebase idToken is required',
        },
      });
    }

    let decoded;

    try {
      const firebaseAdmin = getFirebaseAdmin();
      decoded = await firebaseAdmin.auth().verifyIdToken(idToken);
    } catch (error) {
      if (error.code === 'FIREBASE_CONFIG_MISSING') {
        return handleServerConfigError(res, error);
      }

      return handleTokenError(res, 'Invalid Firebase token');
    }

    const email = normalizeEmail(decoded.email);

    if (!decoded.uid || !email) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Firebase token must include uid and email',
        },
      });
    }

    const provider = normalizeFirebaseProvider(
      decoded.firebase?.sign_in_provider
    );
    const emailVerified = Boolean(decoded.email_verified ?? true);

    const user = await upsertFirebaseUser({
      uid: decoded.uid,
      email,
      name: normalizeName(decoded.name, email),
      avatar: decoded.picture,
      provider,
      emailVerified,
    });

    return sendAuthResponse(res, user);
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code || 'FIREBASE_AUTH_ERROR',
          message: error.message,
        },
      });
    }

    return res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error signing in with Firebase',
        details: error.message,
      },
    });
  }
};

// @desc    Public config for browser-based social auth test page
// @route   GET /auth/social-config
// @access  Public
exports.socialAuthConfig = (req, res) => {
  const googleWebClientId =
    process.env.GOOGLE_WEB_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;

  return res.status(200).json({
    success: true,
    data: {
      googleClientId: isConfiguredValue(googleWebClientId)
        ? googleWebClientId
        : null,
      appleClientId: isConfiguredValue(process.env.APPLE_CLIENT_ID)
        ? process.env.APPLE_CLIENT_ID
        : null,
      appleRedirectUri: isConfiguredValue(process.env.APPLE_REDIRECT_URI)
        ? process.env.APPLE_REDIRECT_URI
        : null,
    },
  });
};

// @desc    Login/register with Google
// @route   POST /auth/google
// @access  Public
exports.googleAuth = async (req, res) => {
  try {
    const idToken = req.body.idToken || req.body.credential;

    if (!idToken) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Google idToken or credential is required',
        },
      });
    }

    const googleClientIds = getGoogleClientIds();

    if (!googleClientIds.length) {
      return res.status(500).json({
        success: false,
        error: {
          code: 'SERVER_ERROR',
          message:
            'GOOGLE_WEB_CLIENT_ID, GOOGLE_ANDROID_CLIENT_ID, or GOOGLE_IOS_CLIENT_ID is not configured',
        },
      });
    }

    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: googleClientIds,
    });

    const payload = ticket.getPayload();
    const email = normalizeEmail(payload.email);

    if (!email || !payload.sub) {
      return handleTokenError(res, 'Invalid Google token payload');
    }

    const user = await upsertSocialUser({
      provider: 'google',
      providerId: payload.sub,
      email,
      name: normalizeName(payload.name, email),
      avatar: payload.picture,
    });

    return sendAuthResponse(res, user);
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code || 'SOCIAL_AUTH_ERROR',
          message: error.message,
        },
      });
    }

    return handleTokenError(res, 'Invalid Google token');
  }
};

// @desc    Login/register with Apple
// @route   POST /auth/apple
// @access  Public
exports.appleAuth = async (req, res) => {
  try {
    const { identityToken, name, fullName } = req.body;

    if (!identityToken) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Apple identityToken is required',
        },
      });
    }

    const appleClientIds = getAppleClientIds();

    if (!appleClientIds.length) {
      return res.status(500).json({
        success: false,
        error: {
          code: 'SERVER_ERROR',
          message: 'APPLE_CLIENT_ID or APPLE_CLIENT_IDS is not configured',
        },
      });
    }

    const payload = await appleSignin.verifyIdToken(identityToken, {
      audience: appleClientIds,
    });

    const email = normalizeEmail(payload.email);

    if (!email || !payload.sub) {
      return handleTokenError(res, 'Invalid Apple token payload');
    }

    const fullNameFromBody = [fullName?.givenName, fullName?.familyName]
      .filter(Boolean)
      .join(' ');
    const appleName = normalizeName(name || fullNameFromBody, email);

    const user = await upsertSocialUser({
      provider: 'apple',
      providerId: payload.sub,
      email,
      name: appleName,
    });

    return sendAuthResponse(res, user);
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code || 'SOCIAL_AUTH_ERROR',
          message: error.message,
        },
      });
    }

    return handleTokenError(res, 'Invalid Apple token');
  }
};
