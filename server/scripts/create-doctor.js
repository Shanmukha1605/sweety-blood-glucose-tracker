
require('dotenv').config();

const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  connectionTimeoutMillis: 5000,
});

async function createDoctor() {
  const doctorName = process.env.DOCTOR_NAME?.trim();
  const doctorEmail = process.env.DOCTOR_EMAIL?.trim().toLowerCase();
  const doctorPassword = process.env.DOCTOR_PASSWORD;

  if (process.env.DB_NAME !== 'sweety_db') {
    throw new Error(
      'Safety check failed: this script can run only against sweety_db.'
    );
  }

  if (!doctorName || doctorName.length > 100) {
    throw new Error('DOCTOR_NAME is required and must be at most 100 characters.');
  }

  if (
    !doctorEmail ||
    doctorEmail.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(doctorEmail)
  ) {
    throw new Error('Please provide a valid DOCTOR_EMAIL.');
  }

  const client = await pool.connect();

  try {
    const databaseResult = await client.query(
      'SELECT current_database() AS database_name'
    );

    if (databaseResult.rows[0].database_name !== 'sweety_db') {
      throw new Error('Connected database is not sweety_db. Aborting.');
    }

    await client.query('BEGIN');

    const existingResult = await client.query(
      `SELECT id, name, email, role
       FROM users
       WHERE LOWER(email) = $1
       FOR UPDATE`,
      [doctorEmail]
    );

    if (existingResult.rowCount > 0) {
      const existingUser = existingResult.rows[0];

      if (existingUser.role === 'doctor') {
        console.log('This account is already registered as a doctor.');
        console.log(`Doctor ID: ${existingUser.id}`);
        console.log(`Email: ${existingUser.email}`);
        await client.query('COMMIT');
        return;
      }

      await client.query(
        `UPDATE users
         SET role = 'doctor'
         WHERE id = $1`,
        [existingUser.id]
      );

      await client.query('COMMIT');

      console.log('Existing patient account promoted to doctor.');
      console.log(`Doctor ID: ${existingUser.id}`);
      console.log(`Email: ${existingUser.email}`);
      console.log('Existing password was preserved.');

      return;
    }

    if (
      typeof doctorPassword !== 'string' ||
      doctorPassword.length < 8 ||
      doctorPassword.length > 72
    ) {
      throw new Error(
        'For a new account, DOCTOR_PASSWORD must contain 8–72 characters.'
      );
    }

    const passwordHash = await bcrypt.hash(doctorPassword, 12);

    const insertResult = await client.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'doctor')
       RETURNING id, name, email, role`,
      [doctorName, doctorEmail, passwordHash]
    );

    await client.query('COMMIT');

    const doctor = insertResult.rows[0];

    console.log('Doctor account created successfully.');
    console.log(`Doctor ID: ${doctor.id}`);
    console.log(`Name: ${doctor.name}`);
    console.log(`Email: ${doctor.email}`);
    console.log(`Role: ${doctor.role}`);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

createDoctor()
  .catch((error) => {
    console.error('Doctor account provisioning failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
