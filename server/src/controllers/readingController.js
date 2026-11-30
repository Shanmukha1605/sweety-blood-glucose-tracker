
const { pool } = require("../config/db");

const VALID_SLOTS = {
  morning: "Morning (fasting)",
  after_breakfast: "After breakfast",
  after_lunch: "After lunch",
  after_dinner: "After dinner",
};

// Get today's date in the application's Indian timezone.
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

// Strictly validate YYYY-MM-DD and reject impossible calendar dates.
const validateDate = (date) => {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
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

const validateReading = (body = {}) => {
  const { reading_date, time_slot, value } = body;

  if (value === undefined || value === null || value === "") {
    return "Please enter a glucose value.";
  }

  const numericValue = Number(value);

  if (
    !Number.isInteger(numericValue) ||
    numericValue < 40 ||
    numericValue > 600
  ) {
    return "Value must be between 40 and 600 mg/dl.";
  }

  if (!reading_date || !validateDate(reading_date)) {
    return "Please enter a valid date.";
  }

  if (reading_date > getTodayDate()) {
    return "Date cannot be in the future.";
  }

  if (!Object.prototype.hasOwnProperty.call(VALID_SLOTS, time_slot)) {
    return "Please select a valid time slot.";
  }

  return null;
};

// Return the correct duplicate-slot message.
const getDuplicateMessage = (timeSlot) => {
  const slotLabel = VALID_SLOTS[timeSlot] || "selected time slot";
  const article = /^[aeiou]/i.test(slotLabel) ? "an" : "a";

  return `You already have ${article} ${slotLabel} reading for this date.`;
};

const handleDatabaseError = (error, res, timeSlot) => {
  if (error.code === "23505") {
    return res.status(409).json({
      success: false,
      message: getDuplicateMessage(timeSlot),
    });
  }

  console.error("Reading database error:", error.message);

  return res.status(500).json({
    success: false,
    message: "Something went wrong while processing your reading.",
  });
};

// POST /api/readings
const createReading = async (req, res) => {
  const { reading_date, time_slot, value } = req.body || {};

  const validationError = validateReading(req.body);

  if (validationError) {
    return res.status(400).json({
      success: false,
      message: validationError,
    });
  }

  let client;

  try {
    client = await pool.connect();

    await client.query("BEGIN");

    // Serialize reading additions for the same user.
    await client.query(
      "SELECT id FROM users WHERE id = $1 FOR UPDATE",
      [req.user.userId]
    );

    // Check the daily limit FIRST.
    const countResult = await client.query(
      `SELECT COUNT(*)::INTEGER AS total
       FROM glucose_readings
       WHERE user_id = $1
       AND reading_date = $2`,
      [req.user.userId, reading_date]
    );

    if (countResult.rows[0].total >= 4) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message: "You can add only 4 readings per day.",
      });
    }

    // Only check duplicate slot if the daily limit has not been reached.
    const duplicate = await client.query(
      `SELECT id
       FROM glucose_readings
       WHERE user_id = $1
       AND reading_date = $2
       AND time_slot = $3`,
      [req.user.userId, reading_date, time_slot]
    );

    if (duplicate.rows.length > 0) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message: getDuplicateMessage(time_slot),
      });
    }

    const result = await client.query(
      `INSERT INTO glucose_readings
       (user_id, reading_date, time_slot, value)
       VALUES ($1, $2, $3, $4)
       RETURNING id, reading_date, time_slot, value,
                 created_at, updated_at`,
      [req.user.userId, reading_date, time_slot, Number(value)]
    );

    await client.query("COMMIT");

    return res.status(201).json({
      success: true,
      message: "Glucose reading added successfully.",
      reading: result.rows[0],
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => {});
    }

    return handleDatabaseError(error, res, time_slot);
  } finally {
    if (client) {
      client.release();
    }
  }
};

