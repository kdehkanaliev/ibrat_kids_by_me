const redis = require("redis");

let redisClient = null;

const connectRedis = async () => {
  try {
    const redisConfig = process.env.REDIS_URL
      ? {
          url: process.env.REDIS_URL,
        }
      : {
          socket: {
            host: process.env.REDIS_HOST,
            port: parseInt(process.env.REDIS_PORT) || 6379,
          },
          ...(process.env.REDIS_PASSWORD && {
            password: process.env.REDIS_PASSWORD,
          }),
        };

    redisClient = redis.createClient(redisConfig);

    redisClient.on("error", (err) => {
      console.error("Redis Client Error:", err);
    });

    redisClient.on("connect", () => {
      console.log("Redis client connected");
    });

    redisClient.on("ready", () => {
      console.log("Redis client ready");
    });

    await redisClient.connect();

    return redisClient;
  } catch (error) {
    console.error("Failed to connect to Redis:", error);
    throw error;
  }
};

const getRedisClient = () => {
  if (!redisClient) {
    throw new Error("Redis client not initialized. Call connectRedis() first.");
  }

  if (!redisClient.isOpen || !redisClient.isReady) {
    throw new Error("Redis client is not ready.");
  }

  return redisClient;
};

const disconnectRedis = async () => {
  if (redisClient) {
    if (redisClient.isOpen) {
      await redisClient.quit();
    }

    redisClient = null;
    console.log("Redis client disconnected");
  }
};

module.exports = {
  connectRedis,
  getRedisClient,
  disconnectRedis,
};
