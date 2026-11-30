# Sweety – Blood Glucose Tracker

A full-stack blood glucose tracking application that helps patients record, manage, and monitor their glucose readings. Sweety provides daily and monthly reports, visual analytics, secure authentication, and a doctor portal for viewing assigned patients.

## Features

### Patient experience
- Patient registration and secure login.
- Create, view, update, and delete personal glucose readings.
- Four daily reading slots:
  - Morning (fasting)
  - After breakfast
  - After lunch
  - After dinner
- Paginated reading history with date filtering.
- Daily, month-to-date, and previous-month reports.
- Summary statistics and visual charts.
- Responsive dashboard with loading, error, and empty states.

### Doctor portal
- Separate doctor authentication and protected dashboard.
- Assign existing patients using their email addresses.
- View and manage the doctor's own patient assignments.
- View assigned patients' glucose readings with pagination.
- View daily, month-to-date, and previous-month reports.
- Read-only access to patient readings and reports.
- Access restricted to explicitly assigned patients.

### Security
- Password hashing using bcrypt.
- JWT-based authentication.
- Database-backed role verification.
- Public registration always creates patient accounts.
- Doctor accounts are provisioned separately.
- Patient data isolation and doctor assignment ownership checks.
- Helmet security headers, CORS configuration, request-size limits, and API rate limiting.
- Parameterized SQL queries.

### Performance and background processing
- Optional Redis caching for report responses.
- User-scoped cache keys.
- Cache invalidation after successful reading mutations.
- BullMQ background worker for daily reminder processing.
- Daily reminder scheduler configured for 8:00 PM Asia/Kolkata.
- Duplicate reminder prevention through a database uniqueness constraint.
- Reminder events recorded in PostgreSQL. Email/SMS delivery is not implemented.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite |
| Routing | React Router |
| HTTP client | Axios |
| Charts | Recharts |
| Icons | Lucide React |
| Backend | Node.js, Express |
| Database | PostgreSQL |
| Authentication | JSON Web Token |
| Password hashing | bcryptjs |
| Cache | Redis, ioredis |
| Background jobs | BullMQ |
| Backend testing | Jest, Supertest |
| Frontend testing | Vitest, React Testing Library |
| Containerization | Docker, Docker Compose |
| Web server | Nginx |

## Project structure

```text
sweety/
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── services/
│   │   └── ...
│   ├── Dockerfile
│   └── nginx.conf
├── server/
│   ├── scripts/
│   ├── src/
│   ├── test/
│   ├── Dockerfile
│   └── .env.example
├── docs/
│   ├── notes.md
│   ├── screenshots/
│   └── demo-video-link.md
├── .env.docker.example
├── docker-compose.yml
└── README.md
```

## Getting started

### Prerequisites

For local development:
- Node.js and npm
- PostgreSQL
- Redis (optional)

For Docker deployment:
- Docker Desktop
- Docker Compose

### 1. Clone the repository

```bash
git clone https://github.com/Shanmukha1605/sweety-blood-glucose-tracker.git
cd sweety-blood-glucose-tracker
```

### 2. Configure PostgreSQL

Create a dedicated application user and databases:

```sql
CREATE USER sweety_user WITH PASSWORD 'your_database_password';

CREATE DATABASE sweety_db OWNER sweety_user;

CREATE DATABASE sweety_test_db OWNER sweety_user;
```

Use your own secure password. If the databases or user already exist, do not create them again.

### 3. Configure the backend

```powershell
cd server
npm install
Copy-Item .env.example .env
```

Configure `server/.env`:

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

REDIS_ENABLED=false
REDIS_URL=redis://127.0.0.1:6379
```

Use a strong randomly generated JWT secret. Never commit environment files or share actual credentials.

Redis is optional for local development. When disabled, report requests use PostgreSQL without Redis caching.

### 4. Initialize the database

From the server directory:

```bash
npm run db:init
```

The initialization script creates the required tables, constraints, and indexes. It is restricted to the permitted application and test database names and does not drop existing records.

Initialize the test database separately:

```powershell
$env:DB_NAME = "sweety_test_db"
npm run db:init
Remove-Item Env:DB_NAME
```

### 5. Seed demo data

From the server directory, with `DB_NAME=sweety_db`:

```bash
npm run seed
```

The seed script creates or refreshes the demo account and sample glucose readings in the development database.

Demo data is intended for local evaluation only. Never use demonstration credentials or sample accounts in production.

### 6. Provision a doctor account

Doctor accounts are not created through public registration. Use the dedicated provisioning script from the server directory.

```powershell
$env:DOCTOR_NAME = Read-Host "Doctor name"
$env:DOCTOR_EMAIL = (Read-Host "Doctor email").Trim().ToLower()

$securePassword = Read-Host "Doctor password (8-72 characters)" -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)