// GET /api/readings?page=1&limit=10
// Optional date filter: GET /api/readings?date=YYYY-MM-DD
const getReadings = async (req, res) => {
  try {
    const rawPage = req.query.page ?? "1";
    const rawLimit = req.query.limit ?? "10";
    const date = req.query.date;

    // Validate pagination parameters as positive integers.
    if (
      !/^[1-9]\d*$/.test(String(rawPage)) ||
      !/^[1-9]\d*$/.test(String(rawLimit))
    ) {
      return res.status(400).json({
        success: false,
        message: "Page and limit must be positive integers.",
      });
    }

    const page = Number(rawPage);
    const requestedLimit = Number(rawLimit);

    if (
      !Number.isSafeInteger(page) ||
      !Number.isSafeInteger(requestedLimit)
    ) {
      return res.status(400).json({
        success: false,
        message: "Page and limit must be valid positive integers.",
      });
    }

    const limit = Math.min(requestedLimit, 50);
    const offset = (page - 1) * limit;

    if (!Number.isSafeInteger(offset)) {
      return res.status(400).json({
        success: false,
        message: "Requested page is too large.",
      });
    }

    // Validate optional date filter.
    if (date !== undefined) {
      if (!validateDate(date)) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid date.",
        });
      }

      if (date > getTodayDate()) {
        return res.status(400).json({
          success: false,
          message: "Date cannot be in the future.",
        });
      }
    }

    const queryParams = [req.user.userId];
    let dateCondition = "";

    if (date !== undefined) {
      queryParams.push(date);
      dateCondition = "AND reading_date = $2";
    }

    const countResult = await pool.query(
      `SELECT COUNT(*)::INTEGER AS total
       FROM glucose_readings
       WHERE user_id = $1
       ${dateCondition}`,
      queryParams
    );

    const total = countResult.rows[0].total;
    const totalPages = Math.ceil(total / limit);

    const readingsParams = [...queryParams, limit, offset];

    const result = await pool.query(
      `SELECT id, reading_date, time_slot, value,
              created_at, updated_at
       FROM glucose_readings
       WHERE user_id = $1
       ${dateCondition}
       ORDER BY reading_date DESC,
       CASE time_slot
         WHEN 'morning' THEN 1
         WHEN 'after_breakfast' THEN 2
         WHEN 'after_lunch' THEN 3
         WHEN 'after_dinner' THEN 4
       END ASC,
       id DESC
       LIMIT $${readingsParams.length - 1}
       OFFSET $${readingsParams.length}`,
      readingsParams
    );

    return res.status(200).json({
      success: true,
      count: result.rows.length,
      readings: result.rows,
      pagination: {
        total,
        totalPages,
        currentPage: page,
        limit,
      },
    });
  } catch (error) {
    console.error("Get readings error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve readings.",
    });
  }
};

// GET /api/readings/:id
const getReadingById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id) || BigInt(id) <= 0n) {
      return res.status(400).json({
        success: false,
        message: "Invalid reading ID.",
      });
    }

    const result = await pool.query(
      `SELECT id, reading_date, time_slot, value,
              created_at, updated_at
       FROM glucose_readings
       WHERE id = $1 AND user_id = $2`,
      [id, req.user.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Reading not found.",
      });
    }

    return res.status(200).json({
      success: true,
      reading: result.rows[0],
    });
  } catch (error) {
    console.error("Get reading error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve reading.",
    });
  }
};

// PUT /api/readings/:id
const updateReading = async (req, res) => {
  const { reading_date, time_slot, value } = req.body || {};
  const { id } = req.params;

  if (!/^\d+$/.test(id) || BigInt(id) <= 0n) {
    return res.status(400).json({
      success: false,
      message: "Invalid reading ID.",
    });
  }

  const validationError = validateReading(req.body);

  if (validationError) {
    return res.status(400).json({
      success: false,
      message: validationError,
    });
  }

  let client;

  try {
    client = await pool.connect();

    await client.query("BEGIN");

    // Serialize updates and additions for the same user.
    await client.query(
      "SELECT id FROM users WHERE id = $1 FOR UPDATE",
      [req.user.userId]
    );

    // Find reading belonging to the authenticated user.
    const existing = await client.query(
      `SELECT id
       FROM glucose_readings
       WHERE id = $1 AND user_id = $2`,
      [id, req.user.userId]
    );

    if (existing.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Reading not found.",
      });
    }

    // Check the target date's daily limit, excluding this reading.
    const countResult = await client.query(
      `SELECT COUNT(*)::INTEGER AS total
       FROM glucose_readings
       WHERE user_id = $1
       AND reading_date = $2
       AND id <> $3`,
      [req.user.userId, reading_date, id]
    );

    if (countResult.rows[0].total >= 4) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message: "You can add only 4 readings per day.",
      });
    }

    // Prevent assigning a slot already occupied by another reading.
    const duplicate = await client.query(
      `SELECT id
       FROM glucose_readings
       WHERE user_id = $1
       AND reading_date = $2
       AND time_slot = $3
       AND id <> $4`,
      [req.user.userId, reading_date, time_slot, id]
    );

    if (duplicate.rows.length > 0) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message: getDuplicateMessage(time_slot),
      });
    }

    const result = await client.query(
      `UPDATE glucose_readings
       SET reading_date = $1,
           time_slot = $2,
           value = $3,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4 AND user_id = $5
       RETURNING id, reading_date, time_slot, value,
                 created_at, updated_at`,
      [reading_date, time_slot, Number(value), id, req.user.userId]
    );

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: "Glucose reading updated successfully.",
      reading: result.rows[0],
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => {});
    }

    return handleDatabaseError(error, res, time_slot);
  } finally {
    if (client) {
      client.release();
    }
  }
};

// DELETE /api/readings/:id
const deleteReading = async (req, res) => {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id) || BigInt(id) <= 0n) {
      return res.status(400).json({
        success: false,
        message: "Invalid reading ID.",
      });
    }

    const result = await pool.query(
      `DELETE FROM glucose_readings
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [id, req.user.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Reading not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Glucose reading deleted successfully.",
    });
  } catch (error) {
    console.error("Delete reading error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to delete reading.",
    });
  }
};

module.exports = {
  createReading,
  getReadings,
  getReadingById,
  updateReading,
  deleteReading,
};
