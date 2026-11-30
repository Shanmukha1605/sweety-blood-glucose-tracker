Sweety - Blood Glucose Tracker
Sweety is a full-stack blood glucose tracking application that allows patients to securely record, manage, and monitor glucose readings. It provides daily, month-to-date, and previous-month reports with summary statistics and visual trends. It also includes an API-based doctor role for viewing assigned patients' readings and reports.
Features
Authentication and security
- User registration and login.
- Password hashing using bcrypt.
- JWT-based authentication.
- Database-backed role verification on authenticated requests.
- Public registration always creates a patient account.
- Doctor accounts are provisioned separately.
- Patient data isolation.
- Doctor access restricted to explicitly assigned patients.
- Doctors have read-only access to assigned patients' readings and reports.
- Helmet security headers, CORS configuration, request-size limits, and API rate limiting.
Glucose reading management
- Create, view, update, and delete personal glucose readings.
- Four daily time slots:
  - Morning (fasting)
  - After breakfast
  - After lunch
  - After dinner
- Reading values must be whole numbers between 40 and 600 mg/dl.
- Maximum of four readings per day.
- Only one reading per time slot per day.
- Future dates are not allowed.
- Paginated reading history with optional date filtering.
Reports and analytics
- Daily report for a selected date.
- Month-to-date report from the first day of the selected month through the selected date.
- Previous calendar-month report.
- Total readings, highest reading, lowest reading, and average glucose.
- Average rounded to one decimal place.
- Daily breakdown and charts for monthly reports.
- Empty states when no readings exist for a selected period.
Doctor API
- Doctor can list assigned patients.
- Doctor can assign an existing patient using the patient's email address.
- Doctor can remove their own patient assignments.
- Doctor can view readings for assigned patients.
- Doctor can view daily, month-to-date, and previous-month reports for assigned patients.
- Access to unassigned patients is denied.
- Doctor endpoints do not provide reading creation, update, or deletion operations.
Performance and background jobs
- Redis caching for report responses.
- Cache keys are scoped to the authenticated user.
- Report cache invalidation after successful reading mutations.
- BullMQ background worker for daily reminder processing.
- Daily reminder scheduler configured for 8:00 PM Asia/Kolkata.
- Duplicate reminder processing is prevented by a database uniqueness constraint.
- Reminder events are logged in PostgreSQL. Actual email/SMS delivery is not implemented.
Pagination
- Default page size: 10.
- Maximum page size: 50.
- Pagination metadata includes total records, total pages, current page, and page size.
Technology stack
Layer	Technology
Frontend	React 19, Vite
Routing	React Router
HTTP client	Axios
Charts	Recharts
Icons	Lucide React
Backend	Node.js, Express
Database	PostgreSQL
Authentication	JSON Web Token
Password hashing	bcryptjs
Cache	Redis, ioredis
Background jobs	BullMQ
Backend testing	Jest, Supertest
Frontend testing	Vitest, React Testing Library
Containerization	Docker, Docker Compose
Web server	Nginx


Project structure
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
Prerequisites
For local development:
- Node.js and npm
- PostgreSQL
- Redis server (optional; report caching is disabled unless configured)
For Docker deployment:
- Docker Desktop
- Docker Compose
Installation and setup
1. Clone the repository
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd sweety
Replace the placeholder with the public GitHub repository URL after publishing the project.
2. Create PostgreSQL user and databases
Open PostgreSQL using an administrator account:
psql -U postgres
Create a dedicated application user and two separate databases:
CREATE USER sweety_user WITH PASSWORD 'your_database_password';

CREATE DATABASE sweety_db OWNER sweety_user;

CREATE DATABASE sweety_test_db OWNER sweety_user;
Use your own secure password. If these databases and the user already exist, do not create them again.

Exit PostgreSQL:
\q
3. Configure the backend
From the project root:
cd server
npm install
Create your local environment file:
Copy-Item .env.example .env
Edit server/.env and configure PostgreSQL credentials and a JWT secret.

Example:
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
Use a strong, randomly generated JWT secret. Never commit .env or share real credentials.

Redis is optional for local development. When enabled, configure REDIS_ENABLED=true and REDIS_URL according to the Redis connection configuration. The report cache is designed to fall back to PostgreSQL when Redis is unavailable.
4. Initialize the database schema
From the server directory:
npm run db:init
The initialization script:
- Allows only sweety_db and sweety_test_db.
- Creates the required tables, constraints, and indexes.
- Uses safe IF NOT EXISTS statements.
- Does not drop tables or delete existing records.
Initialize the test database separately before running automated tests:
$env:DB_NAME = "sweety_test_db"
npm run db:init
Remove-Item Env:DB_NAME
The automated tests independently force their connection to sweety_test_db and verify the database name before cleaning test records.
5. Seed demo data
From the server directory, with DB_NAME=sweety_db:
npm run seed
The seed script creates or refreshes the demo account and sample glucose readings in the development database.

Demo login
Field	Value
Email	demo@sweety.com
Password	SweetyDemo@123


