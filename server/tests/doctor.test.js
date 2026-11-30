
require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

process.env.DB_NAME = "sweety_test_db";
process.env.NODE_ENV = "test";

const request = require("supertest");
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

const registerUser = (name, email, role) =>
  request(app)
    .post("/api/auth/register")
    .send({
      name,
      email,
      password: "TestPassword123",
      ...(role ? { role } : {}),
    });

const addReading = (token, date, slot, value = 120) =>
  request(app)
    .post("/api/readings")
    .set("Authorization", `Bearer ${token}`)
    .send({
      reading_date: date,
      time_slot: slot,
      value,
    });

describe("Sweety doctor API and access-control tests", () => {
  let doctorToken;
  let doctorUser;
  let patientToken;
  let patientUser;

  beforeAll(async () => {
    const result = await pool.query(
      "SELECT current_database() AS database"
    );

    if (result.rows[0].database !== "sweety_test_db") {
      throw new Error(
        `TEST ABORTED: Connected to ${result.rows[0].database}`
      );
    }

    console.log("Doctor tests connected to sweety_test_db");
  });

  beforeEach(async () => {
    await pool.query(
      "TRUNCATE TABLE glucose_readings, users RESTART IDENTITY CASCADE"
    );

    // Register the doctor through the public registration endpoint.
    // Registration must initially create a patient.
    const doctorRegistration = await registerUser(
      "Doctor Test",
      "doctor@sweety.com"
    );

    expect(doctorRegistration.status).toBe(201);

    doctorToken = doctorRegistration.body.token;
    doctorUser = doctorRegistration.body.user;

    // Promote the account directly in the test database.
    // The JWT was created before the role change.
    await pool.query(
      "UPDATE users SET role = 'doctor' WHERE id = $1",
      [doctorUser.id]
    );

    // Register a normal patient.
    const patientRegistration = await registerUser(
      "Patient Test",
      "patient@sweety.com"
    );

    expect(patientRegistration.status).toBe(201);

    patientToken = patientRegistration.body.token;
    patientUser = patientRegistration.body.user;
  });

  afterAll(async () => {
    await pool.end();
  });

  describe("Role-based authentication", () => {
    test("loads the current doctor role from the database", async () => {
      const response = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(response.status).toBe(200);
      expect(response.body.user.role).toBe("doctor");
    });

    test("public registration cannot create a doctor account", async () => {
      const response = await registerUser(
        "Fake Doctor",
        "fake-doctor@sweety.com",
        "doctor"
      );

      expect(response.status).toBe(201);
      expect(response.body.user.role).toBe("patient");

      const databaseResult = await pool.query(
        "SELECT role FROM users WHERE email = $1",
        ["fake-doctor@sweety.com"]
      );

      expect(databaseResult.rows[0].role).toBe("patient");
    });

    test("patient cannot access doctor endpoints", async () => {
      const response = await request(app)
        .get("/api/doctor/patients")
        .set("Authorization", `Bearer ${patientToken}`);

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe(
        "You do not have permission to access this resource."
      );
    });

    test("unauthenticated users cannot access doctor endpoints", async () => {
      const response = await request(app)
        .get("/api/doctor/patients");

      expect(response.status).toBe(401);
    });
  });

  describe("Patient assignment management", () => {
    test("doctor can assign an existing patient by email", async () => {
      const response = await request(app)
        .post("/api/doctor/assignments")
        .set("Authorization", `Bearer ${doctorToken}`)
        .send({
          patientEmail: patientUser.email,
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.patient.id).toBe(patientUser.id);
      expect(response.body.patient.email).toBe(patientUser.email);

      const databaseResult = await pool.query(
        `SELECT doctor_id, patient_id
         FROM doctor_patient_assignments
         WHERE doctor_id = $1 AND patient_id = $2`,
        [doctorUser.id, patientUser.id]
      );

      expect(databaseResult.rowCount).toBe(1);
    });

    test("doctor cannot assign the same patient twice", async () => {
      await request(app)
        .post("/api/doctor/assignments")
        .set("Authorization", `Bearer ${doctorToken}`)
        .send({
          patientEmail: patientUser.email,
        });

      const duplicateResponse = await request(app)
        .post("/api/doctor/assignments")
        .set("Authorization", `Bearer ${doctorToken}`)
        .send({
          patientEmail: patientUser.email,
        });

      expect(duplicateResponse.status).toBe(409);
      expect(duplicateResponse.body.message).toBe(
        "This patient is already assigned to you."
      );
    });

    test("doctor can list only their assigned patients", async () => {
      await request(app)
        .post("/api/doctor/assignments")
        .set("Authorization", `Bearer ${doctorToken}`)
        .send({
          patientEmail: patientUser.email,
        });

      const response = await request(app)
        .get("/api/doctor/patients")
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(response.status).toBe(200);
      expect(response.body.count).toBe(1);
      expect(response.body.patients[0].id).toBe(patientUser.id);
      expect(response.body.patients[0].email).toBe(patientUser.email);
    });

    test("doctor cannot remove another doctor's assignment", async () => {
      const secondDoctorRegistration = await registerUser(
        "Second Doctor",
        "second-doctor@sweety.com"
      );

      expect(secondDoctorRegistration.status).toBe(201);

      const secondDoctorId = secondDoctorRegistration.body.user.id;
      const secondDoctorToken = secondDoctorRegistration.body.token;

      await pool.query(
        "UPDATE users SET role = 'doctor' WHERE id = $1",
        [secondDoctorId]
      );

      await request(app)
        .post("/api/doctor/assignments")
        .set("Authorization", `Bearer ${secondDoctorToken}`)
        .send({
          patientEmail: patientUser.email,
        });

      const response = await request(app)
        .delete(`/api/doctor/assignments/${patientUser.id}`)
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(response.status).toBe(404);

      const databaseResult = await pool.query(
        `SELECT id
         FROM doctor_patient_assignments
         WHERE doctor_id = $1 AND patient_id = $2`,
        [secondDoctorId, patientUser.id]
      );

      expect(databaseResult.rowCount).toBe(1);
    });

    test("doctor can remove their own patient assignment", async () => {
      await request(app)
        .post("/api/doctor/assignments")
        .set("Authorization", `Bearer ${doctorToken}`)
        .send({
          patientEmail: patientUser.email,
        });

      const response = await request(app)
        .delete(`/api/doctor/assignments/${patientUser.id}`)
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      const databaseResult = await pool.query(
        `SELECT id
         FROM doctor_patient_assignments
         WHERE doctor_id = $1 AND patient_id = $2`,
        [doctorUser.id, patientUser.id]
      );

      expect(databaseResult.rowCount).toBe(0);
    });
  });

  describe("Assigned patient data access", () => {
    beforeEach(async () => {
      const assignmentResponse = await request(app)
        .post("/api/doctor/assignments")
        .set("Authorization", `Bearer ${doctorToken}`)
        .send({
          patientEmail: patientUser.email,
        });

      expect(assignmentResponse.status).toBe(201);
    });

    test("doctor can view readings of an assigned patient", async () => {
      const readingResponse = await addReading(
        patientToken,
        todayDate(),
        "morning",
        145
      );

      expect(readingResponse.status).toBe(201);

      const response = await request(app)
        .get(`/api/doctor/patients/${patientUser.id}/readings`)
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(response.status).toBe(200);
      expect(response.body.pagination.total).toBe(1);
      expect(response.body.readings).toHaveLength(1);
      expect(response.body.readings[0].value).toBe(145);
    });

    test("doctor can view an assigned patient's daily report", async () => {
      await addReading(
        patientToken,
        todayDate(),
        "morning",
        145
      );

      await addReading(
        patientToken,
        todayDate(),
        "after_breakfast",
        160
      );

      const response = await request(app)
        .get(
          `/api/doctor/patients/${patientUser.id}/reports/daily?date=${todayDate()}`
        )
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(response.status).toBe(200);
      expect(response.body.report_type).toBe("daily");
      expect(response.body.summary.count).toBe(2);
      expect(response.body.summary.highest).toBe(160);
      expect(response.body.summary.lowest).toBe(145);
      expect(response.body.summary.average).toBe(152.5);
      expect(response.body.readings).toHaveLength(2);
    });

    test("doctor can view assigned patient's month-to-date report", async () => {
      await addReading(
        patientToken,
        todayDate(),
        "morning",
        145
      );

      const response = await request(app)
        .get(
          `/api/doctor/patients/${patientUser.id}/reports/month-to-date?date=${todayDate()}`
        )
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(response.status).toBe(200);
      expect(response.body.report_type).toBe("month_to_date");
      expect(response.body.summary.count).toBe(1);
      expect(response.body.daily_breakdown).toHaveLength(1);
    });

    test("doctor can view assigned patient's previous-month report", async () => {
      const response = await request(app)
        .get(
          `/api/doctor/patients/${patientUser.id}/reports/previous-month?date=${todayDate()}`
        )
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(response.status).toBe(200);
      expect(response.body.report_type).toBe("previous_month");
      expect(response.body.summary.count).toBe(0);
      expect(response.body.empty).toBe(true);
    });

    test("doctor cannot view an unassigned patient's readings", async () => {
      const anotherPatient = await registerUser(
        "Another Patient",
        "another-patient@sweety.com"
      );

      const response = await request(app)
        .get(
          `/api/doctor/patients/${anotherPatient.body.user.id}/readings`
        )
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
    });

    test("doctor cannot view an unassigned patient's reports", async () => {
      const anotherPatient = await registerUser(
        "Another Patient",
        "another-patient@sweety.com"
      );

      const response = await request(app)
        .get(
          `/api/doctor/patients/${anotherPatient.body.user.id}/reports/daily`
        )
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
    });

    test("doctor cannot create readings through doctor endpoints", async () => {
      const response = await request(app)
        .post(`/api/doctor/patients/${patientUser.id}/readings`)
        .set("Authorization", `Bearer ${doctorToken}`)
        .send({
          reading_date: todayDate(),
          time_slot: "morning",
          value: 180,
        });

      expect(response.status).toBe(404);

      const databaseResult = await pool.query(
        "SELECT id FROM glucose_readings WHERE user_id = $1",
        [patientUser.id]
      );

      expect(databaseResult.rowCount).toBe(0);
    });

    test("doctor cannot create, update, or delete readings through patient reading APIs", async () => {
      const readingPayload = {
        reading_date: todayDate(),
        time_slot: "morning",
        value: 180,
      };

      const createResponse = await request(app)
        .post("/api/readings")
        .set("Authorization", `Bearer ${doctorToken}`)
        .send(readingPayload);

      expect(createResponse.status).toBe(403);
      expect(createResponse.body.success).toBe(false);

      const updateResponse = await request(app)
        .put("/api/readings/999999")
        .set("Authorization", `Bearer ${doctorToken}`)
        .send(readingPayload);

      expect(updateResponse.status).toBe(403);
      expect(updateResponse.body.success).toBe(false);

      const deleteResponse = await request(app)
        .delete("/api/readings/999999")
        .set("Authorization", `Bearer ${doctorToken}`);

      expect(deleteResponse.status).toBe(403);
      expect(deleteResponse.body.success).toBe(false);

      const databaseResult = await pool.query(
        "SELECT id FROM glucose_readings WHERE user_id = $1",
        [patientUser.id]
      );

      expect(databaseResult.rowCount).toBe(0);
    });

  });
});
