
const { Pool, types } = require("pg");

// PostgreSQL DATE columns should remain YYYY-MM-DD strings.
// This prevents timezone conversion from shifting the calendar date.
types.setTypeParser(1082, (value) => value);

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error.message);
});

const testDatabaseConnection = async () => {
  const result = await pool.query(`
    SELECT
      current_database() AS database,
      current_user AS username,
      NOW() AS connected_at
  `);

  return result.rows[0];
};

module.exports = {
  pool,
  testDatabaseConnection,
};