The seed script is restricted to sweety_db and replaces only the demo user's readings. Do not use the demo password for a production deployment.

Security notice: This is a public demonstration account for local evaluation only. Its credentials are intentionally documented and must never be reused in production. Do not store personal or sensitive health information in this account.
6. Provision a doctor account
Doctor accounts are not created through public registration. Use the dedicated provisioning script from the server directory.

Set the doctor details in the current PowerShell session and run:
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
The provisioning script is restricted to sweety_db. It creates a doctor account or promotes an existing account while preserving that account's existing password.

Do not expose doctor passwords or commit them to the repository.
7. Start the backend
From the server directory:
npm run dev
The API runs at:
http://localhost:5000
Health check:
GET http://localhost:5000/api/health
8. Configure and start the frontend
Open a second terminal:
cd client
npm install
Create the frontend environment file:
Copy-Item .env.example .env
The default frontend API URL is:
VITE_API_URL=http://localhost:5000/api
Start the frontend:
npm run dev
Open the local URL printed by Vite. It normally uses http://localhost:5173, but Vite may select another available port, such as 5174.

If Vite uses port 5174, update CLIENT_URL in server/.env to http://localhost:5174 and restart the backend so that CORS allows the frontend origin.
9. Production build
From the client directory:
npm run build
Vite generates the production build in client/dist.
Docker deployment
Sweety supports containerized deployment using Docker Compose.

The Docker Compose setup includes:
- PostgreSQL 17.
- Redis 7.
- Node.js Express backend.
- BullMQ reminder worker.
- React production build served by Nginx.
- Nginx reverse proxy for backend API requests.
- Docker health checks.
- Persistent PostgreSQL storage using a named Docker volume.
1. Configure Docker environment variables
From the project root:
Copy-Item .env.docker.example .env.docker
Edit .env.docker and replace the example values with strong, private credentials.

Example:
POSTGRES_DB=sweety_db
POSTGRES_USER=sweety_user
POSTGRES_PASSWORD=your_strong_database_password
JWT_SECRET=your_long_random_jwt_secret
Never commit .env.docker.
2. Validate Docker Compose configuration
docker compose --env-file .env.docker config --quiet
3. Build and start the containers
docker compose --env-file .env.docker up --build -d
This builds the backend and frontend images, starts PostgreSQL and Redis, initializes the database schema, and starts the application and reminder worker.
4. Check container status
docker compose --env-file .env.docker ps
Wait for the database, Redis, and backend health checks to pass. The frontend and reminder worker should also be running.
5. Open the application
http://localhost:8080
Backend health check through the Nginx proxy:
http://localhost:8080/api/health
Frontend health check:
http://localhost:8080/health
6. View container logs
docker compose --env-file .env.docker logs
To view individual services:
docker compose --env-file .env.docker logs backend
docker compose --env-file .env.docker logs database
docker compose --env-file .env.docker logs redis
docker compose --env-file .env.docker logs reminder-worker
docker compose --env-file .env.docker logs frontend
7. Stop the application
docker compose --env-file .env.docker down
The named PostgreSQL volume is retained when using this command. Do not use docker compose down -v unless you intentionally want to delete the persistent database volume.
Running automated tests
Backend tests
From the server directory:
npm test
The backend test suite uses Jest and Supertest.

The tests cover:
- Registration and login.
- Password hashing and JWT authentication.
- Input validation.
- Reading creation, retrieval, updates, and deletion.
- Duplicate time-slot and daily reading limits.
- User data isolation.
- Daily and monthly reports.
- Previous-month date selection and year boundaries.
- Security and edge cases.
- Pagination.
- Doctor role verification.
- Doctor assignment management.
- Assigned-patient data access.
- Protection against unassigned-patient access.
- Doctor read-only access.
Latest verified backend result: 70 tests passed across 4 test suites.

The tests use sweety_test_db, not the development database. Do not point the test suite at a production database.
Frontend tests
From the client directory:
npm test
Run tests in watch mode:
npm run test:watch
Frontend tests use Vitest, React Testing Library, and jsdom.

The tests cover:
- Login and registration.
- JWT token storage.
- Authentication API errors.
- Reading list loading.
- Reading creation and API payload.
- Glucose value validation.
- Reading updates.
- Reading deletion.
- Duplicate-reading API errors.
Latest verified frontend result: 10 tests passed across 2 test files.
Production build verification
From the client directory:
npm run build
The production frontend build was successfully verified.
API endpoints
Protected endpoints require an authenticated JWT Bearer token.
Authentication
Method	Endpoint	Description
POST	/api/auth/register	Register a patient account
POST	/api/auth/login	Authenticate a user
GET	/api/auth/me	Get the authenticated user's profile and role


Public registration always creates a patient. Doctor accounts must be provisioned separately.
Glucose readings
Method	Endpoint	Description
POST	/api/readings	Create a personal glucose reading
GET	/api/readings	List the authenticated user's readings
GET	/api/readings/:id	Retrieve a personal reading by ID
PUT	/api/readings/:id	Update a personal reading
DELETE	/api/readings/:id	Delete a personal reading


