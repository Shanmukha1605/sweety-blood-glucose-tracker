# Sweety â€“ Blood Glucose Tracker

Sweety is a full-stack blood glucose tracking application. Users can securely create an account, record daily glucose readings, manage their reading history, and view daily and monthly reports.

## Features

### Authentication
- User registration and login.
- Password hashing with bcrypt.
- JWT-based authentication.
- Users can access only their own readings and reports.

### Glucose readings
- Add, view, edit, and delete glucose readings.
- Four daily time slots:
  - Morning (fasting)
  - After breakfast
  - After lunch
  - After dinner
- Reading values must be whole numbers between 40 and 600 mg/dl.
- Maximum of four readings per day.
- Only one reading per time slot per day.
- Future dates are not allowed.

### Reports
- Daily report for a selected date.
- Month-to-date report from the first day of the selected month through the selected date.
- Previous calendar month's report.
- Highest, lowest, average, and total reading count.
- Daily breakdown for monthly reports.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite |
| Routing | React Router |
| HTTP client | Axios |
| Charts | Recharts |
| Icons | Lucide React |
| Backend | Node.js, Express |
| Database | PostgreSQL |
| Authentication | JSON Web Token |
| Password hashing | bcryptjs |
| Testing | Jest, Supertest |

## Project structure

```text
sweety/
â”œâ”€â”€ client/
â”‚   â”œâ”€â”€ src/
â”‚   â””â”€â”€ package.json
â”œâ”€â”€ server/
â”‚   â”œâ”€â”€ scripts/
â”‚   â”‚   â””â”€â”€ seed.js
â”‚   â”œâ”€â”€ src/
â”‚   â”‚   â”œâ”€â”€ config/
â”‚   â”‚   â”œâ”€â”€ controllers/
â”‚   â”‚   â”œâ”€â”€ middleware/
â”‚   â”‚   â””â”€â”€ routes/
â”‚   â”œâ”€â”€ tests/
â”‚   â”œâ”€â”€ .env.example
â”‚   â””â”€â”€ package.json
â””â”€â”€ README.md
```

## Prerequisites

Install the following:
- Node.js and npm
- PostgreSQL
- Git

## Database setup

Create a PostgreSQL user and two separate databases: one for development and one for automated tests.

Example SQL (run as a PostgreSQL administrator; replace the password with your own):

```sql
CREATE USER sweety_user WITH PASSWORD 'your_database_password';

CREATE DATABASE sweety_db OWNER sweety_user;
CREATE DATABASE sweety_test_db OWNER sweety_user;
```

Connect to **each database** (`sweety_db` and `sweety_test_db`) and execute the schema below:

```sql
CREATE TABLE IF NOT EXISTS users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_user_name CHECK (LENGTH(TRIM(name)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique
ON users (LOWER(email));

CREATE TABLE IF NOT EXISTS glucose_readings (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reading_date DATE NOT NULL,
    time_slot VARCHAR(30) NOT NULL,
    value INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_glucose_value CHECK (value BETWEEN 40 AND 600),
    CONSTRAINT chk_reading_slot CHECK (
        time_slot IN (
            'morning',
            'after_breakfast',
            'after_lunch',
            'after_dinner'
        )
    ),
    CONSTRAINT uq_user_date_slot
        UNIQUE (user_id, reading_date, time_slot)
);

CREATE INDEX IF NOT EXISTS idx_readings_user_date
ON glucose_readings(user_id, reading_date);
```

The test database is separate so automated tests do not modify development data.

## Backend setup

Open a terminal:

```powershell
cd server
npm install
```

Create `server/.env` using `server/.env.example` as a template.

Configure your local PostgreSQL credentials and a long, private JWT secret. Do not commit `.env` to Git.

Example configuration:

```env
PORT=5000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=sweety_db
DB_USER=sweety_user
DB_PASSWORD=your_database_password
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=1d
NODE_ENV=development
CLIENT_URL=http://localhost:5173
```

Start the backend:

```powershell
npm run dev
```

The API runs at `http://localhost:5000`.

Check the database connection:

```text
GET http://localhost:5000/api/health
```

## Seed demo data

From the `server` directory:

```powershell
npm run seed
```

The seed script inserts or refreshes the demo account and its sample readings in the development database.

**Demo account**

- Email: `demo@sweety.com`
- Password: `SweetyDemo@123`

The seed script is restricted to `sweety_db` and replaces only the demo user's readings. Do not use the demo password for a production deployment.

## Run backend tests

From the `server` directory:

```powershell
npm test
```

The automated tests use `sweety_test_db`, not the development database.

## Frontend setup

Open another terminal:

```powershell
cd client
npm install
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`).

Build the frontend for production:

```powershell
npm run build
```

## API endpoints

All reading and report endpoints require a valid JWT Bearer token.

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register a user |
| POST | `/api/auth/login` | Log in |
| GET | `/api/auth/me` | Get the authenticated user |

### Readings

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/readings` | Create a reading |
| GET | `/api/readings` | List the user's readings |
| GET | `/api/readings/:id` | Get a reading |
| PUT | `/api/readings/:id` | Update a reading |
| DELETE | `/api/readings/:id` | Delete a reading |

### Reports

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/reports/daily?date=YYYY-MM-DD` | Daily report |
| GET | `/api/reports/month-to-date?date=YYYY-MM-DD` | Month-to-date report |
| GET | `/api/reports/previous-month` | Previous calendar month report |

### Health

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | API and database health check |

## Validation and assumptions

- Dates use the `YYYY-MM-DD` format.
- Application date validation uses the `Asia/Kolkata` timezone.
- Glucose values are stored as whole numbers in mg/dl.
- Each user can record at most one reading for each time slot on a given date.
- A user can record no more than four readings on a given date.
- Users cannot view, modify, or delete another user's readings.
- Monthly averages are calculated from the readings in the requested period and rounded to one decimal place.
- The month-to-date period includes the selected date.
- The previous-month report covers the entire previous calendar month.

## Security

- Passwords are stored as bcrypt hashes.
- Protected API routes use JWT authentication.
- Database queries use parameterized SQL.
- Helmet security headers and API rate limiting are enabled.
- CORS is restricted to the configured frontend origin.
- Environment files and secrets must not be committed.

## Testing status

Backend automated tests: **43 tests passing across 2 test suites**.
