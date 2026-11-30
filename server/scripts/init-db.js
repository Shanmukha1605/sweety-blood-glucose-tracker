
const fs = require("fs");
const path = require("path");
const { Client } = require("pg");

require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
});

const ALLOWED_DATABASES = ["sweety_db", "sweety_test_db"];

const initializeDatabase = async () => {
  const databaseName = process.env.DB_NAME;

  if (!databaseName || !ALLOWED_DATABASES.includes(databaseName)) {
    throw new Error(
      `Database initialization blocked. DB_NAME must be one of: ${ALLOWED_DATABASES.join(
        ", "
      )}. Received: ${databaseName || "undefined"}`
    );
  }

  const requiredVariables = [
    "DB_HOST",
    "DB_PORT",
    "DB_USER",
    "DB_PASSWORD",
  ];

  const missingVariables = requiredVariables.filter(
    (variable) => !process.env[variable]
  );

  if (missingVariables.length > 0) {
    throw new Error(
      `Missing database environment variables: ${missingVariables.join(", ")}`
    );
  }

  const schemaPath = path.resolve(__dirname, "../db/schema.sql");

  if (!fs.existsSync(schemaPath)) {
    throw new Error(`Schema file not found: ${schemaPath}`);
  }

  const schema = fs.readFileSync(schemaPath, "utf8");

  const client = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    database: databaseName,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    connectionTimeoutMillis: 10000,
  });

  try {
    console.log("Connecting to PostgreSQL...");
    await client.connect();

    const databaseResult = await client.query(
      "SELECT current_database() AS database, current_user AS username"
    );

    const connectedDatabase = databaseResult.rows[0].database;
    const connectedUser = databaseResult.rows[0].username;

    if (
      connectedDatabase !== databaseName ||
      !ALLOWED_DATABASES.includes(connectedDatabase)
    ) {
      throw new Error(
        `Database safety check failed. Expected ${databaseName}, connected to ${connectedDatabase}.`
      );
    }

    console.log("-----------------------------------");
    console.log("PostgreSQL connection successful");
    console.log(`Database: ${connectedDatabase}`);
    console.log(`User: ${connectedUser}`);
    console.log("-----------------------------------");

    await client.query("BEGIN");

    try {
      await client.query(schema);
      await client.query("COMMIT");

      console.log("Database schema initialized successfully.");
      console.log("Existing records were not deleted.");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    await client.end();
  }
};

initializeDatabase().catch((error) => {
  console.error("Database initialization failed:", error.message);
  process.exitCode = 1;
});
