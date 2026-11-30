
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  CalendarDays,
  CalendarRange,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Droplets,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import api from "../services/api";
import "./Reports.css";

const REPORT_TYPES = [
  { value: "daily", label: "Daily", icon: CalendarDays },
  { value: "month-to-date", label: "Month to date", icon: CalendarRange },
  { value: "previous-month", label: "Previous month", icon: BarChart3 },
];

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

  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const SLOT_LABELS = {
  morning: "Morning (fasting)",
  after_breakfast: "After breakfast",
  after_lunch: "After lunch",
  after_dinner: "After dinner",
};

const EMPTY_SUMMARY = {
  count: 0,
  highest: null,
  lowest: null,
  average: null,
};

function SummaryCards({ summary }) {
  const cards = [
    {
      label: "Total readings",
      value: summary.count ?? 0,
      suffix: "",
      icon: Activity,
      style: "report-icon-green",
    },
    {
      label: "Average glucose",
      value:
        summary.average === null || summary.average === undefined
          ? "—"
          : Number(summary.average).toFixed(1),
      suffix:
        summary.average === null || summary.average === undefined
          ? ""
          : "mg/dl",
      icon: Droplets,
      style: "report-icon-teal",
    },
    {
      label: "Highest reading",
      value: summary.highest ?? "—",
      suffix: summary.highest === null ? "" : "mg/dl",
      icon: TrendingUp,
      style: "report-icon-orange",
    },
    {
      label: "Lowest reading",
      value: summary.lowest ?? "—",
      suffix: summary.lowest === null ? "" : "mg/dl",
      icon: TrendingDown,
      style: "report-icon-blue",
    },
  ];

  return (
    <div className="report-stat-grid">
      {cards.map((card) => {
        const Icon = card.icon;

        return (
          <article className="report-stat-card" key={card.label}>
            <div className="report-stat-top">
              <span>{card.label}</span>
              <span className={`report-stat-icon ${card.style}`}>
                <Icon size={19} />
              </span>
            </div>

            <div className="report-stat-value">
              <strong>{card.value}</strong>
              {card.suffix && <small>{card.suffix}</small>}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function DailyReadingsTable({ readings }) {
  if (!readings.length) return null;

  return (
    <div className="report-table-wrapper">
      <table className="report-table">
        <thead>
          <tr>
            <th>Time slot</th>
            <th>Glucose value</th>
            <th>Date</th>
          </tr>
        </thead>

        <tbody>
          {readings.map((reading) => (
            <tr key={reading.id}>
              <td>
                <div className="report-slot-cell">
                  <span className="report-slot-icon">
                    <Droplets size={16} />
                  </span>
                  {SLOT_LABELS[reading.time_slot] || reading.time_slot}
                </div>
              </td>

              <td>
                <strong className="report-value">{reading.value}</strong>
                <span className="report-unit"> mg/dl</span>
              </td>

              <td>{formatDate(reading.reading_date)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReportChart({ reportType, report }) {
  if (reportType === "daily") {
    const chartData = (report.readings || []).map((reading) => ({
      slot:
        reading.time_slot === "morning"
          ? "Morning"
          : reading.time_slot === "after_breakfast"
            ? "After breakfast"
            : reading.time_slot === "after_lunch"
              ? "After lunch"
              : "After dinner",
      value: reading.value,
    }));

    if (!chartData.length) return null;

    return (
      <div className="report-chart">
        <div className="report-chart-heading">
          <div>
            <h3>Daily glucose readings</h3>
            <p>Glucose values across your recorded time slots</p>
          </div>
        </div>

        <div className="report-chart-area">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 12, right: 12, left: -14, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="slot"
                tick={{ fontSize: 11, fill: "#71818a" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#71818a" }}
                axisLine={false}
                tickLine={false}
                domain={[0, "auto"]}
              />
              <Tooltip
                formatter={(value) => [`${value} mg/dl`, "Glucose"]}
                contentStyle={{
                  borderRadius: 10,
                  border: "1px solid #e7eeeb",
                  fontSize: 12,
                }}
              />
              <Bar
                dataKey="value"
                name="Glucose"
                fill="#159b88"
                radius={[7, 7, 0, 0]}
                maxBarSize={65}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  }

  const chartData = (report.daily_breakdown || []).map((item) => ({
    date: formatDate(item.reading_date).replace(/\s\d{4}$/, ""),
    average: Number(item.average),
    highest: Number(item.highest),
    lowest: Number(item.lowest),
  }));

  if (!chartData.length) return null;

  return (
    <div className="report-chart">
      <div className="report-chart-heading">
        <div>
          <h3>Glucose trend</h3>
          <p>Daily average, highest and lowest readings in mg/dl</p>
        </div>
      </div>

      <div className="report-chart-area report-line-chart">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{ top: 12, right: 15, left: -14, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 10, fill: "#71818a" }}
              axisLine={false}
              tickLine={false}
              minTickGap={12}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "#71818a" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(value) => [`${value} mg/dl`]}
              contentStyle={{
                borderRadius: 10,
                border: "1px solid #e7eeeb",
                fontSize: 12,
              }}
            />
            <Legend wrapperStyle={{ fontSize: 11, paddingTop: 12 }} />

            <Line
              type="monotone"
              dataKey="average"
              name="Average"
              stroke="#159b88"
              strokeWidth={3}
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
            />

            <Line
              type="monotone"
              dataKey="highest"
              name="Highest"
              stroke="#e39a43"
              strokeWidth={2}
              dot={{ r: 3 }}
            />

            <Line
              type="monotone"
              dataKey="lowest"
              name="Lowest"
              stroke="#5798c2"
              strokeWidth={2}
              dot={{ r: 3 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function Reports() {
  const today = getToday();

  const [reportType, setReportType] = useState("daily");
  const [selectedDate, setSelectedDate] = useState(today);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      let response;

      if (reportType === "daily") {
        response = await api.get("/reports/daily", {
          params: { date: selectedDate },
        });
      } else if (reportType === "month-to-date") {
        response = await api.get("/reports/month-to-date", {
          params: { date: selectedDate },
        });
      } else {
        // Previous month is calculated from the selected date.
        response = await api.get("/reports/previous-month", {
          params: { date: selectedDate },
        });
      }

      setReport(response.data);
    } catch (requestError) {
      setReport(null);
      setError(
        requestError.response?.data?.message ||
          "Unable to load this report. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [reportType, selectedDate]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const periodLabel = () => {
    if (!report) return "";

    if (reportType === "daily") {
      return formatDate(report.date);
    }

    if (report.period) {
      return `${formatDate(report.period.start_date)} – ${formatDate(
        report.period.end_date
      )}`;
    }

    return "";
  };

  const handleReportTypeChange = (type) => {
    setReportType(type);
    setError("");
  };

  return (
    <section className="reports-section" id="reports">
      <div className="reports-title-row">
        <div>
          <span className="gd-eyebrow">INSIGHTS & ANALYTICS</span>
          <h2>Glucose reports</h2>
          <p>Review your glucose readings over different time periods.</p>
        </div>
      </div>

      <div className="reports-panel">
        <div className="reports-controls">
          <div
            className="report-tabs"
            role="tablist"
            aria-label="Report period"
          >
            {REPORT_TYPES.map((type) => {
              const Icon = type.icon;

              return (
                <button
                  key={type.value}
                  type="button"
                  role="tab"
                  aria-selected={reportType === type.value}
                  className={reportType === type.value ? "active" : ""}
                  onClick={() => handleReportTypeChange(type.value)}
                >
                  <Icon size={16} />
                  {type.label}
                </button>
              );
            })}
          </div>

          {/* Date picker is available for all report types. */}
          <div className="report-date-picker">
            <CalendarDays size={17} />

            <input
              type="date"
              value={selectedDate}
              max={today}
              onChange={(event) => {
                if (event.target.value) {
                  setSelectedDate(event.target.value);
                }
              }}
              aria-label="Report date"
            />
          </div>
        </div>

        {error && (
          <div className="report-error" role="alert">
            {error}
            <button type="button" onClick={loadReport}>
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="report-loading">
            <RefreshCw size={22} className="report-spinner" />
            <p>Generating your report...</p>
          </div>
        ) : report ? (
          <>
            <div className="report-period-heading">
              <div>
                <span>REPORT PERIOD</span>
                <h3>{periodLabel()}</h3>
              </div>

              <button
                type="button"
                className="report-refresh"
                onClick={loadReport}
                disabled={loading}
              >
                <RefreshCw size={15} />
                Refresh
              </button>
            </div>

            <SummaryCards summary={report.summary || EMPTY_SUMMARY} />

            {report.empty ? (
              <div className="report-empty">
                <div className="report-empty-icon">
                  <Droplets size={25} />
                </div>
                <h3>No readings found</h3>
                <p>
                  There are no glucose readings for this report period.
                  Add readings from your dashboard to see your trends here.
                </p>
              </div>
            ) : (
              <>
                <ReportChart reportType={reportType} report={report} />

                {reportType === "daily" && (
                  <div className="report-detail-section">
                    <div className="report-detail-heading">
                      <div>
                        <h3>Reading details</h3>
                        <p>Individual readings for the selected date</p>
                      </div>
                      <span>{report.readings?.length || 0} records</span>
                    </div>

                    <DailyReadingsTable readings={report.readings || []} />
                  </div>
                )}

                {reportType !== "daily" && (
                  <div className="report-detail-section">
                    <div className="report-detail-heading">
                      <div>
                        <h3>Daily breakdown</h3>
                        <p>
                          Daily statistics for each date in this period
                        </p>
                      </div>
                      <span>
                        {report.daily_breakdown?.length || 0} days
                      </span>
                    </div>

                    <div className="report-table-wrapper">
                      <table className="report-table">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Readings</th>
                            <th>Average</th>
                            <th>Highest</th>
                            <th>Lowest</th>
                          </tr>
                        </thead>

                        <tbody>
                          {(report.daily_breakdown || []).map((day) => (
                            <tr
                              key={String(day.reading_date).slice(0, 10)}
                            >
                              <td>{formatDate(day.reading_date)}</td>
                              <td>{day.count}</td>
                              <td>
                                <strong className="report-value">
                                  {Number(day.average).toFixed(1)}
                                </strong>
                                <span className="report-unit"> mg/dl</span>
                              </td>
                              <td>{day.highest} mg/dl</td>
                              <td>{day.lowest} mg/dl</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        ) : (
          <div className="report-empty">
            <h3>Report unavailable</h3>
            <p>Try refreshing the report.</p>
          </div>
        )}
      </div>

      <p className="reports-disclaimer">
        These reports summarize recorded measurements. They are intended
        for tracking and do not provide medical diagnosis or treatment advice.
      </p>
    </section>
  );
}

export default Reports;
