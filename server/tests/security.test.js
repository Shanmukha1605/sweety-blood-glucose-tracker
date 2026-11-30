
require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

process.env.DB_NAME = "sweety_test_db";
process.env.NODE_ENV = "test";

const request = require("supertest");
const jwt = require("jsonwebtoken");
const app = require("../src/app");
const { pool } = require("../src/config/db");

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

const previousDate = () => {
  const date = new Date(`${todayDate()}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
};

const register = (name, email, password = "TestPassword123") =>
  request(app)
    .post("/api/auth/register")
    .send({ name, email, password });

const addReading = (token, date, slot, value = 120) =>
  request(app)
    .post("/api/readings")
    .set("Authorization", `Bearer ${token}`)
    .send({
      reading_date: date,
      time_slot: slot,
      value,
    });

describe("Sweety API security and edge-case tests", () => {
  let ownerToken;
  let ownerUser;

  beforeAll(async () => {
    const result = await pool.query(
      "SELECT current_database() AS database"
    );

    if (result.rows[0].database !== "sweety_test_db") {
      throw new Error(
        `TEST ABORTED: Connected to ${result.rows[0].database}`
      );
    }

    console.log("Security tests connected to sweety_test_db");
  });

  beforeEach(async () => {
    await pool.query(
      "TRUNCATE TABLE glucose_readings, users RESTART IDENTITY CASCADE"
    );

    const response = await register(
      "Owner User",
      "owner@sweety.com"
    );

    expect(response.status).toBe(201);

    ownerToken = response.body.token;
    ownerUser = response.body.user;
  });

  afterAll(async () => {
    await pool.end();
  });

  describe("Registration input validation", () => {
    test("rejects a numeric name", async () => {
      const response = await request(app)
        .post("/api/auth/register")
        .send({
          name: 123,
          email: "numeric@sweety.com",
          password: "TestPassword123",
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    test("rejects an array as an email", async () => {
      const response = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Test User",
          email: ["test@sweety.com"],
          password: "TestPassword123",
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    test("rejects a non-string password", async () => {
      const response = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Test User",
          email: "number@sweety.com",
          password: 12345678,
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    test("rejects a name containing only spaces", async () => {
      const response = await register(
        "     ",
        "spaces@sweety.com"
      );

      expect(response.status).toBe(400);
    });
  });

  describe("JWT security", () => {
    test("rejects an invalid JWT", async () => {
      const response = await request(app)
        .get("/api/readings")
        .set("Authorization", "Bearer invalid.token.value");

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    test("rejects an expired JWT", async () => {
      const expiredToken = jwt.sign(
        { userId: ownerUser.id },
        process.env.JWT_SECRET,
        { expiresIn: "-1s" }
      );

      const response = await request(app)
        .get("/api/readings")
        .set("Authorization", `Bearer ${expiredToken}`);

      expect(response.status).toBe(401);
      expect(response.body.message).toBe(
        "Invalid or expired authentication token."
      );
    });
  });

  describe("User data isolation", () => {
    test("prevents another user from updating an owner's reading", async () => {
      const created = await addReading(
        ownerToken,
        todayDate(),
        "morning",
        110
      );

      const secondUser = await register(
        "Second User",
        "second@sweety.com"
      );

      const response = await request(app)
        .put(`/api/readings/${created.body.reading.id}`)
        .set("Authorization", `Bearer ${secondUser.body.token}`)
        .send({
          reading_date: todayDate(),
          time_slot: "morning",
          value: 150,
        });

      expect(response.status).toBe(404);
      expect(response.body.message).toBe("Reading not found.");

      const databaseResult = await pool.query(
        "SELECT value FROM glucose_readings WHERE id = $1",
        [created.body.reading.id]
      );

      expect(databaseResult.rows[0].value).toBe(110);
    });

    test("prevents another user from deleting an owner's reading", async () => {
      const created = await addReading(
        ownerToken,
        todayDate(),
        "morning",
        110
      );

      const secondUser = await register(
        "Second User",
        "second@sweety.com"
      );

      const response = await request(app)
        .delete(`/api/readings/${created.body.reading.id}`)
        .set("Authorization", `Bearer ${secondUser.body.token}`);

      expect(response.status).toBe(404);

      const databaseResult = await pool.query(
        "SELECT id FROM glucose_readings WHERE id = $1",
        [created.body.reading.id]
      );

      expect(databaseResult.rows).toHaveLength(1);
    });

    test("does not expose another user's readings in reports", async () => {
      await addReading(
        ownerToken,
        todayDate(),
        "morning",
        180
      );

      const secondUser = await register(
        "Second User",
        "second@sweety.com"
      );

      const response = await request(app)
        .get(`/api/reports/daily?date=${todayDate()}`)
        .set("Authorization", `Bearer ${secondUser.body.token}`);

      expect(response.status).toBe(200);
      expect(response.body.summary.count).toBe(0);
      expect(response.body.readings).toHaveLength(0);
      expect(response.body.empty).toBe(true);
    });
  });

  describe("Reading update restrictions", () => {
    test("prevents updating a reading to an occupied time slot", async () => {
      await addReading(
        ownerToken,
        todayDate(),
        "morning",
        110
      );

      const secondReading = await addReading(
        ownerToken,
        todayDate(),
        "after_breakfast",
        130
      );

      const response = await request(app)
        .put(`/api/readings/${secondReading.body.reading.id}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          reading_date: todayDate(),
          time_slot: "morning",
          value: 140,
        });

      expect(response.status).toBe(409);
      expect(response.body.message).toBe(
        "You already have a Morning (fasting) reading for this date."
      );
    });

    test("prevents moving a reading into a date that already has four readings", async () => {
      const oldReading = await addReading(
        ownerToken,
        previousDate(),
        "morning",
        100
      );

      const slots = [
        "morning",
        "after_breakfast",
        "after_lunch",
        "after_dinner",
      ];

      for (const slot of slots) {
        const response = await addReading(
          ownerToken,
          todayDate(),
          slot,
          120
        );

        expect(response.status).toBe(201);
      }

      const response = await request(app)
        .put(`/api/readings/${oldReading.body.reading.id}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          reading_date: todayDate(),
          time_slot: "morning",
          value: 150,
        });

      expect(response.status).toBe(409);
      expect(response.body.message).toBe(
        "You can add only 4 readings per day."
      );
    });
  });
});
