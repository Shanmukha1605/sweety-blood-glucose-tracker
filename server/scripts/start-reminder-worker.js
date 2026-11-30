
require("dotenv").config();

const {
  startDailyReminderWorker,
} = require("../src/workers/dailyReminderWorker");

const {
  pool,
} = require("../src/config/db");

const start = async () => {
  let reminderServices;

  try {
    reminderServices = await startDailyReminderWorker();

    console.log("Sweety daily reminder worker is running.");
  } catch (error) {
    console.error("Unable to start reminder worker:", error.message);

    if (reminderServices) {
      await reminderServices.worker.close().catch(() => {});
      await reminderServices.queue.close().catch(() => {});
      await reminderServices.connection.quit().catch(() => {});
    }

    await pool.end();
    process.exit(1);
  }

  let shuttingDown = false;

  const shutdown = async (signal) => {
    if (shuttingDown) return;

    shuttingDown = true;
    console.log(`${signal} received. Stopping reminder worker...`);

    try {
      await reminderServices.worker.close();
      await reminderServices.queue.close();
      await reminderServices.connection.quit();
      await pool.end();

      console.log("Reminder worker stopped cleanly.");
      process.exit(0);
    } catch (error) {
      console.error("Reminder worker shutdown error:", error.message);
      process.exit(1);
    }
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
};

start();
