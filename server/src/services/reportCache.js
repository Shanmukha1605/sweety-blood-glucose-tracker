
const { getRedisClient } = require("../config/redis");

const REPORT_CACHE_TTL_SECONDS = 300;

const buildCacheKey = (req) => {
  const userId = req.user.userId;
  const requestPath = encodeURIComponent(req.originalUrl);

  return `sweety:reports:user:${userId}:${requestPath}`;
};

// Cache middleware for authenticated report endpoints.
const cacheReport = async (req, res, next) => {
  try {
    const redis = await getRedisClient();

    if (!redis) {
      return next();
    }

    const cacheKey = buildCacheKey(req);
    const cachedResponse = await redis.get(cacheKey);

    if (cachedResponse) {
      return res.status(200).json(JSON.parse(cachedResponse));
    }

    const originalJson = res.json.bind(res);

    res.json = (body) => {
      if (res.statusCode === 200) {
        redis
          .set(
            cacheKey,
            JSON.stringify(body),
            "EX",
            REPORT_CACHE_TTL_SECONDS
          )
          .catch((error) => {
            console.warn("Unable to cache report:", error.message);
          });
      }

      return originalJson(body);
    };

    return next();
  } catch (error) {
    console.warn(
      "Report cache unavailable. Using PostgreSQL:",
      error.message
    );

    return next();
  }
};

// Invalidate all cached reports belonging to one user.
const invalidateUserReportCache = async (userId) => {
  if (!userId) return;

  try {
    const redis = await getRedisClient();

    if (!redis) return;

    const pattern = `sweety:reports:user:${userId}:*`;
    let cursor = "0";

    do {
      const [nextCursor, keys] = await redis.scan(
        cursor,
        "MATCH",
        pattern,
        "COUNT",
        100
      );

      cursor = nextCursor;

      if (keys.length > 0) {
        await redis.del(...keys);
      }
    } while (cursor !== "0");
  } catch (error) {
    console.warn(
      "Unable to invalidate report cache:",
      error.message
    );
  }
};

// Automatically invalidate reports after a successful mutation.
const invalidateReportCacheAfterMutation = (req, res, next) => {
  const originalJson = res.json.bind(res);

  res.json = (body) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      // Do not delay the API response for cache invalidation.
      invalidateUserReportCache(req.user.userId).catch((error) => {
        console.warn("Cache invalidation failed:", error.message);
      });
    }

    return originalJson(body);
  };

  return next();
};

module.exports = {
  cacheReport,
  invalidateUserReportCache,
  invalidateReportCacheAfterMutation,
  REPORT_CACHE_TTL_SECONDS,
};
