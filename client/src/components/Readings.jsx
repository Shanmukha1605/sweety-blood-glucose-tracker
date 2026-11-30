
import { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Edit2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { useOutletContext } from "react-router-dom";

import api from "../services/api";
import "./Dashboard.css";

const SLOTS = [
  { value: "morning", label: "Morning (Fasting)" },
  { value: "after_breakfast", label: "After breakfast" },
  { value: "after_lunch", label: "After lunch" },
  { value: "after_dinner", label: "After dinner" },
];

const SLOT_LABELS = Object.fromEntries(
  SLOTS.map((slot) => [slot.value, slot.label])
);

const getTodayDate = () => {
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

const formatDate = (dateString) => {
  if (!dateString) return "—";

  const [year, month, day] = String(dateString)
    .slice(0, 10)
    .split("-")
    .map(Number);

  return new Date(year, month - 1, day).toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
};

const createEmptyForm = () => ({
  reading_date: getTodayDate(),
  time_slot: "morning",
  value: "",
});

export default function ReadingsPage() {
  useOutletContext();

  const [readings, setReadings] = useState([]);

  const [pagination, setPagination] = useState({
    total: 0,
    totalPages: 1,
    currentPage: 1,
    limit: 10,
  });

  const [page, setPage] = useState(1);
  const [form, setForm] = useState(createEmptyForm);
  const [editingId, setEditingId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Fetch readings for the current page.
  const fetchReadings = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/readings", {
        params: {
          page,
          limit: 10,
        },
      });

      const data = response.data;

      setReadings(
        Array.isArray(data.readings) ? data.readings : []
      );

      setPagination(
        data.pagination || {
          total: 0,
          totalPages: 1,
          currentPage: page,
          limit: 10,
        }
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load your readings."
      );
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    fetchReadings();
  }, [fetchReadings]);

  const resetForm = () => {
    setForm(createEmptyForm());
    setEditingId(null);
  };

  // Handle form input changes.
  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // Validate before sending the request.
  const validateForm = () => {
    if (
      form.value === "" ||
      form.value === null
    ) {
      return "Please enter a glucose value.";
    }

    const numericValue = Number(form.value);

    if (
      !Number.isInteger(numericValue) ||
      numericValue < 40 ||
      numericValue > 600
    ) {
      return "Value must be between 40 and 600 mg/dl.";
    }

    if (!form.reading_date) {
      return "Please select a date.";
    }

    if (form.reading_date > getTodayDate()) {
      return "Date cannot be in the future.";
    }

    if (!SLOT_LABELS[form.time_slot]) {
      return "Please select a valid reading slot.";
    }

    return "";
  };

  // Create or update a reading.
  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    // Important: backend expects time_slot, not slot.
    const payload = {
      reading_date: form.reading_date,
      time_slot: form.time_slot,
      value: Number(form.value),
    };

    setSaving(true);

    try {
      if (editingId) {
        await api.put(
          `/readings/${editingId}`,
          payload
        );

        setSuccess("Reading updated successfully.");
        resetForm();

        await fetchReadings();
      } else {
        await api.post("/readings", payload);

        setSuccess("Reading added successfully.");

        resetForm();

        // New readings appear at the beginning.
        if (page !== 1) {
          setPage(1);
        } else {
          await fetchReadings();
        }
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to save the reading."
      );
    } finally {
      setSaving(false);
    }
  };

  // Load an existing reading into the form.
  const handleEdit = (reading) => {
    setError("");
    setSuccess("");

    setEditingId(reading.id);

    setForm({
      reading_date: String(
        reading.reading_date
      ).slice(0, 10),

      time_slot: reading.time_slot,

      value: String(reading.value),
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // Delete a reading.
  const handleDelete = async (reading) => {
    const slotLabel =
      SLOT_LABELS[reading.time_slot] ||
      reading.time_slot;

    const confirmed = window.confirm(
      `Are you sure you want to delete the ${slotLabel} reading for ${formatDate(reading.reading_date)}?`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setDeletingId(reading.id);

    try {
      await api.delete(`/readings/${reading.id}`);

      setSuccess("Reading deleted successfully.");

      const remainingOnPage = readings.length - 1;

      if (remainingOnPage === 0 && page > 1) {
        setPage((previous) => previous - 1);
      } else {
        await fetchReadings();
      }

      if (editingId === reading.id) {
        resetForm();
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to delete the reading."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleCancelEdit = () => {
    resetForm();
    setError("");
    setSuccess("");
  };

  const firstRecord =
    pagination.total === 0
      ? 0
      : (page - 1) * pagination.limit + 1;

  const lastRecord = Math.min(
    page * pagination.limit,
    pagination.total
  );

  return (
    <section className="gd-dashboard">
      {/* Page heading */}
      <div className="gd-reading-page-heading">
        <div>
          <p className="gd-eyebrow">
            GLUCOSE MANAGEMENT
          </p>

          <h1>My Readings</h1>

          <p className="gd-subtitle">
            Add, update, and manage your daily blood glucose records.
          </p>
        </div>

        <div className="gd-reading-total">
          <Droplets size={20} />

          <div>
            <strong>{pagination.total}</strong>
            <span>Total readings</span>
          </div>
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div
          className="gd-alert gd-alert-error"
          role="alert"
        >
          <X size={17} />
          <span>{error}</span>
        </div>
      )}

      {/* Success message */}
      {success && (
        <div
          className="gd-alert gd-alert-success"
          role="status"
        >
          <CheckCircle2 size={17} />
          <span>{success}</span>
        </div>
      )}

      <div className="gd-reading-page-grid">
        {/* Add / Edit form */}
        <div className="gd-card gd-reading-form-card">
          <div className="gd-card-heading">
            <div>
              <span className="gd-card-icon">
                {editingId ? (
                  <Edit2 size={19} />
                ) : (
                  <Plus size={19} />
                )}
              </span>

              <div>
                <h2>
                  {editingId
                    ? "Edit Reading"
                    : "Add New Reading"}
                </h2>

                <p>
                  {editingId
                    ? "Update your selected glucose record."
                    : "Record your blood glucose level."}
                </p>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="gd-reading-form"
          >
            <label htmlFor="reading-date">
              Reading date
            </label>

            <div className="gd-input-wrapper">
              <CalendarDays size={17} />

              <input
                id="reading-date"
                type="date"
                name="reading_date"
                value={form.reading_date}
                max={getTodayDate()}
                onChange={handleChange}
                required
              />
            </div>

            <label htmlFor="reading-slot">
              Reading slot
            </label>

            <select
              id="reading-slot"
              name="time_slot"
              value={form.time_slot}
              onChange={handleChange}
              required
            >
              {SLOTS.map((slot) => (
                <option
                  key={slot.value}
                  value={slot.value}
                >
                  {slot.label}
                </option>
              ))}
            </select>

            <label htmlFor="reading-value">
              Glucose value (mg/dl)
            </label>

            <div className="gd-input-wrapper">
              <Droplets size={17} />

              <input
                id="reading-value"
                type="number"
                name="value"
                min="40"
                max="600"
                step="1"
                placeholder="Enter value (40–600)"
                value={form.value}
                onChange={handleChange}
                required
              />
            </div>

            <p className="gd-form-hint">
              Enter a whole number between 40 and 600 mg/dl.
            </p>

            <div className="gd-form-actions">
              <button
                type="submit"
                className="gd-primary-button"
                disabled={saving}
              >
                {saving ? (
                  <RefreshCw
                    size={16}
                    className="gd-spin"
                  />
                ) : editingId ? (
                  <CheckCircle2 size={16} />
                ) : (
                  <Plus size={16} />
                )}

                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update Reading"
                    : "Add Reading"}
              </button>

              {editingId && (
                <button
                  type="button"
                  className="gd-secondary-button"
                  onClick={handleCancelEdit}
                  disabled={saving}
                >
                  <X size={16} />
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Reading history */}
        <div className="gd-card gd-reading-history-card">
          <div className="gd-card-heading">
            <div>
              <span className="gd-card-icon">
                <Droplets size={19} />
              </span>

              <div>
                <h2>Reading History</h2>
                <p>Your recorded blood glucose levels.</p>
              </div>
            </div>

            <button
              type="button"
              className="gd-icon-button"
              onClick={fetchReadings}
              disabled={loading}
              title="Refresh readings"
              aria-label="Refresh readings"
            >
              <RefreshCw
                size={16}
                className={loading ? "gd-spin" : ""}
              />
            </button>
          </div>

          {loading ? (
            <div className="gd-empty-state">
              <RefreshCw
                size={22}
                className="gd-spin"
              />
              <p>Loading readings...</p>
            </div>
          ) : readings.length === 0 ? (
            <div className="gd-empty-state">
              <Droplets size={28} />
              <h3>No readings found</h3>
              <p>
                Add your first glucose reading using the form.
              </p>
            </div>
          ) : (
            <>
              <div className="gd-reading-list">
                {readings.map((reading) => (
                  <div
                    className="gd-reading-item"
                    key={reading.id}
                  >
                    <div className="gd-reading-item-main">
                      <div className="gd-reading-item-icon">
                        <Droplets size={18} />
                      </div>

                      <div className="gd-reading-item-details">
                        <strong>
                          {SLOT_LABELS[reading.time_slot] ||
                            reading.time_slot}
                        </strong>

                        <span>
                          {formatDate(reading.reading_date)}
                        </span>
                      </div>
                    </div>

                    <div className="gd-reading-item-value">
                      <strong>{reading.value}</strong>
                      <span>mg/dl</span>
                    </div>

                    <div className="gd-reading-item-actions">
                      <button
                        type="button"
                        className="gd-icon-button"
                        onClick={() => handleEdit(reading)}
                        title="Edit reading"
                        aria-label="Edit reading"
                      >
                        <Edit2 size={15} />
                      </button>

                      <button
                        type="button"
                        className="gd-icon-button gd-delete-button"
                        onClick={() => handleDelete(reading)}
                        disabled={deletingId === reading.id}
                        title="Delete reading"
                        aria-label="Delete reading"
                      >
                        {deletingId === reading.id ? (
                          <RefreshCw
                            size={15}
                            className="gd-spin"
                          />
                        ) : (
                          <Trash2 size={15} />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination */}
              <div className="gd-pagination">
                <span className="gd-pagination-info">
                  Showing {firstRecord}–{lastRecord} of{" "}
                  {pagination.total}
                </span>

                <div className="gd-pagination-controls">
                  <button
                    type="button"
                    className="gd-page-button"
                    onClick={() =>
                      setPage((previous) =>
                        Math.max(1, previous - 1)
                      )
                    }
                    disabled={page <= 1 || loading}
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={16} />
                  </button>

                  <span className="gd-page-number">
                    {page} /{" "}
                    {Math.max(1, pagination.totalPages)}
                  </span>

                  <button
                    type="button"
                    className="gd-page-button"
                    onClick={() =>
                      setPage((previous) =>
                        Math.min(
                          pagination.totalPages,
                          previous + 1
                        )
                      )
                    }
                    disabled={
                      page >= pagination.totalPages ||
                      loading
                    }
                    aria-label="Next page"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