try {
    $env:DOCTOR_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    node .\scripts\create-doctor.js
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    Remove-Item Env:DOCTOR_NAME -ErrorAction SilentlyContinue
    Remove-Item Env:DOCTOR_EMAIL -ErrorAction SilentlyContinue
    Remove-Item Env:DOCTOR_PASSWORD -ErrorAction SilentlyContinue
    $securePassword.Dispose()
}
```

The provisioning script is restricted to `sweety_db`. It creates a doctor account or promotes an existing account while preserving that account's existing password.

### 7. Start the backend

From the server directory:

```bash
npm run dev
```

Backend URL:

```text
http://localhost:5000
```

Health check:

```text
http://localhost:5000/api/health
```

### 8. Configure and start the frontend

Open a second terminal:

```powershell
cd client
npm install
Copy-Item .env.example .env
```

Configure the frontend API URL in `client/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

Start the frontend:

```bash
npm run dev
```

Open the local URL printed by Vite, normally:

```text
http://localhost:5173
```

If Vite selects another port, update `CLIENT_URL` in `server/.env` to match the frontend origin and restart the backend.

## Docker deployment

Sweety supports containerized deployment using Docker Compose.

The Compose setup includes:
- PostgreSQL 17
- Redis 7
- Node.js Express backend
- BullMQ reminder worker
- React production frontend served by Nginx
- Nginx reverse proxy for backend API requests
- Docker health checks
- Persistent PostgreSQL storage using a named Docker volume

### 1. Configure Docker environment variables

From the project root:

```powershell
Copy-Item .env.docker.example .env.docker
```

Edit `.env.docker` and provide strong private credentials:

```env
POSTGRES_DB=sweety_db
POSTGRES_USER=sweety_user
POSTGRES_PASSWORD=your_strong_database_password
JWT_SECRET=your_long_random_jwt_secret
```

Never commit `.env.docker`.

### 2. Validate the Compose configuration

```bash
docker compose --env-file .env.docker config --quiet
```

### 3. Build and start the containers

```bash
docker compose --env-file .env.docker up --build -d
```

### 4. Check container status

```bash
docker compose --env-file .env.docker ps
```

Wait for the database, Redis, and backend health checks to pass. The frontend and reminder worker should also be running.

### 5. Open the application

```text
http://localhost:8080
```

Backend health check:

```text
http://localhost:8080/api/health
```

Frontend health check:

```text
http://localhost:8080/health
```

### 6. View logs

```bash
docker compose --env-file .env.docker logs
```

Individual services:

```bash
docker compose --env-file .env.docker logs backend
docker compose --env-file .env.docker logs database
docker compose --env-file .env.docker logs redis
docker compose --env-file .env.docker logs reminder-worker
docker compose --env-file .env.docker logs frontend
```

### 7. Stop the application

```bash
docker compose --env-file .env.docker down
```

The named PostgreSQL volume is retained. Do not use `docker compose down -v` unless you intentionally want to delete the persistent database volume.

## Running automated tests

### Backend tests

From the server directory:

npm test

The backend test suite uses Jest and Supertest.

Coverage includes:
- Registration and login
- Password hashing and JWT authentication
- Input validation
- Reading creation, retrieval, updates, and deletion
- Duplicate time-slot and daily reading limits
- User data isolation
- Daily and monthly reports
- Previous-month date selection and year boundaries
- Pagination
- Doctor role verification
- Doctor assignment management
- Assigned-patient data access
- Protection against unassigned-patient access
- Doctor read-only access

**Latest verified result: 71 tests passed across 4 test suites.**

The tests use `sweety_test_db`, not the development database.

### Frontend tests

From the client directory:

```bash
npm test
```

Run tests in watch mode:

```bash
npm run test:watch
```

The frontend test suite uses Vitest, React Testing Library, and jsdom.

**Latest verified result: 10 tests passed across 2 test files.**

### Production build

From the client directory:

```bash
npm run build
```

The production frontend build was successfully verified.

## API endpoints

Protected endpoints require an authenticated JWT Bearer token.

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register a patient account |
| POST | `/api/auth/login` | Authenticate a user |
| GET | `/api/auth/me` | Get authenticated user's profile and role |

Public registration always creates a patient. Doctor accounts must be provisioned separately.

### Glucose readings

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/readings` | Create a personal glucose reading |
| GET | `/api/readings` | List personal readings |
| GET | `/api/readings/:id` | Retrieve a personal reading |
| PUT | `/api/readings/:id` | Update a personal reading |
| DELETE | `/api/readings/:id` | Delete a personal reading |

Pagination example:

```text
GET /api/readings?page=1&limit=10
```

Optional date filtering is also supported.

### Patient reports

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/reports/daily?date=YYYY-MM-DD` | Daily report |
| GET | `/api/reports/month-to-date?date=YYYY-MM-DD` | Month-to-date report |
| GET | `/api/reports/previous-month?date=YYYY-MM-DD` | Previous calendar-month report |

