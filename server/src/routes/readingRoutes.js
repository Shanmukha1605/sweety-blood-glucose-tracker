
const express = require("express");

const authenticateToken = require("../middleware/authMiddleware");
const requireRole = require("../middleware/requireRole");

const {
  createReading,
  getReadings,
  getReadingById,
  updateReading,
  deleteReading,
} = require("../controllers/readingController");

const {
  invalidateReportCacheAfterMutation,
} = require("../services/reportCache");

const router = express.Router();

// Every reading endpoint requires authentication.
router.use(authenticateToken);

// Only patients can access their personal reading endpoints.
// Doctors must use the separate assigned-patient read-only API.
router.use(requireRole("patient"));

// Reading changes invalidate the authenticated user's report cache.
router.post(
  "/",
  invalidateReportCacheAfterMutation,
  createReading
);

router.get("/", getReadings);
router.get("/:id", getReadingById);

router.put(
  "/:id",
  invalidateReportCacheAfterMutation,
  updateReading
);

router.delete(
  "/:id",
  invalidateReportCacheAfterMutation,
  deleteReading
);

module.exports = router;
