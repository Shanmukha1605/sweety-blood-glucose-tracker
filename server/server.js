
require("dotenv").config();

const requiredEnvironmentVariables = [
  "DB_HOST",
  "DB_NAME",
  "DB_USER",
  "DB_PASSWORD",
  "JWT_SECRET",
];

const missingVariables = requiredEnvironmentVariables.filter(
  (variable) => !process.env[variable]
);

if (missingVariables.length > 0) {
  console.error(
    `Missing required environment variables: ${missingVariables.join(", ")}`
  );
  process.exit(1);
}

const PORT = Number(process.env.PORT || 5000);

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error("Invalid PORT configuration.");
  process.exit(1);
}

const app = require("./src/app");
const {
  pool,
  testDatabaseConnection,
} = require("./src/config/db");

const startServer = async () => {
  try {
    const database = await testDatabaseConnection();

    console.log("=================================");
    console.log("PostgreSQL connected successfully");
    console.log(`Database: ${database.database}`);
    console.log(`User: ${database.username}`);
    console.log("=================================");

    const server = app.listen(PORT, () => {
      console.log(`Sweety API running on http://localhost:${PORT}`);
    });

    let isShuttingDown = false;

    const shutdown = async (signal) => {
      if (isShuttingDown) return;

      isShuttingDown = true;
      console.log(`${signal} received. Shutting down...`);

      server.close(async (error) => {
        if (error) {
          console.error("HTTP server shutdown error:", error.message);
        }

        try {
          await pool.end();
          console.log("Database connections closed.");
          process.exit(error ? 1 : 0);
        } catch (shutdownError) {
          console.error(
            "Database shutdown error:",
            shutdownError.message
          );
          process.exit(1);
        }
      });
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  } catch (error) {
    console.error("Failed to start Sweety server:", error.message);
    await pool.end();
    process.exit(1);
  }
};

startServer();
