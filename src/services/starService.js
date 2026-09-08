const { getRedisClient } = require("../config/redis");

// Effectively unlimited stars per day so users never run out
const STARS_PER_DAY = 999999999;
const RESET_HOURS = 24;

const isRedisUnavailableError = (error) => {
  const message = String(error?.message || "").toLowerCase();

  return (
    message.includes("redis client") ||
    message.includes("client is closed") ||
    message.includes("socket closed") ||
    message.includes("connection is closed") ||
    message.includes("the client is closed")
  );
};

/**
 * Get the Redis key for a user's star data
 * @param {string} userId - User ID
 * @returns {string} Redis key
 */
const getStarKey = (userId) => `stars:${userId}`;

/**
 * Get user's current star count and reset time
 * @param {string} userId - User ID
 * @returns {Promise<{stars: number, resetAt: Date}>}
 */
const getUserStars = async (userId) => {
  try {
    const redisClient = getRedisClient();
    const key = getStarKey(userId);

    const data = await redisClient.get(key);

    if (!data) {
      // First time user - initialize with 5 stars
      const resetAt = new Date(Date.now() + RESET_HOURS * 60 * 60 * 1000);
      const starData = {
        stars: STARS_PER_DAY,
        resetAt: resetAt.toISOString(),
      };

      // Calculate TTL in seconds (24 hours + 1 minute buffer)
      const ttl = RESET_HOURS * 60 * 60 + 60;
      await redisClient.setEx(key, ttl, JSON.stringify(starData));

      return {
        stars: starData.stars,
        resetAt: resetAt,
      };
    }

    const starData = JSON.parse(data);
    const resetAt = new Date(starData.resetAt);

    // Check if reset time has passed
    if (Date.now() >= resetAt.getTime()) {
      // Reset stars
      const newResetAt = new Date(Date.now() + RESET_HOURS * 60 * 60 * 1000);
      const newStarData = {
        stars: STARS_PER_DAY,
        resetAt: newResetAt.toISOString(),
      };

      const ttl = RESET_HOURS * 60 * 60 + 60;
      await redisClient.setEx(key, ttl, JSON.stringify(newStarData));

      return {
        stars: newStarData.stars,
        resetAt: newResetAt,
      };
    }

    return {
      stars: starData.stars,
      resetAt: resetAt,
    };
  } catch (error) {
    if (!isRedisUnavailableError(error)) {
      console.error("Error getting user stars:", error);
    }

    throw error;
  }
};

/**
 * Deduct one star from user's count
 * @param {string} userId - User ID
 * @returns {Promise<{success: boolean, stars: number, resetAt: Date}>}
 */
const deductStar = async (userId) => {
  try {
    const redisClient = getRedisClient();
    const key = getStarKey(userId);

    // Get current star data
    const currentData = await getUserStars(userId);

    if (currentData.stars <= 0) {
      return {
        success: false,
        stars: 0,
        resetAt: currentData.resetAt,
      };
    }

    // Deduct one star
    const newStars = currentData.stars - 1;
    const starData = {
      stars: newStars,
      resetAt: currentData.resetAt.toISOString(),
    };

    // Calculate remaining TTL
    const remainingMs = currentData.resetAt.getTime() - Date.now();
    const ttl = Math.ceil(remainingMs / 1000) + 60; // Add 1 minute buffer

    await redisClient.setEx(key, ttl, JSON.stringify(starData));

    return {
      success: true,
      stars: newStars,
      resetAt: currentData.resetAt,
    };
  } catch (error) {
    if (!isRedisUnavailableError(error)) {
      console.error("Error deducting star:", error);
    }

    throw error;
  }
};

/**
 * Manually reset user's stars (for testing/admin purposes)
 * @param {string} userId - User ID
 * @returns {Promise<{stars: number, resetAt: Date}>}
 */
const resetUserStars = async (userId) => {
  try {
    const redisClient = getRedisClient();
    const key = getStarKey(userId);

    const resetAt = new Date(Date.now() + RESET_HOURS * 60 * 60 * 1000);
    const starData = {
      stars: STARS_PER_DAY,
      resetAt: resetAt.toISOString(),
    };

    const ttl = RESET_HOURS * 60 * 60 + 60;
    await redisClient.setEx(key, ttl, JSON.stringify(starData));

    return {
      stars: starData.stars,
      resetAt: resetAt,
    };
  } catch (error) {
    if (!isRedisUnavailableError(error)) {
      console.error("Error resetting user stars:", error);
    }

    throw error;
  }
};

/**
 * Check if user has stars available (does not deduct)
 * @param {string} userId - User ID
 * @returns {Promise<boolean>}
 */
const hasStarsAvailable = async (userId) => {
  const starData = await getUserStars(userId);
  return starData.stars > 0;
};

module.exports = {
  getUserStars,
  deductStar,
  resetUserStars,
  hasStarsAvailable,
  STARS_PER_DAY,
};
