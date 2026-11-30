
const { Worker, Queue } = require("bullmq");
const Redis = require("ioredis");
const { pool } = require("../config/db");

const QUEUE_NAME = "sweety-daily-reminders";
const SCHEDULER_ID = "sweety-daily-reminder-8pm";
const TIME_ZONE = "Asia/Kolkata";

const getTodayInIndia = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value])
  );

  return `${values.year}-${values.month}-${values.day}`;
};

const processDailyReminders = async (
  reminderDate = getTodayInIndia()
) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reminderDate)) {
    throw new Error("Invalid reminder date.");
  }

  const result = await pool.query(
    `
      INSERT INTO reminder_logs (
        user_id,
        reminder_date,
        reading_count
      )
      SELECT
        users.id,
        $1::date,
        COALESCE(reading_counts.total, 0)::smallint
      FROM users
      LEFT JOIN (
        SELECT
          user_id,
          COUNT(*) AS total
        FROM glucose_readings
        WHERE reading_date = $1::date
        GROUP BY user_id
      ) AS reading_counts
        ON reading_counts.user_id = users.id
      WHERE COALESCE(reading_counts.total, 0) < 4
      ON CONFLICT (user_id, reminder_date) DO NOTHING
      RETURNING id, user_id, reminder_date, reading_count
    `,
    [reminderDate]
  );

  console.log(
    `Daily reminder job completed for ${reminderDate}. ` +
    `${result.rowCount} reminder record(s) created.`
  );

  return result.rows;
};

const startDailyReminderWorker = async () => {
  if (process.env.REDIS_ENABLED !== "true") {
    throw new Error("REDIS_ENABLED must be true to start the reminder worker.");
  }

  const connection = new Redis(
    process.env.REDIS_URL || "redis://127.0.0.1:6379",
    {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    }
  );

  connection.on("error", (error) => {
    console.error("Reminder worker Redis error:", error.message);
  });

  await connection.ping();
  console.log("Reminder worker connected to Redis.");

  const queue = new Queue(QUEUE_NAME, { connection });

  const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
      if (job.name !== "daily-reading-reminder") {
        throw new Error(`Unsupported reminder job: ${job.name}`);
      }

      return processDailyReminders();
    },
    {
      connection,
      concurrency: 1,
    }
  );

  worker.on("completed", (job, result) => {
    console.log(
      `Reminder job ${job.id} completed. ` +
      `${result.length} reminder record(s) created.`
    );
  });

  worker.on("failed", (job, error) => {
    console.error(
      `Reminder job ${job?.id || "unknown"} failed:`,
      error.message
    );
  });

  worker.on("error", (error) => {
    console.error("Reminder worker error:", error.message);
  });

  await queue.upsertJobScheduler(
    SCHEDULER_ID,
    {
      pattern: "0 20 * * *",
      tz: TIME_ZONE,
    },
    {
      name: "daily-reading-reminder",
      data: {},
      opts: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 5000,
        },
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    }
  );

  console.log(
    "Daily reminder scheduler registered: every day at 8:00 PM Asia/Kolkata."
  );

  return {
    queue,
    worker,
    connection,
  };
};

module.exports = {
  QUEUE_NAME,
  SCHEDULER_ID,
  getTodayInIndia,
  processDailyReminders,
  startDailyReminderWorker,
};
