
import { createContext, useContext, useEffect, useState } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Eye,
  EyeOff,
  HeartPulse,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
  Stethoscope,
} from "lucide-react";

import api from "./services/api";
import {
  DashboardLayout,
  DashboardHome,
} from "./components/Dashboard";
import ReadingsPage from "./components/Readings";
import Reports from "./components/Reports";
import {
  DoctorLayout,
  DoctorDashboard,
  DoctorPatientDetails,
} from "./components/DoctorPortal";
import "./App.css";

const AuthContext = createContext(null);

const useAuth = () => useContext(AuthContext);

const getHomePath = (user) => {
  return user?.role === "doctor"
    ? "/doctor/dashboard"
    : "/dashboard";
};

function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const restoreSession = async () => {
      const token = localStorage.getItem("sweety_token");

      if (!token) {
        if (active) setAuthLoading(false);
        return;
      }

      try {
        const response = await api.get("/auth/me");

        if (active) {
          setUser(response.data.user);
        }
      } catch {
        if (active) {
          localStorage.removeItem("sweety_token");
          setUser(null);
        }
      } finally {
        if (active) {
          setAuthLoading(false);
        }
      }
    };

    restoreSession();

    return () => {
      active = false;
    };
  }, []);

  const login = async (email, password) => {
    const response = await api.post("/auth/login", {
      email,
      password,
    });

    localStorage.setItem("sweety_token", response.data.token);
    setUser(response.data.user);

    return response.data;
  };

  const register = async (name, email, password) => {
    const response = await api.post("/auth/register", {
      name,
      email,
      password,
    });

    localStorage.setItem("sweety_token", response.data.token);
    setUser(response.data.user);

    return response.data;
  };

  const logout = () => {
    localStorage.removeItem("sweety_token");
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

function LoadingScreen() {
  return (
    <div className="loading-screen">
      <div className="loading-logo">
        <HeartPulse size={28} />
      </div>

      <div className="loading-spinner" />

      <p>Preparing your health dashboard...</p>
    </div>
  );
}

function ProtectedRoute({ children, allowedRole }) {
  const { user, authLoading } = useAuth();

  if (authLoading) {
    return <LoadingScreen />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const userRole = user.role || "patient";

  if (allowedRole && userRole !== allowedRole) {
    return <Navigate to={getHomePath(user)} replace />;
  }

  return children;
}

function AuthPage() {
  const [mode, setMode] = useState("login");
  const [accountType, setAccountType] = useState("patient");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { login, register, logout } = useAuth();
  const navigate = useNavigate();

  const isRegister = mode === "register";
  const isDoctor = accountType === "doctor";

  const switchMode = (nextMode) => {
    if (nextMode === "register" && isDoctor) {
      return;
    }

    setMode(nextMode);
    setError("");
    setName("");
    setEmail("");
    setPassword("");
    setShowPassword(false);
  };

  const switchAccountType = (nextType) => {
    setAccountType(nextType);

    // Doctor accounts cannot be publicly registered.
    if (nextType === "doctor") {
      setMode("login");
    }

    setError("");
    setName("");
    setEmail("");
    setPassword("");
    setShowPassword(false);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (isRegister && isDoctor) {
      setError(
        "Doctor accounts require administrator verification. Please contact the administrator."
      );
      return;
    }

    if (isRegister && !name.trim()) {
      setError("Please enter your name.");
      return;
    }

    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }

    if (!password) {
      setError("Please enter your password.");
      return;
    }

    if (isRegister && password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    setSubmitting(true);

    try {
      let authResult;

      if (isRegister) {
        authResult = await register(
          name.trim(),
          email.trim(),
          password
        );
      } else {
        authResult = await login(email.trim(), password);
      }

      const actualRole = authResult.user?.role || "patient";
      const expectedRole = accountType;

      // Never allow the selected account type to override
      // the role returned by the backend.
      if (actualRole !== expectedRole) {
        logout();

        setError(
          expectedRole === "doctor"
            ? "This account is not registered as a doctor. Please select Patient or contact the administrator."
            : "This is a doctor account. Please select Doctor to sign in."
        );

        return;
      }

      navigate(getHomePath(authResult.user), {
        replace: true,
      });
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to connect to Sweety. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-layout">
      <section className="auth-visual">
        <div className="visual-content">
          <div className="brand brand-light">
            <div className="brand-icon">
              <HeartPulse size={25} strokeWidth={2.4} />
            </div>

            <span>Sweety</span>
          </div>

          <div className="visual-message">
            <span className="eyebrow">
              <span className="eyebrow-dot" />
              YOUR HEALTH, IN YOUR HANDS
            </span>

            <h1>
              Small steps.
              <br />
              <span>Healthier days.</span>
            </h1>

            <p>
              Understand your glucose patterns, build healthy habits,
              and stay connected with your health journey.
            </p>
          </div>

          <div className="visual-stat-card">
            <div className="stat-icon">
              <Activity size={21} />
            </div>

            <div>
              <strong>Your health journey</strong>
              <span>One reading at a time</span>
            </div>

            <div className="stat-pulse">
              <Activity size={27} />
            </div>
          </div>

          <div className="visual-footer">
            <ShieldCheck size={16} />
            <span>Your personal health data stays private.</span>
          </div>
        </div>

        <div className="visual-orb visual-orb-one" />
        <div className="visual-orb visual-orb-two" />
        <div className="visual-grid" />
      </section>

      <section className="auth-panel">
        <div className="auth-panel-inner">
          <div className="mobile-brand brand">
            <div className="brand-icon">
              <HeartPulse size={23} />
            </div>

            <span>Sweety</span>
          </div>

          <div className="auth-heading">
            <span className="auth-kicker">
              {isRegister ? "GET STARTED" : "WELCOME BACK"}
            </span>

            <h2>
              {isRegister
                ? "Create your account"
                : isDoctor
                  ? "Doctor sign in"
                  : "Welcome back"}
            </h2>

            <p>
              {isRegister
                ? "Create a patient account to start tracking your glucose."
                : isDoctor
                  ? "Sign in to access your assigned patients and their reports."
                  : "Sign in to continue your health journey."}
            </p>
          </div>

          {/* Account type selector */}
          <div className="account-type-section">
            <label className="account-type-label">
              I am using Sweety as
            </label>

            <div className="account-type-options">
              <button
                type="button"
                className={`account-type-card ${
                  !isDoctor ? "selected" : ""
                }`}
                onClick={() => switchAccountType("patient")}
                aria-pressed={!isDoctor}
              >
                <UserRound size={21} />

                <span>Patient</span>

                <small>Track my glucose</small>
              </button>

              <button
                type="button"
                className={`account-type-card ${
                  isDoctor ? "selected" : ""
                }`}
                onClick={() => switchAccountType("doctor")}
                aria-pressed={isDoctor}
              >
                <Stethoscope size={21} />

                <span>Doctor</span>

                <small>Review patient records</small>
              </button>
            </div>
          </div>

          <div className="auth-tabs">
            <button
              type="button"
              className={!isRegister ? "active" : ""}
              onClick={() => switchMode("login")}
            >
              Sign in
            </button>

            <button
  type="button"
  className={isRegister ? "active" : ""}
  onClick={() => switchMode("register")}
  disabled={isDoctor}
  title={
    isDoctor
      ? "Doctor accounts require administrator provisioning"
      : "Create a patient account"
  }
>
  Create account
</button>
          </div>

          {isDoctor && (
            <div className="doctor-registration-note">
              <ShieldCheck size={18} />

              <p>
                Doctor accounts are created and verified by the
                administrator. Contact your administrator if you
                need doctor access.
              </p>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit}>
            {isRegister && (
              <div className="form-field">
                <label htmlFor="name">Full name</label>

                <div className="input-wrap">
                  <UserRound size={18} />

                  <input
                    id="name"
                    type="text"
                    placeholder="Enter your full name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={100}
                    autoComplete="name"
                    required
                  />
                </div>
              </div>
            )}

            <div className="form-field">
              <label htmlFor="email">Email address</label>

              <div className="input-wrap">
                <Mail size={18} />

                <input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  maxLength={255}
                  autoComplete="email"
                  required
                />
              </div>
            </div>

            <div className="form-field">
              <div className="label-row">
                <label htmlFor="password">Password</label>

                {!isRegister && (
                  <span className="password-hint">
                    Your account password
                  </span>
                )}
              </div>

              <div className="input-wrap">
                <LockKeyhole size={18} />

                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder={
                    isRegister
                      ? "At least 8 characters"
                      : "Enter your password"
                  }
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={isRegister ? 8 : undefined}
                  maxLength={72}
                  autoComplete={
                    isRegister ? "new-password" : "current-password"
                  }
                  required
                />

                <button
                  type="button"
                  className="password-toggle"
                  onClick={() =>
                    setShowPassword((visible) => !visible)
                  }
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>

              {isRegister && (
                <span className="field-hint">
                  Use between 8 and 72 characters.
                </span>
              )}
            </div>

            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="primary-button"
              disabled={submitting}
            >
              {submitting
                ? "Please wait..."
                : isRegister
                  ? "Create patient account"
                  : isDoctor
                    ? "Sign in as doctor"
                    : "Sign in"}

              {!submitting && <ArrowRight size={18} />}
            </button>
          </form>

          <div className="auth-divider">
            <span />
            <p>SECURE HEALTH TRACKING</p>
            <span />
          </div>

          <div className="security-note">
            <ShieldCheck size={17} />

            <span>
              Your information is protected with secure authentication.
            </span>
          </div>

          <p className="auth-bottom">
            By continuing, you agree to use Sweety for personal
            glucose tracking. Sweety is not a substitute for
            professional medical advice.
          </p>
        </div>
      </section>
    </main>
  );
}

function PatientAuthenticatedLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <DashboardLayout
      user={user}
      onLogout={handleLogout}
    />
  );
}

function DoctorAuthenticatedLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <DoctorLayout
      user={user}
      onLogout={handleLogout}
    />
  );
}

