# Sweety â€“ Assumptions and Implementation Notes

## 1. Date and Time Handling
- The application uses the Asia/Kolkata timezone for date-related validation and reporting.
- Users cannot create readings for future dates.
- Reading dates are stored and handled as calendar dates (`YYYY-MM-DD`).

## 2. Glucose Reading Validation
- Glucose values must be whole numbers between 40 and 600 mg/dl, inclusive.
- Each day supports four reading slots:
  - Morning (fasting)
  - After breakfast
  - After lunch
  - After dinner
- A user can create only one reading per slot per day.
- A maximum of four readings is allowed per user per day.
- Required-field and validation errors are returned with clear messages.

## 3. User Data Isolation and Authentication
- Each reading belongs to the authenticated user.
- Users can view, create, update, and delete only their own readings.
- Authentication uses JSON Web Tokens (JWT).
- Passwords are hashed using bcrypt and are never stored as plain text.
- Database queries for user-owned readings are scoped to the authenticated user's ID.

## 4. Reports and Calculations
- Daily report: includes readings for the selected date.
- Month-to-date report: includes readings from the first day of the selected month through the selected date.
- Previous-month report: includes readings from the first through the last calendar day of the previous month.
- Highest and lowest values are calculated from the readings in the selected period.
- Average glucose is rounded to one decimal place.
- The total reading count represents the number of readings in the selected period.
- Empty reporting periods are handled without treating missing readings as zero.

## 5. Reading History Pagination
- Reading history is paginated.
- Default page size is 10 readings.
- The maximum permitted page size is 50 readings.
- Pagination metadata includes total records, total pages, current page, and page size.
- An optional date filter can be used with the paginated endpoint.

## 6. Database and Seed Data
- PostgreSQL is used as the relational database.
- Database schema initialization is handled by the database initialization script.
- A separate test database is used for automated backend tests.
- The seed script creates a demo account and sample glucose readings.
- Seed data is synthetic and is intended only for development and evaluation.
- The seed script is restricted to the development database to avoid modifying other databases.

## 7. Automated Testing
- Backend tests use Jest and Supertest.
- Frontend tests use Vitest and React Testing Library.
- Backend tests cover API behavior, validation, authentication, security, and pagination.
- Frontend tests cover authentication and reading-management interactions.
- The production frontend is built using Vite.

## 8. Docker Deployment
- Docker Compose runs the PostgreSQL database, Node.js backend, and React frontend.
- The frontend is served through Nginx.
- Nginx proxies API requests to the backend.
- PostgreSQL data is stored in a named Docker volume so it persists when containers are recreated.
- Local environment files containing credentials and secrets must not be committed to version control.

## 9. Security and Operational Decisions
- JWT secrets and database credentials are provided through environment variables.
- Helmet is used for HTTP security headers.
- CORS is configured for the frontend.
- API rate limiting is enabled.
- Request body size is limited.
- Database access uses parameterized queries.
- The application includes a health endpoint that checks database connectivity.

## 10. Scope and Limitations
- The application is a personal glucose-recording and reporting tool.
- It is not a medical diagnosis or treatment system.
- Glucose readings and reports should not be interpreted as a substitute for professional medical advice.
