const Redis = require("ioredis");

let redisClient = null;
let connectionPromise = null;

const isRedisEnabled = () =>
  process.env.REDIS_ENABLED === "true";

const getRedisClient = async () => {
  if (!isRedisEnabled()) {
    return null;
  }

  if (redisClient && redisClient.status === "ready") {
    return redisClient;
  }

  // Discard a connection that has permanently stopped.
  if (
    redisClient &&
    ["end", "close"].includes(redisClient.status)
  ) {
    redisClient = null;
  }

  if (!redisClient) {
    redisClient = new Redis(
      process.env.REDIS_URL || "redis://127.0.0.1:6379",
      {
        lazyConnect: true,
        enableOfflineQueue: false,
        maxRetriesPerRequest: 1,
        connectTimeout: 3000,
        retryStrategy: () => null,
      }
    );

    redisClient.on("error", (error) => {
      console.error("Redis connection error:", error.message);
    });

    redisClient.on("connect", () => {
      console.log("Redis connected successfully.");
    });

    redisClient.on("close", () => {
      console.warn("Redis connection closed.");
    });
  }

  const client = redisClient;

  if (!connectionPromise) {
    connectionPromise = (async () => {
      try {
        if (client.status === "wait") {
          await client.connect();
        }

        return client.status === "ready" ? client : null;
      } catch (error) {
        console.warn(
          "Redis unavailable. Continuing without cache:",
          error.message
        );

        if (redisClient === client) {
          redisClient = null;
        }

        try {
          client.disconnect();
        } catch {
          // Ignore cleanup errors from an already closed connection.
        }

        return null;
      } finally {
        connectionPromise = null;
      }
    })();
  }

  return connectionPromise;
};

const closeRedisConnection = async () => {
  const client = redisClient;

  if (!client) {
    return;
  }

  redisClient = null;
  connectionPromise = null;

  try {
    if (client.status === "ready") {
      await client.quit();
    } else {
      client.disconnect();
    }
  } catch (error) {
    console.error("Redis shutdown error:", error.message);

    try {
      client.disconnect();
    } catch {
      // Connection is already closed.
    }
  }
};

module.exports = {
  getRedisClient,
  closeRedisConnection,
  isRedisEnabled,
};
