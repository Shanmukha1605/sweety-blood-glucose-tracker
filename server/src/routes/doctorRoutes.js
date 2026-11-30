
const express = require("express");

const authenticateToken = require("../middleware/authMiddleware");
const requireRole = require("../middleware/requireRole");

const {
  getAssignedPatients,
  assignPatient,
  removePatientAssignment,
  getPatientReadings,
  getPatientDailyReport,
  getPatientMonthToDateReport,
  getPatientPreviousMonthReport,
} = require("../controllers/doctorController");

const router = express.Router();

// Every doctor endpoint requires authentication and doctor role.
router.use(authenticateToken);
router.use(requireRole("doctor"));

// Patient assignment management.
router.get("/patients", getAssignedPatients);
router.post("/assignments", assignPatient);
router.delete("/assignments/:patientId", removePatientAssignment);

// Assigned patient readings (read-only).
router.get("/patients/:patientId/readings", getPatientReadings);

// Assigned patient reports (read-only).
router.get(
  "/patients/:patientId/reports/daily",
  getPatientDailyReport
);

router.get(
  "/patients/:patientId/reports/month-to-date",
  getPatientMonthToDateReport
);

router.get(
  "/patients/:patientId/reports/previous-month",
  getPatientPreviousMonthReport
);

module.exports = router;
