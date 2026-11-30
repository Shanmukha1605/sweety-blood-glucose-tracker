
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const { pool } = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const readingRoutes = require("./routes/readingRoutes");
const reportRoutes = require("./routes/reportRoutes");
const doctorRoutes = require("./routes/doctorRoutes");

const app = express();

// Security middleware.
app.use(helmet());

// CORS configuration.
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
  })
);

// Request body parsing.
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true }));

// API rate limiting.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});

app.use("/api", apiLimiter);

// Health check.
app.get("/api/health", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         current_database() AS database,
         current_user AS username`
    );

    return res.status(200).json({
      success: true,
      message: "Sweety API is running",
      database: result.rows[0].database,
      databaseUser: result.rows[0].username,
    });
  } catch (error) {
    console.error("Health check failed:", error.message);

    return res.status(503).json({
      success: false,
      message: "Database connection unavailable",
    });
  }
});

// API routes.
app.use("/api/auth", authRoutes);
app.use("/api/readings", readingRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/doctor", doctorRoutes);

// 404 handler.
app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: "API endpoint not found",
  });
});

// Global error handler.
app.use((err, req, res, next) => {
  console.error(err);

  return res.status(err.status || 500).json({
    success: false,
    message:
      process.env.NODE_ENV === "production"
        ? "Internal server error"
        : err.message,
  });
});

module.exports = app;
