
require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

// Always use the isolated test database.
process.env.DB_NAME = "sweety_test_db";
process.env.NODE_ENV = "test";

const request = require("supertest");
const app = require("../src/app");
const { pool } = require("../src/config/db");

jest.setTimeout(30000);

const registerUser = async (
  name = "Pagination User",
  email = "pagination@sweety.com",
  password = "TestPassword123"
) => {
  return request(app)
    .post("/api/auth/register")
    .send({ name, email, password });
};

const createReading = async (token, date, slot, value) => {
  return request(app)
    .post("/api/readings")
    .set("Authorization", `Bearer ${token}`)
    .send({
      reading_date: date,
      time_slot: slot,
      value,
    });
};

describe("Reading pagination", () => {
  let token;

  const slots = [
    "morning",
    "after_breakfast",
    "after_lunch",
    "after_dinner",
  ];

  beforeAll(async () => {
    const databaseResult = await pool.query(
      "SELECT current_database() AS database"
    );

    if (databaseResult.rows[0].database !== "sweety_test_db") {
      throw new Error(
        `TEST ABORTED: Expected sweety_test_db but connected to ${databaseResult.rows[0].database}`
      );
    }

    console.log("Pagination tests connected to sweety_test_db");
  });

  beforeEach(async () => {
    await pool.query(
      "TRUNCATE TABLE glucose_readings, users RESTART IDENTITY CASCADE"
    );

    const response = await registerUser();

    expect(response.status).toBe(201);

    token = response.body.token;
  });

  afterAll(async () => {
    await pool.end();
  });

  const createTwelveReadings = async () => {
    const dates = [
      "2026-11-20",
      "2026-11-21",
      "2026-11-22",
    ];

    for (const [dateIndex, date] of dates.entries()) {
      for (const [slotIndex, slot] of slots.entries()) {
        const response = await createReading(
          token,
          date,
          slot,
          100 + dateIndex * 10 + slotIndex
        );

        expect(response.status).toBe(201);
      }
    }
  };

  test("returns the first page with correct pagination metadata", async () => {
    await createTwelveReadings();

    const response = await request(app)
      .get("/api/readings?page=1&limit=5")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.count).toBe(5);
    expect(response.body.readings).toHaveLength(5);

    expect(response.body.pagination).toEqual({
      total: 12,
      totalPages: 3,
      currentPage: 1,
      limit: 5,
    });

    // Newest dates should appear first.
    expect(response.body.readings[0].reading_date).toBe("2026-11-22");
  });

  test("returns different readings on consecutive pages without duplicates", async () => {
    await createTwelveReadings();

    const firstPage = await request(app)
      .get("/api/readings?page=1&limit=5")
      .set("Authorization", `Bearer ${token}`);

    const secondPage = await request(app)
      .get("/api/readings?page=2&limit=5")
      .set("Authorization", `Bearer ${token}`);

    const thirdPage = await request(app)
      .get("/api/readings?page=3&limit=5")
      .set("Authorization", `Bearer ${token}`);

    expect(firstPage.status).toBe(200);
    expect(secondPage.status).toBe(200);
    expect(thirdPage.status).toBe(200);

    expect(firstPage.body.readings).toHaveLength(5);
    expect(secondPage.body.readings).toHaveLength(5);
    expect(thirdPage.body.readings).toHaveLength(2);

    const allIds = [
      ...firstPage.body.readings,
      ...secondPage.body.readings,
      ...thirdPage.body.readings,
    ].map((reading) => reading.id);

    expect(new Set(allIds).size).toBe(12);
    expect(thirdPage.body.pagination.currentPage).toBe(3);
  });

  test("filters readings by date when a date query is supplied", async () => {
    await createTwelveReadings();

    const response = await request(app)
      .get("/api/readings?date=2026-11-21")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(4);
    expect(response.body.readings).toHaveLength(4);

    expect(
      response.body.readings.every(
        (reading) => reading.reading_date === "2026-11-21"
      )
    ).toBe(true);

    expect(response.body.pagination).toEqual({
      total: 4,
      totalPages: 1,
      currentPage: 1,
      limit: 10,
    });
  });

  test("rejects invalid pagination parameters", async () => {
    const invalidQueries = [
      "?page=0",
      "?page=-1",
      "?page=abc",
      "?limit=0",
      "?limit=-5",
      "?limit=abc",
    ];

    for (const query of invalidQueries) {
      const response = await request(app)
        .get(`/api/readings${query}`)
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe(
        "Page and limit must be positive integers."
      );
    }
  });

  test("caps the requested page size at 50", async () => {
    await createTwelveReadings();

    const response = await request(app)
      .get("/api/readings?page=1&limit=100")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(12);
    expect(response.body.readings).toHaveLength(12);
    expect(response.body.pagination.limit).toBe(50);
  });

  test("does not return readings belonging to another user", async () => {
    await createTwelveReadings();

    const secondUserResponse = await registerUser(
      "Second User",
      "second-pagination@sweety.com"
    );

    expect(secondUserResponse.status).toBe(201);

    const secondUserToken = secondUserResponse.body.token;

    const response = await request(app)
      .get("/api/readings?page=1&limit=10")
      .set("Authorization", `Bearer ${secondUserToken}`);

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(0);
    expect(response.body.readings).toHaveLength(0);

    expect(response.body.pagination).toEqual({
      total: 0,
      totalPages: 0,
      currentPage: 1,
      limit: 10,
    });
  });

  test("rejects an invalid date filter", async () => {
    const response = await request(app)
      .get("/api/readings?date=2026-02-30")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Please enter a valid date.");
  });
});
