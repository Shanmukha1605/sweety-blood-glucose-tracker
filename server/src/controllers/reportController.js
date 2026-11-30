
const { pool } = require("../config/db");

// Get today's date in India.
const getTodayDate = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
};

// Validate YYYY-MM-DD and ensure it is a real calendar date.
const validateDate = (date) => {
  if (
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {
    return false;
  }

  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
};

// Calculate the next calendar day using UTC.
const getNextDate = (dateString) => {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
};

// Return an aggregate summary for a date range.
// The end date is exclusive.
const getSummary = async (userId, startDate, endDate) => {
  const result = await pool.query(
    `SELECT
       COUNT(*)::INTEGER AS count,
       MAX(value)::INTEGER AS highest,
       MIN(value)::INTEGER AS lowest,
       ROUND(AVG(value)::NUMERIC, 1) AS average
     FROM glucose_readings
     WHERE user_id = $1
       AND reading_date >= $2::DATE
       AND reading_date < $3::DATE`,
    [userId, startDate, endDate]
  );

  const row = result.rows[0];
  const count = row.count;

  return {
    count,
    highest: count > 0 ? row.highest : null,
    lowest: count > 0 ? row.lowest : null,
    average: count > 0 ? Number(row.average) : null,
  };
};

// Return daily statistics for a date range.
const getDailyBreakdown = async (userId, startDate, endDate) => {
  const result = await pool.query(
    `SELECT
       reading_date,
       COUNT(*)::INTEGER AS count,
       MAX(value)::INTEGER AS highest,
       MIN(value)::INTEGER AS lowest,
       ROUND(AVG(value)::NUMERIC, 1) AS average
     FROM glucose_readings
     WHERE user_id = $1
       AND reading_date >= $2::DATE
       AND reading_date < $3::DATE
     GROUP BY reading_date
     ORDER BY reading_date ASC`,
    [userId, startDate, endDate]
  );

  return result.rows.map((row) => ({
    reading_date: row.reading_date,
    count: row.count,
    highest: row.highest,
    lowest: row.lowest,
    average: Number(row.average),
  }));
};

// GET /api/reports/daily?date=YYYY-MM-DD
const getDailyReport = async (req, res) => {
  try {
    const date = req.query.date || getTodayDate();

    if (!validateDate(date)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid date in YYYY-MM-DD format.",
      });
    }

    if (date > getTodayDate()) {
      return res.status(400).json({
        success: false,
        message: "Date cannot be in the future.",
      });
    }

    const endDate = getNextDate(date);

    const [summary, readingsResult] = await Promise.all([
      getSummary(req.user.userId, date, endDate),

      pool.query(
        `SELECT
           id,
           reading_date,
           time_slot,
           value,
           created_at,
           updated_at
         FROM glucose_readings
         WHERE user_id = $1
           AND reading_date = $2::DATE
         ORDER BY
           CASE time_slot
             WHEN 'morning' THEN 1
             WHEN 'after_breakfast' THEN 2
             WHEN 'after_lunch' THEN 3
             WHEN 'after_dinner' THEN 4
           END ASC`,
        [req.user.userId, date]
      ),
    ]);

    return res.status(200).json({
      success: true,
      report_type: "daily",
      date,
      summary,
      readings: readingsResult.rows,
      empty: summary.count === 0,
      message:
        summary.count === 0
          ? "No glucose readings found for this date."
          : "Daily report generated successfully.",
    });
  } catch (error) {
    console.error("Daily report error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to generate daily report.",
    });
  }
};

// GET /api/reports/month-to-date?date=YYYY-MM-DD
const getMonthToDateReport = async (req, res) => {
  try {
    const selectedDate = req.query.date || getTodayDate();

    if (!validateDate(selectedDate)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid date in YYYY-MM-DD format.",
      });
    }

    if (selectedDate > getTodayDate()) {
      return res.status(400).json({
        success: false,
        message: "Date cannot be in the future.",
      });
    }

    const startDate = `${selectedDate.slice(0, 7)}-01`;
    const endDate = getNextDate(selectedDate);

    const [summary, dailyBreakdown] = await Promise.all([
      getSummary(req.user.userId, startDate, endDate),
      getDailyBreakdown(req.user.userId, startDate, endDate),
    ]);

    return res.status(200).json({
      success: true,
      report_type: "month_to_date",
      period: {
        start_date: startDate,
        end_date: selectedDate,
      },
      summary,
      daily_breakdown: dailyBreakdown,
      empty: summary.count === 0,
      message:
        summary.count === 0
          ? "No glucose readings found for this period."
          : "Month-to-date report generated successfully.",
    });
  } catch (error) {
    console.error("Month-to-date report error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to generate month-to-date report.",
    });
  }
};

// GET /api/reports/previous-month?date=YYYY-MM-DD
// Returns the complete calendar month immediately before
// the selected date's month.
const getPreviousMonthReport = async (req, res) => {
  try {
    const selectedDate = req.query.date || getTodayDate();

    if (!validateDate(selectedDate)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid date in YYYY-MM-DD format.",
      });
    }

    if (selectedDate > getTodayDate()) {
      return res.status(400).json({
        success: false,
        message: "Date cannot be in the future.",
      });
    }

    // First day of the selected date's month.
    const selectedMonthStart = `${selectedDate.slice(0, 7)}-01`;

    // The previous month starts one calendar month before.
    const previousMonthStartDate = new Date(
      `${selectedMonthStart}T00:00:00.000Z`
    );

    previousMonthStartDate.setUTCMonth(
      previousMonthStartDate.getUTCMonth() - 1
    );

    const startDate = previousMonthStartDate
      .toISOString()
      .slice(0, 10);

    // Exclusive SQL boundary: first day of selected month.
    const endDate = selectedMonthStart;

    // Display end date: final day of previous month.
    const displayEndDate = new Date(
      `${selectedMonthStart}T00:00:00.000Z`
    );

    displayEndDate.setUTCDate(displayEndDate.getUTCDate() - 1);

    const displayEnd = displayEndDate
      .toISOString()
      .slice(0, 10);

    const [summary, dailyBreakdown] = await Promise.all([
      getSummary(req.user.userId, startDate, endDate),
      getDailyBreakdown(req.user.userId, startDate, endDate),
    ]);

    return res.status(200).json({
      success: true,
      report_type: "previous_month",
      selected_date: selectedDate,
      period: {
        start_date: startDate,
        end_date: displayEnd,
      },
      summary,
      daily_breakdown: dailyBreakdown,
      empty: summary.count === 0,
      message:
        summary.count === 0
          ? "No glucose readings found for the previous month."
          : "Previous-month report generated successfully.",
    });
  } catch (error) {
    console.error("Previous-month report error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to generate previous-month report.",
    });
  }
};

module.exports = {
  getDailyReport,
  getMonthToDateReport,
  getPreviousMonthReport,
};
