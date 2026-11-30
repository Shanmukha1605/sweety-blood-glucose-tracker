
const express = require("express");

const {
  getDailyReport,
  getMonthToDateReport,
  getPreviousMonthReport,
} = require("../controllers/reportController");

const authMiddleware = require("../middleware/authMiddleware");
const { cacheReport } = require("../services/reportCache");

const router = express.Router();

router.use(authMiddleware);

// Cache each authenticated user's report responses.
router.get("/daily", cacheReport, getDailyReport);
router.get("/month-to-date", cacheReport, getMonthToDateReport);
router.get("/previous-month", cacheReport, getPreviousMonthReport);

module.exports = router;
