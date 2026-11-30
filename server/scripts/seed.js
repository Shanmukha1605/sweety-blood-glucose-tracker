
require("dotenv").config();

const bcrypt = require("bcryptjs");
const { pool } = require("../src/config/db");

const DEMO_EMAIL = "demo@sweety.com";
const DEMO_PASSWORD = "SweetyDemo@123";
const DEMO_NAME = "Sweety Demo User";

const HISTORY_DAYS = 45;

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

const subtractDays = (dateString, days) => {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
};

// Generates consistent but varied sample readings.
const generateReadings = (today) => {
  const readings = [];

  const slots = [
    {
      name: "morning",
      base: 96,
      variation: 19,
    },
    {
      name: "after_breakfast",
      base: 132,
      variation: 27,
    },
    {
      name: "after_lunch",
      base: 128,
      variation: 25,
    },
    {
      name: "after_dinner",
      base: 122,
      variation: 23,
    },
  ];

  // Generate 45 calendar days, oldest to newest.
  for (let dayOffset = HISTORY_DAYS - 1; dayOffset >= 0; dayOffset--) {
    const date = subtractDays(today, dayOffset);

    slots.forEach((slot, slotIndex) => {
      const variation =
        ((dayOffset * (slotIndex + 5) + slotIndex * 7) %
          slot.variation) -
        Math.floor(slot.variation / 2);

      const value = slot.base + variation;

      readings.push([date, slot.name, value]);
    });
  }

  return readings;
};

const seedDatabase = async () => {
  let client;

  try {
    // Prevent accidentally seeding the test or unrelated database.
    if (process.env.DB_NAME !== "sweety_db") {
      throw new Error(
        `Seed aborted: expected DB_NAME=sweety_db, received ${process.env.DB_NAME}`
      );
    }

    const databaseResult = await pool.query(
      "SELECT current_database() AS database"
    );

    if (databaseResult.rows[0].database !== "sweety_db") {
      throw new Error("Connected database is not sweety_db.");
    }

    client = await pool.connect();
    await client.query("BEGIN");

    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

    let userResult = await client.query(
      "SELECT id FROM users WHERE LOWER(email) = LOWER($1)",
      [DEMO_EMAIL]
    );

    let userId;

    if (userResult.rows.length > 0) {
      userId = userResult.rows[0].id;

      await client.query(
        `UPDATE users
         SET name = $1, password_hash = $2
         WHERE id = $3`,
        [DEMO_NAME, passwordHash, userId]
      );
    } else {
      userResult = await client.query(
        `INSERT INTO users (name, email, password_hash)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [DEMO_NAME, DEMO_EMAIL, passwordHash]
      );

      userId = userResult.rows[0].id;
    }

    // Replace only the demo user's readings.
    await client.query(
      "DELETE FROM glucose_readings WHERE user_id = $1",
      [userId]
    );

    const today = getTodayDate();
    const sampleReadings = generateReadings(today);

    for (const [date, slot, value] of sampleReadings) {
      await client.query(
        `INSERT INTO glucose_readings
         (user_id, reading_date, time_slot, value)
         VALUES ($1, $2, $3, $4)`,
        [userId, date, slot, value]
      );
    }

    await client.query("COMMIT");

    const oldestDate = subtractDays(today, HISTORY_DAYS - 1);

    console.log("=================================");
    console.log("Sweety database seeded successfully");
    console.log(`Demo user: ${DEMO_EMAIL}`);
    console.log(`Demo password: ${DEMO_PASSWORD}`);
    console.log(`Date range: ${oldestDate} to ${today}`);
    console.log(`Total days: ${HISTORY_DAYS}`);
    console.log(`Readings per day: 4`);
    console.log(`Total readings: ${sampleReadings.length}`);
    console.log("=================================");
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => {});
    }

    console.error("Database seeding failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (client) client.release();
    await pool.end();
  }
};

seedDatabase();
