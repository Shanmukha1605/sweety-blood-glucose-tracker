
-- Sweety Blood Glucose Tracker
-- Safe, repeatable database schema initialization.
-- Existing user and glucose data is preserved.

CREATE TABLE IF NOT EXISTS users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'patient',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_user_name
        CHECK (LENGTH(TRIM(name)) > 0),

    CONSTRAINT chk_user_role
        CHECK (role IN ('patient', 'doctor'))
);

-- Upgrade existing databases safely.
ALTER TABLE users
ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'patient';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_user_role'
          AND conrelid = 'users'::regclass
    ) THEN
        ALTER TABLE users
        ADD CONSTRAINT chk_user_role
        CHECK (role IN ('patient', 'doctor'));
    END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique
    ON users (LOWER(email));


CREATE TABLE IF NOT EXISTS glucose_readings (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    reading_date DATE NOT NULL,
    time_slot VARCHAR(30) NOT NULL,
    value INTEGER NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_glucose_value
        CHECK (value BETWEEN 40 AND 600),

    CONSTRAINT chk_reading_slot
        CHECK (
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
    ON glucose_readings (user_id, reading_date);


CREATE TABLE IF NOT EXISTS reminder_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    reminder_date DATE NOT NULL,
    reading_count SMALLINT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_reminder_reading_count
        CHECK (reading_count BETWEEN 0 AND 3),

    CONSTRAINT uq_reminder_user_date
        UNIQUE (user_id, reminder_date)
);

CREATE INDEX IF NOT EXISTS idx_reminder_logs_date
    ON reminder_logs (reminder_date);


-- A doctor can view only patients explicitly assigned to them.
CREATE TABLE IF NOT EXISTS doctor_patient_assignments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    doctor_id BIGINT NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    patient_id BIGINT NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_doctor_patient
        UNIQUE (doctor_id, patient_id),

    CONSTRAINT chk_doctor_patient_distinct
        CHECK (doctor_id <> patient_id)
);

CREATE INDEX IF NOT EXISTS idx_doctor_assignments_patient
    ON doctor_patient_assignments (patient_id);

CREATE INDEX IF NOT EXISTS idx_doctor_assignments_doctor
    ON doctor_patient_assignments (doctor_id);