If no date is supplied, report endpoints use the current date in the Asia/Kolkata timezone.

### Doctor endpoints

All doctor endpoints require authentication and the doctor role.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/doctor/patients` | List assigned patients |
| POST | `/api/doctor/assignments` | Assign an existing patient by email |
| DELETE | `/api/doctor/assignments/:patientId` | Remove own patient assignment |
| GET | `/api/doctor/patients/:patientId/readings` | View assigned patient's readings |
| GET | `/api/doctor/patients/:patientId/reports/daily` | View daily report |
| GET | `/api/doctor/patients/:patientId/reports/month-to-date` | View month-to-date report |
| GET | `/api/doctor/patients/:patientId/reports/previous-month` | View previous-month report |

Assignment request example:

```json
{
  "patientEmail": "patient@example.com"
}
```

Doctor reading history supports pagination:

```text
GET /api/doctor/patients/12/readings?page=1&limit=10
```

Doctor report endpoints accept an optional `date=YYYY-MM-DD` query parameter.

Doctors can access only patients assigned to them. The current assignment workflow does not include a patient consent or approval process.

### Health

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Check API and database health |

## Validation rules and assumptions

- Dates use the `YYYY-MM-DD` format.
- Application date validation and reminder scheduling use the Asia/Kolkata timezone.
- Future reading dates are rejected.
- Glucose readings are whole numbers in mg/dL.
- Valid glucose values are between 40 and 600 inclusive.
- Each user can record at most one reading per time slot per date.
- A user can record no more than four readings per day.
- Patients can access only their own readings and reports.
- Doctors can access only assigned patients' readings and reports.
- Doctors cannot modify assigned patients' readings through doctor endpoints.
- Monthly averages are calculated from readings within the selected report period and rounded to one decimal place.
- Month-to-date includes the selected date.
- Previous-month reports cover the entire calendar month immediately before the selected date's month.
- Empty report periods return zero readings and null highest, lowest, and average values.
- Reminder processing records eligible users; it does not send email or SMS notifications.

## Screenshots

Application screenshots are available in [`docs/screenshots/`](docs/screenshots/).

| Screenshot | Description |
|---|---|
| `create-account.png` | Patient account creation |
| `login.png` | Login screen |
| `dashboard.png` | Patient dashboard |
| `readings.png` | Glucose reading history |
| `daily-report.png` | Daily report |
| `month-to-date-report.png` | Month-to-date report |
| `previous-month-report.png` | Previous-month report |
| `doctor-dashboard.png` | Doctor dashboard |
| `doctor-readings.png` | Assigned patient readings |
| `doctor-reports.png` | Assigned patient reports |

## Demo video

A short demonstration recording can be linked in [`docs/demo-video-link.md`](docs/demo-video-link.md).

## Security considerations

- Passwords are stored as bcrypt hashes.
- Protected API endpoints use JWT authentication.
- User roles are fetched from PostgreSQL during authentication.
- Public registration cannot grant doctor privileges.
- Doctor accounts are provisioned through a restricted script.
- Doctor patient-data queries verify assignment ownership.
- SQL queries use parameterized values.
- Helmet security headers and API rate limiting are enabled.
- CORS is restricted to the configured frontend origin.
- Environment files and secrets must never be committed.
- Demo accounts and seed data are intended for evaluation and development only.

## Assumptions and future improvements

The application is intended for personal glucose tracking and reporting, not medical diagnosis or treatment.

Potential future improvements:
- Patient consent and approval workflow for doctor-patient assignments.
- Email, SMS, or push notifications for glucose reminders.
- More integration tests for Redis caching and BullMQ processing.
- Improved frontend accessibility and mobile responsiveness.
- Monitoring, structured logging, and background-job failure alerts.
- Deployment automation and production environment configuration.
- Expanded frontend test coverage and resolution of remaining lint warnings.

See [`docs/notes.md`](docs/notes.md) for detailed implementation assumptions, permissions, and technical decisions.

## Testing status

Latest verified local results:

| Verification | Result |
|---|---|
| Backend test suites | 4 passed |
| Backend tests | 71 passed |
| Frontend test files | 2 passed |
| Frontend tests | 10 passed |
| Frontend production build | Successful |
| Docker Compose configuration | Validated |
| Docker backend/database/frontend/Redis | Healthy |
| Reminder worker | Running; scheduler registered |
| Report caching | Manually verified |
| Cache invalidation | Manually verified |

---

**Built as a full-stack engineering project demonstrating secure API development, database design, role-based access control, frontend integration, automated testing, caching, and background job processing.**