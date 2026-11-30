
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Outlet } from "react-router-dom";

import App from "../App";
import api from "../services/api";

vi.mock("../services/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("../components/Dashboard", () => ({
  DashboardLayout: () => <Outlet />,
  DashboardHome: () => <div>Dashboard test page</div>,
}));

vi.mock("../components/Readings", () => ({
  default: () => <div>Readings test page</div>,
}));

vi.mock("../components/Reports", () => ({
  default: () => <div>Reports test page</div>,
}));

describe("Sweety authentication", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    window.history.replaceState({}, "", "/");

    api.get.mockResolvedValue({
      data: {
        user: {
          id: 1,
          name: "Test User",
          email: "test@example.com",
        },
      },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("displays the login page", async () => {
    render(<App />);

    expect(
      await screen.findByRole("heading", { name: "Welcome back" })
    ).toBeInTheDocument();

    expect(screen.getByPlaceholderText("you@example.com"))
      .toBeInTheDocument();

    expect(screen.getByLabelText("Password"))
      .toBeInTheDocument();
  });

  it("logs in successfully and stores the token", async () => {
    const user = userEvent.setup();

    api.post.mockResolvedValue({
      data: {
        token: "test-jwt-token",
        user: {
          id: 1,
          name: "Test User",
          email: "test@example.com",
        },
      },
    });

    render(<App />);

    await user.type(
      screen.getByLabelText("Email address"),
      "test@example.com"
    );

    await user.type(
      screen.getByLabelText("Password"),
      "Password@123"
    );

    const form = screen.getByLabelText("Email address").closest("form");
    fireEvent.submit(form);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/auth/login", {
        email: "test@example.com",
        password: "Password@123",
      });
    });

    expect(await screen.findByText("Dashboard test page"))
      .toBeInTheDocument();

    expect(localStorage.getItem("sweety_token"))
      .toBe("test-jwt-token");
  });

  it("registers a new user successfully", async () => {
    const user = userEvent.setup();

    api.post.mockResolvedValue({
      data: {
        token: "registered-jwt-token",
        user: {
          id: 2,
          name: "New User",
          email: "new@example.com",
        },
      },
    });

    render(<App />);

    await user.click(
      screen.getByRole("button", { name: "Create account" })
    );

    await user.type(
      screen.getByLabelText("Full name"),
      "New User"
    );

    await user.type(
      screen.getByLabelText("Email address"),
      "new@example.com"
    );

    await user.type(
      screen.getByLabelText("Password"),
      "Password@123"
    );

    const form = screen.getByLabelText("Full name").closest("form");
    fireEvent.submit(form);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/auth/register", {
        name: "New User",
        email: "new@example.com",
        password: "Password@123",
      });
    });

    expect(await screen.findByText("Dashboard test page"))
      .toBeInTheDocument();

    expect(localStorage.getItem("sweety_token"))
      .toBe("registered-jwt-token");
  });

  it("shows an error when the login API rejects the credentials", async () => {
    const user = userEvent.setup();

    api.post.mockRejectedValue({
      response: {
        data: {
          message: "Invalid email or password.",
        },
      },
    });

    render(<App />);

    await user.type(
      screen.getByLabelText("Email address"),
      "wrong@example.com"
    );

    await user.type(
      screen.getByLabelText("Password"),
      "WrongPassword123"
    );

    const form = screen.getByLabelText("Email address").closest("form");
    fireEvent.submit(form);

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Invalid email or password.");
  });
});