Reading history supports pagination:
GET /api/readings?page=1&limit=10
Optional date filtering is also supported.
Patient reports
Method	Endpoint	Description
GET	/api/reports/daily?date=YYYY-MM-DD	Generate a daily report
GET	/api/reports/month-to-date?date=YYYY-MM-DD	Generate a month-to-date report
GET	/api/reports/previous-month?date=YYYY-MM-DD	Generate the previous calendar-month report


If no date is supplied, report endpoints use the current date in the Asia/Kolkata timezone.
Doctor endpoints
All doctor endpoints require authentication and the doctor role.
Method	Endpoint	Description
GET	/api/doctor/patients	List the doctor's assigned patients
POST	/api/doctor/assignments	Assign an existing patient by email
DELETE	/api/doctor/assignments/:patientId	Remove the doctor's own assignment
GET	/api/doctor/patients/:patientId/readings	View assigned patient's readings
GET	/api/doctor/patients/:patientId/reports/daily	View assigned patient's daily report
GET	/api/doctor/patients/:patientId/reports/month-to-date	View assigned patient's month-to-date report
GET	/api/doctor/patients/:patientId/reports/previous-month	View assigned patient's previous-month report


Assignment request example:
{
  "patientEmail": "patient@example.com"
}
Doctor reading history supports pagination:
GET /api/doctor/patients/12/readings?page=1&limit=10
Doctor report endpoints accept an optional date=YYYY-MM-DD query parameter.

A doctor can access only patients assigned to that doctor. Assignment is initiated by the doctor using an existing patient's email address. The current implementation does not include a patient consent or approval workflow.

Doctor access is API-based; a separate doctor frontend dashboard is not included.
Health
Method	Endpoint	Description
GET	/api/health	Check API and database health


Validation rules and assumptions
- Dates use the YYYY-MM-DD format.
- Application date validation uses the Asia/Kolkata timezone.
- Future reading dates are rejected.
- Glucose readings are whole numbers in mg/dl.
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
- Reminder processing creates a reminder log for eligible users; no email or SMS is sent.
Security considerations
- Passwords are stored as bcrypt hashes.
- Protected API endpoints use JWT authentication.
- User roles are fetched from PostgreSQL during authentication.
- Public registration cannot grant doctor privileges.
- Doctor accounts are provisioned through a restricted script.
- Doctor patient-data queries verify assignment ownership.
- SQL queries use parameterized values.
- Helmet security headers are enabled.
- API rate limiting is configured.
- CORS is restricted to the configured frontend origin.
- Environment files and secrets must not be committed.
- The demo account is intended for evaluation, not production use.
Screenshots and demo video
Add application screenshots and a short 2-3 minute demonstration recording before submission.

Suggested screenshots:
docs/screenshots/login.png
docs/screenshots/dashboard.png
docs/screenshots/readings.png
docs/screenshots/daily-report.png
docs/screenshots/month-to-date-report.png
docs/screenshots/previous-month-report.png
Suggested recording location:
docs/demo-video-link.md
This file should contain a link to the hosted demonstration video.
Notes
Assumptions
- The application is intended for personal glucose tracking and reporting, not medical diagnosis or treatment.
- All application dates and reminder scheduling use the Asia/Kolkata timezone.
- Each patient can record a maximum of four readings per day, one for each supported time slot.
- Doctors can view only patients assigned to them. The current assignment workflow does not include patient consent approval.
- Doctor accounts are provisioned separately; public registration creates patient accounts only.
- Redis caching is optional. If Redis is unavailable, report requests continue using PostgreSQL.
- Report cache entries expire after five minutes and are invalidated after successful reading mutations.
- The daily BullMQ job runs at 8 PM Asia/Kolkata and records reminders for users with fewer than four readings. It does not send email or SMS notifications.
- Seed data and demo accounts are intended for evaluation and development only.
Improvements with More Time
- Add a patient consent and approval workflow for doctor-patient assignments.
- Integrate email, SMS, or push notifications for glucose reminders.
- Add comprehensive integration tests for Redis caching, cache invalidation, and BullMQ processing.
- Improve frontend accessibility and mobile responsiveness.
- Add monitoring, structured logging, and background-job failure alerts.
- Add deployment automation and production environment configuration.
- Improve automated frontend test coverage and resolve remaining lint warnings.
See [notes.md](docs/notes.md) for detailed implementation assumptions, permissions, and technical decisions.
Testing status
Latest verified local results:
Verification	Result
Backend test suites	4 passed
Backend tests	70 passed
Doctor API tests	16 passed
Frontend test files	2 passed
Frontend tests	10 passed
Frontend production build	Successful
Doctor API and assignment tests	Passed locally
Redis report caching	Manually verified
Report cache invalidation	Manually verified
BullMQ scheduler registration	Manually verified
Reminder duplicate prevention	Manually verified
Docker deployment before latest doctor changes	Previously healthy; rebuild and re-verification pending
