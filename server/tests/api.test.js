
require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

// Force tests to use the separate test database.
process.env.DB_NAME = "sweety_test_db";
process.env.NODE_ENV = "test";

const request = require("supertest");
const bcrypt = require("bcryptjs");
const app = require("../src/app");
const { pool } = require("../src/config/db");

jest.setTimeout(30000);

const todayDate = () => {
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

const addDays = (dateString, days) => {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const getPreviousMonthStart = () => {
  const currentMonthStart = `${todayDate().slice(0, 7)}-01`;
  const date = new Date(`${currentMonthStart}T00:00:00.000Z`);

  date.setUTCMonth(date.getUTCMonth() - 1);

  return date.toISOString().slice(0, 10);
};

const registerUser = async (
  name = "Test User",
  email = "test@sweety.com",
  password = "TestPassword123"
) => {
  return request(app)
    .post("/api/auth/register")
    .send({ name, email, password });
};

const createReading = async (
  token,
  reading_date = todayDate(),
  time_slot = "morning",
  value = 110
) => {
  return request(app)
    .post("/api/readings")
    .set("Authorization", `Bearer ${token}`)
    .send({ reading_date, time_slot, value });
};

describe("Sweety API integration tests", () => {
  let token;
  let user;

  beforeAll(async () => {
    // Safety check: never run tests against the development database.
    const databaseResult = await pool.query(
      "SELECT current_database() AS database, current_user AS username"
    );

    const databaseName = databaseResult.rows[0].database;

    if (databaseName !== "sweety_test_db") {
      throw new Error(
        `TEST ABORTED: Expected sweety_test_db but connected to ${databaseName}`
      );
    }

    console.log(
      `Automated tests connected to ${databaseName} as ${databaseResult.rows[0].username}`
    );
  });

  beforeEach(async () => {
    // This cleanup is safe because beforeAll verifies the database name.
    await pool.query(
      "TRUNCATE TABLE glucose_readings, users RESTART IDENTITY CASCADE"
    );

    const response = await registerUser();

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);

    token = response.body.token;
    user = response.body.user;
  });

  afterAll(async () => {
    await pool.end();
  });

  // --------------------------------------------------
  // AUTHENTICATION
  // --------------------------------------------------

  describe("Authentication", () => {
    test("registers a new user successfully", async () => {
      const response = await registerUser(
        "Another User",
        "another@sweety.com"
      );

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe("Registration successful.");
      expect(response.body.token).toBeDefined();
      expect(response.body.user).toEqual(
        expect.objectContaining({
          name: "Another User",
          email: "another@sweety.com",
        })
      );
    });

    test("stores the password as a bcrypt hash", async () => {
      const result = await pool.query(
        "SELECT password_hash FROM users WHERE id = $1",
        [user.id]
      );

      const passwordHash = result.rows[0].password_hash;

      expect(passwordHash).not.toBe("TestPassword123");
      expect(
        await bcrypt.compare("TestPassword123", passwordHash)
      ).toBe(true);
    });

    test("rejects registration with an existing email", async () => {
      const response = await registerUser(
        "Duplicate User",
        "TEST@SWEETY.COM"
      );

      expect(response.status).toBe(409);
      expect(response.body.message).toBe(
        "An account with this email already exists."
      );
    });

    test("logs in with valid credentials", async () => {
      const response = await request(app)
        .post("/api/auth/login")
        .send({
          email: "test@sweety.com",
          password: "TestPassword123",
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.token).toBeDefined();
      expect(response.body.user.email).toBe("test@sweety.com");
    });

    test("rejects an incorrect password", async () => {
      const response = await request(app)
        .post("/api/auth/login")
        .send({
          email: "test@sweety.com",
          password: "WrongPassword123",
        });

      expect(response.status).toBe(401);
      expect(response.body.message).toBe(
        "Invalid email or password."
      );
    });

    test("rejects login when required fields are missing", async () => {
      const response = await request(app)
        .post("/api/auth/login")
        .send({ email: "test@sweety.com" });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    test("returns the authenticated user's profile", async () => {
      const response = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.user.email).toBe("test@sweety.com");
    });

    test("rejects access to protected endpoints without a token", async () => {
      const response = await request(app).get("/api/readings");

      expect(response.status).toBe(401);
    });
  });

  // --------------------------------------------------
  // GLUCOSE READINGS
  // --------------------------------------------------

  describe("Glucose readings", () => {
    test("creates a glucose reading successfully", async () => {
      const response = await createReading(
        token,
        todayDate(),
        "morning",
        110
      );

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.reading).toEqual(
        expect.objectContaining({
          reading_date: todayDate(),
          time_slot: "morning",
          value: 110,
        })
      );
    });

    test("rejects a missing glucose value", async () => {
      const response = await request(app)
        .post("/api/readings")
        .set("Authorization", `Bearer ${token}`)
        .send({
          reading_date: todayDate(),
          time_slot: "morning",
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe(
        "Please enter a glucose value."
      );
    });

    test.each([39, 601, 110.5])(
      "rejects an invalid glucose value: %s",
      async (value) => {
        const response = await createReading(
          token,
          todayDate(),
          "morning",
          value
        );

        expect(response.status).toBe(400);
        expect(response.body.message).toBe(
          "Value must be between 40 and 600 mg/dl."
        );
      }
    );

    test("rejects a future reading date", async () => {
      const response = await createReading(
        token,
        addDays(todayDate(), 1),
        "morning",
        110
      );

      expect(response.status).toBe(400);
      expect(response.body.message).toBe(
        "Date cannot be in the future."
      );
    });

    test("rejects an impossible calendar date", async () => {
      const response = await createReading(
        token,
        "2026-02-30",
        "morning",
        110
      );

      expect(response.status).toBe(400);
      expect(response.body.message).toBe(
        "Please enter a valid date."
      );
    });

    test("rejects an invalid time slot", async () => {
      const response = await createReading(
        token,
        todayDate(),
        "midnight",
        110
      );

      expect(response.status).toBe(400);
      expect(response.body.message).toBe(
        "Please select a valid time slot."
      );
    });

    test("rejects a duplicate time slot on the same date", async () => {
      await createReading(token, todayDate(), "morning", 110);

      const response = await createReading(
        token,
        todayDate(),
        "morning",
        120
      );

      expect(response.status).toBe(409);
      expect(response.body.message).toBe(
        "You already have a Morning (fasting) reading for this date."
      );
    });

    test("allows four different readings on the same date", async () => {
      const slots = [
        "morning",
        "after_breakfast",
        "after_lunch",
        "after_dinner",
      ];

      for (const [index, slot] of slots.entries()) {
        const response = await createReading(
          token,
          todayDate(),
          slot,
          110 + index * 5
        );

        expect(response.status).toBe(201);
      }

      const listResponse = await request(app)
        .get("/api/readings")
        .set("Authorization", `Bearer ${token}`);

      expect(listResponse.status).toBe(200);
      expect(listResponse.body.count).toBe(4);
    });

    test("rejects a fifth reading on the same date", async () => {
      const slots = [
        "morning",
        "after_breakfast",
        "after_lunch",
        "after_dinner",
      ];

      for (const slot of slots) {
        await createReading(token, todayDate(), slot, 120);
      }

      const response = await createReading(
        token,
        todayDate(),
        "morning",
        130
      );

      expect(response.status).toBe(409);
      expect(response.body.message).toBe(
        "You can add only 4 readings per day."
      );
    });

    test("retrieves all readings belonging to the authenticated user", async () => {
      await createReading(token, todayDate(), "morning", 110);
      await createReading(token, todayDate(), "after_lunch", 140);

      const response = await request(app)
        .get("/api/readings")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.count).toBe(2);
      expect(response.body.readings).toHaveLength(2);
    });

    test("retrieves a reading by ID", async () => {
      const created = await createReading(
        token,
        todayDate(),
        "morning",
        110
      );

      const readingId = created.body.reading.id;

      const response = await request(app)
        .get(`/api/readings/${readingId}`)
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.reading.value).toBe(110);
    });

    test("rejects an invalid reading ID", async () => {
      const response = await request(app)
        .get("/api/readings/abc")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe("Invalid reading ID.");
    });

    test("updates an existing reading", async () => {
      const created = await createReading(
        token,
        todayDate(),
        "morning",
        110
      );

      const readingId = created.body.reading.id;

      const response = await request(app)
        .put(`/api/readings/${readingId}`)
        .set("Authorization", `Bearer ${token}`)
        .send({
          reading_date: todayDate(),
          time_slot: "morning",
          value: 125,
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.reading.value).toBe(125);
    });

    test("returns 404 when updating a nonexistent reading", async () => {
      const response = await request(app)
        .put("/api/readings/99999")
        .set("Authorization", `Bearer ${token}`)
        .send({
          reading_date: todayDate(),
          time_slot: "morning",
          value: 125,
        });

      expect(response.status).toBe(404);
      expect(response.body.message).toBe("Reading not found.");
    });

    test("deletes an existing reading", async () => {
      const created = await createReading(
        token,
        todayDate(),
        "morning",
        110
      );

      const readingId = created.body.reading.id;

      const response = await request(app)
        .delete(`/api/readings/${readingId}`)
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      const getResponse = await request(app)
        .get(`/api/readings/${readingId}`)
        .set("Authorization", `Bearer ${token}`);

      expect(getResponse.status).toBe(404);
    });

    test("prevents one user from accessing another user's reading", async () => {
      const created = await createReading(
        token,
        todayDate(),
        "morning",
        110
      );

      const otherUserResponse = await registerUser(
        "Second User",
        "second@sweety.com"
      );

      expect(otherUserResponse.status).toBe(201);

      const otherToken = otherUserResponse.body.token;
      const readingId = created.body.reading.id;

      const response = await request(app)
        .get(`/api/readings/${readingId}`)
        .set("Authorization", `Bearer ${otherToken}`);

      expect(response.status).toBe(404);
      expect(response.body.message).toBe("Reading not found.");
    });
  });

  // --------------------------------------------------
  // REPORTS
  // --------------------------------------------------

  describe("Reports", () => {
    test("generates a daily report with correct statistics", async () => {
      const readings = [
        ["morning", 110],
        ["after_breakfast", 145],
        ["after_lunch", 135],
        ["after_dinner", 125],
      ];

      for (const [slot, value] of readings) {
        await createReading(token, todayDate(), slot, value);
      }

      const response = await request(app)
        .get(`/api/reports/daily?date=${todayDate()}`)
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.report_type).toBe("daily");
      expect(response.body.summary).toEqual({
        count: 4,
        highest: 145,
        lowest: 110,
        average: 128.8,
      });
      expect(response.body.readings).toHaveLength(4);
      expect(response.body.empty).toBe(false);
    });


    test("generates the previous month based on the selected date", async () => {
      // October 15, 2026 should return September 1–30, 2026.
      await createReading(token, "2026-09-01", "morning", 120);
      await createReading(token, "2026-09-15", "after_lunch", 150);

      // This October reading must not be included.
      await createReading(token, "2026-10-05", "morning", 180);

      const response = await request(app)
        .get("/api/reports/previous-month?date=2026-10-15")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.report_type).toBe("previous_month");
      expect(response.body.selected_date).toBe("2026-10-15");
      expect(response.body.period).toEqual({
        start_date: "2026-09-01",
        end_date: "2026-09-30",
      });
      expect(response.body.summary).toEqual({
        count: 2,
        highest: 150,
        lowest: 120,
        average: 135,
      });
      expect(response.body.daily_breakdown).toHaveLength(2);
      expect(response.body.empty).toBe(false);
    });

    test("handles the December-to-January previous-month boundary", async () => {
      // January 2026 should return December 2025.
      await createReading(token, "2025-12-01", "morning", 110);
      await createReading(token, "2025-12-31", "after_dinner", 130);

      const response = await request(app)
        .get("/api/reports/previous-month?date=2026-01-10")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.period).toEqual({
        start_date: "2025-12-01",
        end_date: "2025-12-31",
      });
      expect(response.body.summary.count).toBe(2);
      expect(response.body.summary.average).toBe(120);
    });

    test("rejects an invalid date in previous-month reports", async () => {
      const response = await request(app)
        .get("/api/reports/previous-month?date=2026-02-30")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe(
        "Please provide a valid date in YYYY-MM-DD format."
      );
    });

    test("rejects a future date in previous-month reports", async () => {
      const response = await request(app)
        .get(
          `/api/reports/previous-month?date=${addDays(todayDate(), 1)}`
        )
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe(
        "Date cannot be in the future."
      );
    });

    test("generates a month-to-date report", async () => {
      await createReading(token, todayDate(), "morning", 110);
      await createReading(token, todayDate(), "after_lunch", 150);

      const response = await request(app)
        .get(`/api/reports/month-to-date?date=${todayDate()}`)
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.report_type).toBe("month_to_date");
      expect(response.body.period.start_date).toBe(
        `${todayDate().slice(0, 7)}-01`
      );
      expect(response.body.period.end_date).toBe(todayDate());
      expect(response.body.summary.count).toBe(2);
      expect(response.body.daily_breakdown).toHaveLength(1);
    });

    test("generates a previous-month report", async () => {
      const previousMonthStart = getPreviousMonthStart();

      await createReading(
        token,
        previousMonthStart,
        "morning",
        120
      );

      const response = await request(app)
        .get("/api/reports/previous-month")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.report_type).toBe("previous_month");
      expect(response.body.period.start_date).toBe(previousMonthStart);
      expect(response.body.summary.count).toBe(1);
      expect(response.body.summary.highest).toBe(120);
      expect(response.body.summary.lowest).toBe(120);
      expect(response.body.summary.average).toBe(120);
    });

    test("returns an empty daily report when no readings exist", async () => {
      const response = await request(app)
        .get(`/api/reports/daily?date=${todayDate()}`)
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.empty).toBe(true);
      expect(response.body.summary.count).toBe(0);
      expect(response.body.summary.highest).toBeNull();
      expect(response.body.summary.lowest).toBeNull();
      expect(response.body.summary.average).toBeNull();
      expect(response.body.readings).toHaveLength(0);
    });

    test("rejects a future date in daily reports", async () => {
      const response = await request(app)
        .get(`/api/reports/daily?date=${addDays(todayDate(), 1)}`)
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe(
        "Date cannot be in the future."
      );
    });

    test("rejects an invalid date in month-to-date reports", async () => {
      const response = await request(app)
        .get("/api/reports/month-to-date?date=2026-02-30")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe(
        "Please provide a valid date in YYYY-MM-DD format."
      );
    });
  });
});
