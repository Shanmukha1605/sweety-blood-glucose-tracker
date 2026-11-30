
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

const getNextDate = (dateString) => {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
};

const parsePatientId = (value) => {
  if (
    typeof value !== "string" ||
    !/^[1-9]\d*$/.test(value)
  ) {
    return null;
  }

  const patientId = Number(value);

  return Number.isSafeInteger(patientId) ? patientId : null;
};

// Verify that the patient is assigned to this doctor.
const verifyPatientAssignment = async (doctorId, patientId) => {
  const result = await pool.query(
    `SELECT 1
     FROM doctor_patient_assignments
     WHERE doctor_id = $1
       AND patient_id = $2`,
    [doctorId, patientId]
  );

  return result.rowCount > 0;
};

// GET /api/doctor/patients
const getAssignedPatients = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         u.id,
         u.name,
         u.email,
         dpa.assigned_at
       FROM doctor_patient_assignments dpa
       INNER JOIN users u ON u.id = dpa.patient_id
       WHERE dpa.doctor_id = $1
         AND u.role = 'patient'
       ORDER BY dpa.assigned_at DESC, u.name ASC`,
      [req.user.userId]
    );

    return res.status(200).json({
      success: true,
      count: result.rowCount,
      patients: result.rows,
    });
  } catch (error) {
    console.error("Get assigned patients error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve assigned patients.",
    });
  }
};

// POST /api/doctor/assignments
// Body: { "patientEmail": "patient@example.com" }
const assignPatient = async (req, res) => {
  try {
    const body = req.body || {};
    const { patientEmail } = body;

    if (
      typeof patientEmail !== "string" ||
      !patientEmail.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Patient email is required.",
      });
    }

    const cleanEmail = patientEmail.trim().toLowerCase();

    if (
      cleanEmail.length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid patient email address.",
      });
    }

    const patientResult = await pool.query(
      `SELECT id, name, email, role
       FROM users
       WHERE LOWER(email) = $1`,
      [cleanEmail]
    );

    if (patientResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "No patient account found with this email.",
      });
    }

    const patient = patientResult.rows[0];

    if (patient.role !== "patient") {
      return res.status(400).json({
        success: false,
        message: "Only patient accounts can be assigned.",
      });
    }

    const assignmentResult = await pool.query(
      `INSERT INTO doctor_patient_assignments
         (doctor_id, patient_id)
       VALUES ($1, $2)
       ON CONFLICT (doctor_id, patient_id) DO NOTHING
       RETURNING id, doctor_id, patient_id, assigned_at`,
      [req.user.userId, patient.id]
    );

    if (assignmentResult.rowCount === 0) {
      return res.status(409).json({
        success: false,
        message: "This patient is already assigned to you.",
      });
    }

    return res.status(201).json({
      success: true,
      message: "Patient assigned successfully.",
      assignment: assignmentResult.rows[0],
      patient: {
        id: patient.id,
        name: patient.name,
        email: patient.email,
      },
    });
  } catch (error) {
    console.error("Assign patient error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to assign patient.",
    });
  }
};

// DELETE /api/doctor/assignments/:patientId
const removePatientAssignment = async (req, res) => {
  try {
    const patientId = parsePatientId(req.params.patientId);

    if (!patientId) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid patient ID.",
      });
    }

    const result = await pool.query(
      `DELETE FROM doctor_patient_assignments
       WHERE doctor_id = $1
         AND patient_id = $2
       RETURNING id`,
      [req.user.userId, patientId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Patient assignment not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Patient assignment removed successfully.",
    });
  } catch (error) {
    console.error("Remove patient assignment error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to remove patient assignment.",
    });
  }
};

// GET /api/doctor/patients/:patientId/readings?page=1&limit=10&date=YYYY-MM-DD
const getPatientReadings = async (req, res) => {
  try {
    const patientId = parsePatientId(req.params.patientId);

    if (!patientId) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid patient ID.",
      });
    }

    const isAssigned = await verifyPatientAssignment(
      req.user.userId,
      patientId
    );

    if (!isAssigned) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view this patient's readings.",
      });
    }

    const pageValue = req.query.page ?? "1";
    const limitValue = req.query.limit ?? "10";

    if (
      typeof pageValue !== "string" ||
      !/^[1-9]\d*$/.test(pageValue) ||
      typeof limitValue !== "string" ||
      !/^[1-9]\d*$/.test(limitValue)
    ) {
      return res.status(400).json({
        success: false,
        message: "Page and limit must be positive integers.",
      });
    }

    const page = Number(pageValue);
    const limit = Number(limitValue);

    if (
      !Number.isSafeInteger(page) ||
      !Number.isSafeInteger(limit) ||
      limit > 50
    ) {
      return res.status(400).json({
        success: false,
        message: "Page must be valid and limit cannot exceed 50.",
      });
    }

    const offset = (page - 1) * limit;

    if (!Number.isSafeInteger(offset)) {
      return res.status(400).json({
        success: false,
        message: "Requested page is too large.",
      });
    }

    const conditions = ["user_id = $1"];
    const values = [patientId];

    if (req.query.date !== undefined) {
      if (
        !validateDate(req.query.date) ||
        req.query.date > getTodayDate()
      ) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid date that is not in the future.",
        });
      }

      values.push(req.query.date);
      conditions.push(`reading_date = $${values.length}::DATE`);
    }

    const whereClause = conditions.join(" AND ");

    const countResult = await pool.query(
      `SELECT COUNT(*)::INTEGER AS total
       FROM glucose_readings
       WHERE ${whereClause}`,
      values
    );

    const total = countResult.rows[0].total;

    const readingsResult = await pool.query(
      `SELECT
         id,
         reading_date,
         time_slot,
         value,
         created_at,
         updated_at
       FROM glucose_readings
       WHERE ${whereClause}
       ORDER BY reading_date DESC,
         CASE time_slot
           WHEN 'morning' THEN 1
           WHEN 'after_breakfast' THEN 2
           WHEN 'after_lunch' THEN 3
           WHEN 'after_dinner' THEN 4
         END ASC,
         id DESC
       LIMIT $${values.length + 1}
       OFFSET $${values.length + 2}`,
      [...values, limit, offset]
    );

    return res.status(200).json({
      success: true,
      count: readingsResult.rowCount,
      readings: readingsResult.rows,
      pagination: {
        total,
        totalPages: Math.ceil(total / limit),
        currentPage: page,
        limit,
      },
    });
  } catch (error) {
    console.error("Get patient readings error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve patient readings.",
    });
  }
};

// Return an aggregate summary for a date range.
// The end date is exclusive.
const getSummary = async (patientId, startDate, endDate) => {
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
    [patientId, startDate, endDate]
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
const getDailyBreakdown = async (patientId, startDate, endDate) => {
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
    [patientId, startDate, endDate]
  );

  return result.rows.map((row) => ({
    reading_date: row.reading_date,
    count: row.count,
    highest: row.highest,
    lowest: row.lowest,
    average: Number(row.average),
  }));
};

// GET /api/doctor/patients/:patientId/reports/daily?date=YYYY-MM-DD
const getPatientDailyReport = async (req, res) => {
  try {
    const patientId = parsePatientId(req.params.patientId);

    if (!patientId) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid patient ID.",
      });
    }

    const isAssigned = await verifyPatientAssignment(
      req.user.userId,
      patientId
    );

    if (!isAssigned) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view this patient's reports.",
      });
    }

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
      getSummary(patientId, date, endDate),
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
        [patientId, date]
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
    console.error("Doctor daily report error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to generate patient daily report.",
    });
  }
};

// GET /api/doctor/patients/:patientId/reports/month-to-date?date=YYYY-MM-DD
const getPatientMonthToDateReport = async (req, res) => {
  try {
    const patientId = parsePatientId(req.params.patientId);

    if (!patientId) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid patient ID.",
      });
    }

    const isAssigned = await verifyPatientAssignment(
      req.user.userId,
      patientId
    );

    if (!isAssigned) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view this patient's reports.",
      });
    }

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
      getSummary(patientId, startDate, endDate),
      getDailyBreakdown(patientId, startDate, endDate),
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
    console.error("Doctor month-to-date report error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to generate patient month-to-date report.",
    });
  }
};

// GET /api/doctor/patients/:patientId/reports/previous-month?date=YYYY-MM-DD
const getPatientPreviousMonthReport = async (req, res) => {
  try {
    const patientId = parsePatientId(req.params.patientId);

    if (!patientId) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid patient ID.",
      });
    }

    const isAssigned = await verifyPatientAssignment(
      req.user.userId,
      patientId
    );

    if (!isAssigned) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view this patient's reports.",
      });
    }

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

    const selectedMonthStart = `${selectedDate.slice(0, 7)}-01`;

    const previousMonthStartDate = new Date(
      `${selectedMonthStart}T00:00:00.000Z`
    );

    previousMonthStartDate.setUTCMonth(
      previousMonthStartDate.getUTCMonth() - 1
    );

    const startDate = previousMonthStartDate
      .toISOString()
      .slice(0, 10);

    const endDate = selectedMonthStart;

    const displayEndDate = new Date(
      `${selectedMonthStart}T00:00:00.000Z`
    );

    displayEndDate.setUTCDate(displayEndDate.getUTCDate() - 1);

    const displayEnd = displayEndDate
      .toISOString()
      .slice(0, 10);

    const [summary, dailyBreakdown] = await Promise.all([
      getSummary(patientId, startDate, endDate),
      getDailyBreakdown(patientId, startDate, endDate),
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
    console.error("Doctor previous-month report error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to generate patient previous-month report.",
    });
  }
};

module.exports = {
  getAssignedPatients,
  assignPatient,
  removePatientAssignment,
  getPatientReadings,
  getPatientDailyReport,
  getPatientMonthToDateReport,
  getPatientPreviousMonthReport,
};
