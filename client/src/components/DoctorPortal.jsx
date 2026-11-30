
import { useCallback, useEffect, useState } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useParams,
} from "react-router-dom";
import {
  Activity,
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Users,
  UserRound,
  X,
} from "lucide-react";

import api from "../services/api";
import "./DoctorPortal.css";
import "./DoctorLayout.css";

const getToday = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const formatDate = (date) => {
  if (!date) return "—";

  const parsed = new Date(`${date}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) return date;

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const formatSlot = (slot) => {
  const labels = {
    morning: "Morning (fasting)",
    after_breakfast: "After breakfast",
    after_lunch: "After lunch",
    after_dinner: "After dinner",
  };

  return labels[slot] || slot || "—";
};

const displayMetric = (value) => {
  if (value === null || value === undefined) return "—";
  return value;
};

export function DoctorLayout({ user, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="doctor-app">
      <aside className={`doctor-sidebar ${menuOpen ? "open" : ""}`}>
        <div className="doctor-brand">
          <div className="doctor-brand-icon">
            <HeartPulse size={24} />
          </div>

          <div>
            <strong>Sweety</strong>
            <span>DOCTOR PORTAL</span>
          </div>

          <button
            type="button"
            className="doctor-mobile-close"
            onClick={closeMenu}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        <div className="doctor-sidebar-section">
          <span className="doctor-nav-label">WORKSPACE</span>

          <NavLink
            to="/doctor/dashboard"
            onClick={closeMenu}
            className={({ isActive }) =>
              `doctor-nav-link ${isActive ? "active" : ""}`
            }
          >
            <LayoutDashboard size={19} />
            <span>Dashboard</span>
          </NavLink>
        </div>

        <div className="doctor-sidebar-note">
          <ShieldCheck size={18} />
          <div>
            <strong>Patient privacy</strong>
            <p>
              You can view readings only for patients assigned
              to your account.
            </p>
          </div>
        </div>

        <div className="doctor-sidebar-bottom">
          <div className="doctor-user-avatar">
            <Stethoscope size={19} />
          </div>

          <div className="doctor-user-info">
            <strong>{user?.name || "Doctor"}</strong>
            <span>{user?.email || ""}</span>
          </div>

          <button
            type="button"
            className="doctor-logout-icon"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      {menuOpen && (
        <button
          type="button"
          className="doctor-sidebar-overlay"
          onClick={closeMenu}
          aria-label="Close navigation overlay"
        />
      )}

      <main className="doctor-main">
        <header className="doctor-topbar">
          <button
            type="button"
            className="doctor-menu-button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open navigation"
          >
            <Menu size={21} />
          </button>

          <div className="doctor-topbar-title">
            <span>HEALTH MANAGEMENT</span>
            <strong>Doctor workspace</strong>
          </div>

          <div className="doctor-topbar-profile">
            <div className="doctor-topbar-avatar">
              <Stethoscope size={17} />
            </div>

            <div>
              <strong>{user?.name || "Doctor"}</strong>
              <span>Doctor account</span>
            </div>
          </div>
        </header>

        <div className="doctor-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

export function DoctorDashboard() {
  const [patients, setPatients] = useState([]);
  const [patientEmail, setPatientEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [assigning, setAssigning] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadPatients = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/doctor/patients");
      setPatients(response.data.patients || []);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to load assigned patients."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  const handleAssignPatient = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    const normalizedEmail = patientEmail.trim().toLowerCase();

    if (!normalizedEmail) {
      setError("Please enter the patient's email address.");
      return;
    }

    setAssigning(true);

    try {
      const response = await api.post("/doctor/assignments", {
        patientEmail: normalizedEmail,
      });

      setSuccess(
        response.data.message || "Patient assigned successfully."
      );

      setPatientEmail("");
      await loadPatients();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to assign this patient."
      );
    } finally {
      setAssigning(false);
    }
  };

  return (
    <div className="doctor-dashboard">
      <section className="doctor-welcome">
        <div>
          <span className="doctor-eyebrow">
            <Activity size={15} />
            DOCTOR OVERVIEW
          </span>

          <h1>Welcome to your workspace</h1>

          <p>
            Manage your assigned patients and review their
            glucose-tracking information.
          </p>
        </div>

        <div className="doctor-welcome-icon">
          <Stethoscope size={34} />
        </div>
      </section>

      <section className="doctor-stats-grid">
        <article className="doctor-stat-card">
          <div className="doctor-stat-icon">
            <Users size={21} />
          </div>

          <div>
            <span>Assigned patients</span>
            <strong>{loading ? "—" : patients.length}</strong>
            <small>Patients linked to your account</small>
          </div>
        </article>

        <article className="doctor-stat-card">
          <div className="doctor-stat-icon doctor-stat-icon-green">
            <ShieldCheck size={21} />
          </div>

          <div>
            <span>Access level</span>
            <strong className="doctor-access-value">Read-only</strong>
            <small>Patient readings and reports</small>
          </div>
        </article>
      </section>

      <section className="doctor-panel doctor-assign-panel">
        <div className="doctor-panel-heading">
          <div>
            <span className="doctor-panel-kicker">PATIENT MANAGEMENT</span>
            <h2>Assign a patient</h2>
            <p>
              Enter the email address of an existing Sweety
              patient account.
            </p>
          </div>

          <div className="doctor-panel-heading-icon">
            <Plus size={21} />
          </div>
        </div>

        <form
          className="doctor-assign-form"
          onSubmit={handleAssignPatient}
        >
          <div className="doctor-form-field">
            <label htmlFor="patient-email">Patient email address</label>

            <input
              id="patient-email"
              type="email"
              placeholder="patient@example.com"
              value={patientEmail}
              onChange={(event) => setPatientEmail(event.target.value)}
              maxLength={255}
              required
            />
          </div>

          <button
            type="submit"
            className="doctor-primary-button"
            disabled={assigning}
          >
            {assigning ? (
              <>
                <RefreshCw size={17} className="doctor-spin" />
                Assigning...
              </>
            ) : (
              <>
                <Plus size={17} />
                Assign patient
              </>
            )}
          </button>
        </form>

        {error && (
          <div className="doctor-alert doctor-alert-error" role="alert">
            {error}
          </div>
        )}

        {success && (
          <div className="doctor-alert doctor-alert-success" role="status">
            {success}
          </div>
        )}
      </section>

      <section className="doctor-panel doctor-patients-panel">
        <div className="doctor-panel-heading doctor-patients-heading">
          <div>
            <span className="doctor-panel-kicker">YOUR PATIENTS</span>
            <h2>Assigned patients</h2>
            <p>
              Select a patient to view their readings and reports.
            </p>
          </div>

          <button
            type="button"
            className="doctor-refresh-button"
            onClick={loadPatients}
            disabled={loading}
            aria-label="Refresh patients"
            title="Refresh patients"
          >
            <RefreshCw
              size={17}
              className={loading ? "doctor-spin" : ""}
            />
          </button>
        </div>

        {loading ? (
          <div className="doctor-empty-state">
            <div className="doctor-loading-spinner" />
            <p>Loading your patients...</p>
          </div>
        ) : patients.length === 0 ? (
          <div className="doctor-empty-state">
            <div className="doctor-empty-icon">
              <Users size={27} />
            </div>

            <h3>No patients assigned yet</h3>

            <p>
              Use the assignment form above to link an existing
              patient account to your doctor account.
            </p>
          </div>
        ) : (
          <div className="doctor-patient-list">
            {patients.map((patient) => (
              <Link
                className="doctor-patient-row doctor-patient-link"
                key={patient.id}
                to={`/doctor/patients/${patient.id}`}
              >
                <div className="doctor-patient-avatar">
                  <UserRound size={21} />
                </div>

                <div className="doctor-patient-details">
                  <strong>{patient.name}</strong>
                  <span>{patient.email}</span>
                </div>

                <span className="doctor-patient-status">
                  <span />
                  Assigned
                </span>

                <ChevronRight
                  className="doctor-patient-chevron"
                  size={18}
                />
              </Link>
            ))}
          </div>
        )}
      </section>

      <footer className="doctor-footer">
        <ShieldCheck size={15} />
        Patient information is restricted to your assigned accounts.
      </footer>
    </div>
  );
}

export function DoctorPatientDetails() {
  const { patientId } = useParams();

  const [patient, setPatient] = useState(null);
  const [patientLoading, setPatientLoading] = useState(true);

  const [readings, setReadings] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    totalPages: 0,
    currentPage: 1,
    limit: 10,
  });
  const [page, setPage] = useState(1);
  const [readingsLoading, setReadingsLoading] = useState(true);
  const [readingsError, setReadingsError] = useState("");

  const [reportType, setReportType] = useState("daily");
  const [selectedDate, setSelectedDate] = useState(getToday);
  const [report, setReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState("");

  const [activeSection, setActiveSection] = useState("readings");

  useEffect(() => {
    let active = true;

    const loadPatient = async () => {
      setPatientLoading(true);

      try {
        const response = await api.get("/doctor/patients");
        const assignedPatients = response.data.patients || [];

        const foundPatient = assignedPatients.find(
          (item) => String(item.id) === String(patientId)
        );

        if (active) {
          setPatient(foundPatient || null);
        }
      } catch {
        if (active) {
          setPatient(null);
        }
      } finally {
        if (active) {
          setPatientLoading(false);
        }
      }
    };

    loadPatient();

    return () => {
      active = false;
    };
  }, [patientId]);

  const loadReadings = useCallback(async () => {
    setReadingsLoading(true);
    setReadingsError("");

    try {
      const response = await api.get(
        `/doctor/patients/${patientId}/readings`,
        {
          params: {
            page,
            limit: 10,
          },
        }
      );

      setReadings(response.data.readings || []);
      setPagination(
        response.data.pagination || {
          total: response.data.count || 0,
          totalPages: 1,
          currentPage: page,
          limit: 10,
        }
      );
    } catch (requestError) {
      setReadings([]);
      setReadingsError(
        requestError.response?.data?.message ||
          "Unable to load patient readings."
      );
    } finally {
      setReadingsLoading(false);
    }
  }, [patientId, page]);

  useEffect(() => {
    loadReadings();
  }, [loadReadings]);

  const loadReport = useCallback(async () => {
    if (!selectedDate) {
      setReportError("Please select a report date.");
      return;
    }

    setReportLoading(true);
    setReportError("");
    setReport(null);

    const endpoints = {
      daily: "daily",
      month_to_date: "month-to-date",
      previous_month: "previous-month",
    };

    try {
      const response = await api.get(
        `/doctor/patients/${patientId}/reports/${endpoints[reportType]}`,
        {
          params: {
            date: selectedDate,
          },
        }
      );

      setReport(response.data);
    } catch (requestError) {
      setReportError(
        requestError.response?.data?.message ||
          "Unable to generate this patient report."
      );
    } finally {
      setReportLoading(false);
    }
  }, [patientId, reportType, selectedDate]);

  useEffect(() => {
    if (activeSection === "reports") {
      loadReport();
    }
  }, [activeSection, loadReport]);

  const handleReportTypeChange = (nextType) => {
    setReportType(nextType);
  };

  const totalPages = Math.max(1, pagination.totalPages || 1);

  if (patientLoading) {
    return (
      <div className="doctor-panel doctor-detail-loading">
        <div className="doctor-loading-spinner" />
        <p>Loading patient details...</p>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="doctor-panel doctor-detail-error">
        <div className="doctor-empty-icon">
          <Users size={27} />
        </div>

        <h2>Patient not available</h2>

        <p>
          This patient could not be found in your assigned patient list.
          They may have been unassigned or you may not have access.
        </p>

        <Link
          to="/doctor/dashboard"
          className="doctor-back-button"
        >
          <ArrowLeft size={16} />
          Back to dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="doctor-dashboard doctor-patient-details-page">
      <Link
        to="/doctor/dashboard"
        className="doctor-back-link"
      >
        <ArrowLeft size={16} />
        Back to patients
      </Link>

      <section className="doctor-welcome doctor-patient-welcome">
        <div>
          <span className="doctor-eyebrow">
            <Users size={15} />
            PATIENT RECORD
          </span>

          <h1>{patient.name}</h1>

          <p>{patient.email}</p>
        </div>

        <div className="doctor-welcome-icon">
          <UserRound size={34} />
        </div>
      </section>

      <div className="doctor-patient-tabs">
        <button
          type="button"
          className={activeSection === "readings" ? "active" : ""}
          onClick={() => setActiveSection("readings")}
        >
          <Activity size={17} />
          Glucose readings
        </button>

        <button
          type="button"
          className={activeSection === "reports" ? "active" : ""}
          onClick={() => setActiveSection("reports")}
        >
          <CalendarDays size={17} />
          Reports
        </button>
      </div>

      {activeSection === "readings" && (
        <section className="doctor-panel">
          <div className="doctor-panel-heading doctor-patients-heading">
            <div>
              <span className="doctor-panel-kicker">READING HISTORY</span>
              <h2>Glucose readings</h2>
              <p>
                {pagination.total} reading(s) recorded by this patient.
              </p>
            </div>

            <button
              type="button"
              className="doctor-refresh-button"
              onClick={loadReadings}
              disabled={readingsLoading}
              aria-label="Refresh readings"
              title="Refresh readings"
            >
              <RefreshCw
                size={17}
                className={readingsLoading ? "doctor-spin" : ""}
              />
            </button>
          </div>

          {readingsError && (
            <div className="doctor-alert doctor-alert-error" role="alert">
              {readingsError}
            </div>
          )}

          {readingsLoading ? (
            <div className="doctor-empty-state">
              <div className="doctor-loading-spinner" />
              <p>Loading glucose readings...</p>
            </div>
          ) : readings.length === 0 ? (
            <div className="doctor-empty-state">
              <div className="doctor-empty-icon">
                <Activity size={27} />
              </div>

              <h3>No readings found</h3>
              <p>This patient has not recorded any glucose readings.</p>
            </div>
          ) : (
            <>
              <div className="doctor-table-wrap">
                <table className="doctor-readings-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Time slot</th>
                      <th>Glucose value</th>
                    </tr>
                  </thead>

                  <tbody>
                    {readings.map((reading) => (
                      <tr key={reading.id}>
                        <td>{formatDate(reading.reading_date)}</td>
                        <td>{formatSlot(reading.time_slot)}</td>
                        <td>
                          <strong className="doctor-glucose-value">
                            {reading.value} mg/dl
                          </strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="doctor-pagination">
                <span>
                  Page {pagination.currentPage || page} of {totalPages}
                  {" Â· "}
                  {pagination.total} total readings
                </span>

                <div>
                  <button
                    type="button"
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    disabled={page <= 1 || readingsLoading}
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={17} />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setPage((current) =>
                        Math.min(totalPages, current + 1)
                      )
                    }
                    disabled={page >= totalPages || readingsLoading}
                    aria-label="Next page"
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {activeSection === "reports" && (
        <section className="doctor-panel doctor-report-panel">
          <div className="doctor-panel-heading">
            <div>
              <span className="doctor-panel-kicker">GLUCOSE ANALYTICS</span>
              <h2>Patient reports</h2>
              <p>
                Review glucose summaries for the selected reporting period.
              </p>
            </div>

            <div className="doctor-panel-heading-icon">
              <CalendarDays size={21} />
            </div>
          </div>

          <div className="doctor-report-controls">
            <div className="doctor-form-field">
              <label htmlFor="doctor-report-date">Reference date</label>

              <input
                id="doctor-report-date"
                type="date"
                value={selectedDate}
                max={getToday()}
                onChange={(event) => setSelectedDate(event.target.value)}
              />
            </div>

            <div className="doctor-form-field">
              <label htmlFor="doctor-report-type">Report period</label>

              <select
                id="doctor-report-type"
                value={reportType}
                onChange={(event) =>
                  handleReportTypeChange(event.target.value)
                }
              >
                <option value="daily">Daily</option>
                <option value="month_to_date">Month to date</option>
                <option value="previous_month">Previous month</option>
              </select>
            </div>

            <button
              type="button"
              className="doctor-primary-button"
              onClick={loadReport}
              disabled={reportLoading || !selectedDate}
            >
              {reportLoading ? (
                <>
                  <RefreshCw size={17} className="doctor-spin" />
                  Loading...
                </>
              ) : (
                <>
                  <Activity size={17} />
                  Generate report
                </>
              )}
            </button>
          </div>

          {reportError && (
            <div className="doctor-alert doctor-alert-error" role="alert">
              {reportError}
            </div>
          )}

          {reportLoading ? (
            <div className="doctor-empty-state">
              <div className="doctor-loading-spinner" />
              <p>Generating patient report...</p>
            </div>
          ) : report ? (
            <>
              <div className="doctor-report-period">
                <CalendarDays size={16} />

                {report.period ? (
                  <span>
                    {formatDate(report.period.start_date)} –{" "}
                    {formatDate(report.period.end_date)}
                  </span>
                ) : (
                  <span>Report date: {formatDate(report.date)}</span>
                )}
              </div>

              <div className="doctor-report-stats">
                <article>
                  <span>Total readings</span>
                  <strong>{displayMetric(report.summary?.count)}</strong>
                </article>

                <article>
                  <span>Highest</span>
                  <strong>
                    {displayMetric(report.summary?.highest)}
                    {report.summary?.highest != null && (
                      <small> mg/dl</small>
                    )}
                  </strong>
                </article>

                <article>
                  <span>Lowest</span>
                  <strong>
                    {displayMetric(report.summary?.lowest)}
                    {report.summary?.lowest != null && (
                      <small> mg/dl</small>
                    )}
                  </strong>
                </article>

                <article>
                  <span>Average</span>
                  <strong>
                    {displayMetric(report.summary?.average)}
                    {report.summary?.average != null && (
                      <small> mg/dl</small>
                    )}
                  </strong>
                </article>
              </div>

              {reportType === "daily" && (
                <div className="doctor-report-readings">
                  <h3>Readings for this day</h3>

                  {!report.readings?.length ? (
                    <p className="doctor-report-empty">
                      No readings were recorded on this date.
                    </p>
                  ) : (
                    <div className="doctor-table-wrap">
                      <table className="doctor-readings-table">
                        <thead>
                          <tr>
                            <th>Time slot</th>
                            <th>Glucose value</th>
                          </tr>
                        </thead>

                        <tbody>
                          {report.readings.map((reading) => (
                            <tr key={reading.id}>
                              <td>{formatSlot(reading.time_slot)}</td>
                              <td>
                                <strong className="doctor-glucose-value">
                                  {reading.value} mg/dl
                                </strong>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {reportType !== "daily" && (
                <div className="doctor-report-readings">
                  <h3>Daily breakdown</h3>

                  {!report.daily_breakdown?.length ? (
                    <p className="doctor-report-empty">
                      No readings were recorded during this period.
                    </p>
                  ) : (
                    <div className="doctor-table-wrap">
                      <table className="doctor-readings-table">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Readings</th>
                            <th>Highest</th>
                            <th>Lowest</th>
                            <th>Average</th>
                          </tr>
                        </thead>

                        <tbody>
                          {report.daily_breakdown.map((item, index) => (
                            <tr key={item.date || item.reading_date || index}>
                              <td>
                                {formatDate(item.date || item.reading_date)}
                              </td>
                              <td>{displayMetric(item.count)}</td>
                              <td>{displayMetric(item.highest)}</td>
                              <td>{displayMetric(item.lowest)}</td>
                              <td>{displayMetric(item.average)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="doctor-empty-state">
              <div className="doctor-empty-icon">
                <CalendarDays size={27} />
              </div>

              <h3>Select a report period</h3>
              <p>
                Choose a date and report type, then generate the report.
              </p>
            </div>
          )}
        </section>
      )}

      <footer className="doctor-footer">
        <ShieldCheck size={15} />
        Reports are read-only and limited to this assigned patient.
      </footer>
    </div>
  );
}