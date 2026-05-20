const { getUserStars, deductStar } = require('../services/starService');

/**
 * Check if star system is enabled via environment variable
 * Set STARS_ENABLED=false in .env to disable star deduction for all users
 */
const isStarSystemEnabled = () => {
  return process.env.STARS_ENABLED !== 'false';
};

const isRedisUnavailableError = (error) => {
  const message = String(error?.message || '').toLowerCase();

  return (
    message.includes('redis client') ||
    message.includes('client is closed') ||
    message.includes('socket closed') ||
    message.includes('connection is closed') ||
    message.includes('the client is closed')
  );
};

const skipStarsBecauseRedisIsUnavailable = (req, next) => {
  req.starInfo = {
    remaining: -1,
    resetAt: null,
    deducted: false,
    reason: 'redis_unavailable',
  };

  return next();
};

/**
 * Middleware to check and deduct stars for protected routes
 * Must be used after the 'protect' auth middleware
 */
exports.requireStar = async (req, res, next) => {
  try {
    // Check if user exists (should be set by auth middleware)
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        },
      });
    }

    // If star system is disabled globally, skip deduction
    if (!isStarSystemEnabled()) {
      req.starInfo = {
        remaining: -1,
        resetAt: null,
        deducted: false,
        reason: 'stars_disabled',
      };
      return next();
    }

    // Admin users are exempt from star system
    if (req.user.isAdmin) {
      // Get star info for response but don't deduct
      const starData = await getUserStars(req.user._id.toString());
      req.starInfo = {
        remaining: starData.stars,
        resetAt: starData.resetAt.toISOString(),
        deducted: false,
        reason: 'admin_exempt',
      };
      return next();
    }

    // Check if skipStarDeduction query parameter is set
    if (req.query.skipStarDeduction === 'true') {
      // Get star info for response but don't deduct
      const starData = await getUserStars(req.user._id.toString());
      req.starInfo = {
        remaining: starData.stars,
        resetAt: starData.resetAt.toISOString(),
        deducted: false,
        reason: 'skipped',
      };
      return next();
    }

    // Get current stars
    const starData = await getUserStars(req.user._id.toString());

    // Check if user has stars available
    if (starData.stars <= 0) {
      return res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'No stars remaining. Please wait for reset.',
          starsRemaining: 0,
          resetAt: starData.resetAt.toISOString(),
        },
      });
    }

    // Deduct one star
    const result = await deductStar(req.user._id.toString());

    if (!result.success) {
      // This shouldn't happen due to the check above, but handle it anyway
      return res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'No stars remaining. Please wait for reset.',
          starsRemaining: 0,
          resetAt: result.resetAt.toISOString(),
        },
      });
    }

    // Attach star info to request for inclusion in response
    req.starInfo = {
      remaining: result.stars,
      resetAt: result.resetAt.toISOString(),
      deducted: true,
    };

    next();
  } catch (error) {
    if (isRedisUnavailableError(error)) {
      console.warn('Star system skipped because Redis is unavailable');
      return skipStarsBecauseRedisIsUnavailable(req, next);
    }

    console.error('Star middleware error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error processing star deduction',
        details: error.message,
      },
    });
  }
};

/**
 * Helper middleware to attach star info to response
 * Use this at the end of your controller to include star data in response
 */
exports.attachStarInfo = (data) => {
  return (req, res) => {
    const response = {
      success: true,
      data: data,
    };

    // Add star info if available
    if (req.starInfo) {
      response.stars = {
        remaining: req.starInfo.remaining,
        resetAt: req.starInfo.resetAt,
      };
    }

    res.status(200).json(response);
  };
};

/**
 * Wrapper for controller functions to automatically include star info in response
 * @param {Function} controllerFn - The controller function to wrap
 * @returns {Function} Wrapped controller function
 */
exports.withStarInfo = (controllerFn) => {
  return async (req, res, next) => {
    // Store the original json method
    const originalJson = res.json.bind(res);

    // Override res.json to inject star info
    res.json = function (data) {
      // Only inject star info for successful responses
      if (data && data.success === true && req.starInfo) {
        data.stars = {
          remaining: req.starInfo.remaining,
          resetAt: req.starInfo.resetAt,
        };
      }
      return originalJson(data);
    };

    // Call the original controller
    return controllerFn(req, res, next);
  };
};