function AppRoutes() {
  const { user, authLoading } = useAuth();

  if (authLoading) {
    return <LoadingScreen />;
  }

  const homePath = getHomePath(user);

  return (
    <Routes>
      <Route
        path="/"
        element={
          <Navigate
            to={user ? homePath : "/login"}
            replace
          />
        }
      />

      <Route
        path="/login"
        element={
          user ? (
            <Navigate to={homePath} replace />
          ) : (
            <AuthPage />
          )
        }
      />

      <Route
        path="/register"
        element={
          user ? (
            <Navigate to={homePath} replace />
          ) : (
            <AuthPage />
          )
        }
      />

      <Route
        element={
          <ProtectedRoute allowedRole="patient">
            <PatientAuthenticatedLayout />
          </ProtectedRoute>
        }
      >
        <Route
          path="/dashboard"
          element={<DashboardHome />}
        />

        <Route
          path="/readings"
          element={<ReadingsPage />}
        />

        <Route
          path="/reports"
          element={<Reports />}
        />
      </Route>

      <Route
        element={
          <ProtectedRoute allowedRole="doctor">
            <DoctorAuthenticatedLayout />
          </ProtectedRoute>
        }
      >
        <Route
          path="/doctor/dashboard"
          element={<DoctorDashboard />}
        />

        <Route
          path="/doctor/patients/:patientId"
          element={<DoctorPatientDetails />}
        />
      </Route>

      <Route
        path="*"
        element={
          <Navigate
            to={user ? homePath : "/login"}
            replace
          />
        }
      />
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
