
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  CalendarDays,
  ClipboardList,
  Droplets,
  HeartPulse,
  LogOut,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  NavLink,
  Outlet,
  useOutletContext,
} from "react-router-dom";

import api from "../services/api";
import "./Dashboard.css";

const EMPTY_SUMMARY = {
  count: 0,
  highest: null,
  lowest: null,
  average: null,
};

const getToday = () => {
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

const formatDate = (date) => {
  if (!date) return "—";

  const [year, month, day] = String(date)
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

const SLOT_LABELS = {
  morning: "Morning (fasting)",
  after_breakfast: "After breakfast",
  after_lunch: "After lunch",
  after_dinner: "After dinner",
};

export function DashboardLayout({ user, onLogout }) {
  const firstName =
    user?.name?.trim().split(/\s+/)[0] || "there";

  return (
    <main className="glucose-dashboard">
      <header className="gd-header">
        <NavLink className="gd-brand" to="/dashboard">
          <span className="gd-brand-icon">
            <HeartPulse size={24} />
          </span>
          <span>Sweety</span>
        </NavLink>

        <nav className="gd-navigation" aria-label="Main navigation">
          <NavLink
            to="/dashboard"
            end
            className={({ isActive }) =>
              isActive ? "gd-nav-link active" : "gd-nav-link"
            }
          >
            <Activity size={16} />
            Dashboard
          </NavLink>

          <NavLink
            to="/readings"
            className={({ isActive }) =>
              isActive ? "gd-nav-link active" : "gd-nav-link"
            }
          >
            <ClipboardList size={16} />
            Readings
          </NavLink>

          <NavLink
            to="/reports"
            className={({ isActive }) =>
              isActive ? "gd-nav-link active" : "gd-nav-link"
            }
          >
            <BarChart3 size={16} />
            Reports
          </NavLink>
        </nav>

        <div className="gd-user-area">
          <div className="gd-avatar">
            {user?.name?.charAt(0)?.toUpperCase() || "U"}
          </div>

          <div className="gd-user-details">
            <strong>{user?.name}</strong>
            <span>{user?.email}</span>
          </div>

          <button
            className="gd-logout"
            type="button"
            onClick={onLogout}
          >
            <LogOut size={16} />
            <span>Log out</span>
          </button>
        </div>
      </header>

      <div className="gd-main">
        <Outlet context={{ user, firstName }} />

        <div className="gd-privacy-note">
          <ShieldCheck size={17} />
          <span>
            Your readings are private and visible only to your
            account. Sweety is a tracking tool, not a substitute
            for medical advice.
          </span>
        </div>
      </div>

      <footer className="gd-footer">
        <span>Sweety · Blood Glucose Tracker</span>
        <span>Take care of your health, one day at a time.</span>
      </footer>
    </main>
  );
}

export function DashboardHome() {
  const today = getToday();
  const { firstName } = useOutletContext();

  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [recentReadings, setRecentReadings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [reportResponse, readingsResponse] = await Promise.all([
        api.get("/reports/daily", {
          params: { date: today },
        }),
        api.get("/readings", {
          params: { page: 1, limit: 5 },
        }),
      ]);

      setSummary(
        reportResponse.data.summary || EMPTY_SUMMARY
      );

      setRecentReadings(
        readingsResponse.data.readings || []
      );
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to load your dashboard. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const cards = [
    {
      label: "Today's readings",
      value: summary.count ?? 0,
      suffix: "out of 4 slots",
      icon: Activity,
      className: "gd-stat-primary",
    },
    {
      label: "Average glucose",
      value:
        summary.average === null
          ? "—"
          : Number(summary.average).toFixed(1),
      suffix: "mg/dl",
      icon: Droplets,
      className: "",
    },
    {
      label: "Highest reading",
      value: summary.highest ?? "—",
      suffix: "mg/dl",
      icon: TrendingUp,
      className: "",
      iconClass: "gd-icon-orange",
    },
    {
      label: "Lowest reading",
      value: summary.lowest ?? "—",
      suffix: "mg/dl",
      icon: TrendingDown,
      className: "",
      iconClass: "gd-icon-blue",
    },
  ];

  return (
    <>
      <section className="gd-welcome">
        <div>
          <span className="gd-eyebrow">
            YOUR PERSONAL HEALTH SPACE
          </span>

          <h1>
            Hello, {firstName} <span>👋</span>
          </h1>

          <p>
            Here's a quick overview of your glucose tracking
            for today.
          </p>
        </div>

        <div className="gd-date-control">
          <CalendarDays size={18} />
          <strong>{formatDate(today)}</strong>
        </div>
      </section>

      {error && (
        <div className="gd-alert gd-alert-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={loadDashboard}>
            Retry
          </button>
        </div>
      )}

      <section className="gd-summary-section">
        <div className="gd-section-heading">
          <div>
            <span className="gd-eyebrow">YOUR OVERVIEW</span>
            <h2>Today's summary</h2>
            <p>{formatDate(today)}</p>
          </div>

          <button
            className="gd-refresh"
            type="button"
            onClick={loadDashboard}
            disabled={loading}
          >
            <RefreshCw
              size={16}
              className={loading ? "gd-spinning" : ""}
            />
            Refresh
          </button>
        </div>

        <div className="gd-stat-grid">
          {cards.map((card) => {
            const Icon = card.icon;

            return (
              <article
                className={`gd-stat-card ${card.className}`}
                key={card.label}
              >
                <div className="gd-stat-top">
                  <span>{card.label}</span>
                  <span
                    className={`gd-stat-icon ${
                      card.iconClass || ""
                    }`}
                  >
                    <Icon size={20} />
                  </span>
                </div>

                <strong>
                  {loading ? "—" : card.value}
                </strong>

                <small>{card.suffix}</small>
              </article>
            );
          })}
        </div>
      </section>

      <section className="gd-panel gd-dashboard-recent">
        <div className="gd-panel-heading gd-history-heading">
          <div>
            <span className="gd-eyebrow">LATEST ACTIVITY</span>
            <h2>Recent readings</h2>
            <p>Your five most recent glucose records</p>
          </div>

          <span className="gd-history-count">
            {recentReadings.length}
          </span>
        </div>

        {loading ? (
          <div className="gd-empty-state">
            <RefreshCw
              size={22}
              className="gd-spinning"
            />
            <p>Loading recent readings...</p>
          </div>
        ) : recentReadings.length === 0 ? (
          <div className="gd-empty-state">
            <div className="gd-empty-icon">
              <Droplets size={24} />
            </div>
            <h3>No readings recorded yet</h3>
            <p>
              Open the Readings page to add your first glucose
              measurement.
            </p>
          </div>
        ) : (
          <div className="gd-reading-list">
            {recentReadings.map((reading) => (
              <div className="gd-reading-row" key={reading.id}>
                <div className="gd-reading-symbol">
                  <Droplets size={18} />
                </div>

                <div className="gd-reading-info">
                  <strong>
                    {SLOT_LABELS[reading.time_slot] ||
                      reading.time_slot}
                  </strong>
                  <span>
                    {formatDate(reading.reading_date)}
                  </span>
                </div>

                <div className="gd-reading-value">
                  <strong>{reading.value}</strong>
                  <span>mg/dl</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

export default DashboardHome;
