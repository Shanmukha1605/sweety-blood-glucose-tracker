
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";

import ReadingsPage from "../components/Readings";
import api from "../services/api";

vi.mock("../services/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

const sampleReading = {
  id: 101,
  reading_date: "2026-11-29",
  time_slot: "morning",
  value: 110,
};

const pagination = {
  total: 1,
  totalPages: 1,
  currentPage: 1,
  limit: 10,
};

function renderReadingsPage() {
  return render(
    <MemoryRouter initialEntries={["/readings"]}>
      <Routes>
        <Route path="/" element={<Outlet />}>
          <Route path="readings" element={<ReadingsPage />} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe("Glucose readings", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    api.get.mockResolvedValue({
      data: {
        readings: [sampleReading],
        pagination,
      },
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("loads and displays existing readings", async () => {
    renderReadingsPage();

    expect(
      await screen.findByText("Morning (Fasting)")
    ).toBeInTheDocument();

    expect(screen.getByText("110")).toBeInTheDocument();

    expect(api.get).toHaveBeenCalledWith("/readings", {
      params: {
        page: 1,
        limit: 10,
      },
    });
  });

  it("creates a reading using the backend time_slot field", async () => {
    const user = userEvent.setup();

    api.post.mockResolvedValue({
      data: {
        reading: sampleReading,
      },
    });

    renderReadingsPage();

    await screen.findByText("Morning (Fasting)");

    await user.selectOptions(
      screen.getByLabelText("Reading slot"),
      "after_lunch"
    );

    await user.clear(screen.getByLabelText("Glucose value (mg/dl)"));

    await user.type(
      screen.getByLabelText("Glucose value (mg/dl)"),
      "145"
    );

    await user.click(
      screen.getByRole("button", { name: "Add Reading" })
    );

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/readings",
        expect.objectContaining({
          reading_date: expect.any(String),
          time_slot: "after_lunch",
          value: 145,
        })
      );
    });

    expect(await screen.findByRole("status"))
      .toHaveTextContent("Reading added successfully.");
  });

  it("rejects a glucose value below 40 mg/dl", async () => {
    const user = userEvent.setup();

    renderReadingsPage();

    await screen.findByText("Morning (Fasting)");

    const valueInput = screen.getByLabelText("Glucose value (mg/dl)");

    await user.clear(valueInput);
    await user.type(valueInput, "39");

    fireEvent.submit(valueInput.closest("form"));

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Value must be between 40 and 600 mg/dl.");

    expect(api.post).not.toHaveBeenCalled();
  });

  it("edits an existing reading", async () => {
    const user = userEvent.setup();

    api.put.mockResolvedValue({
      data: {
        reading: {
          ...sampleReading,
          value: 125,
        },
      },
    });

    renderReadingsPage();

    await screen.findByText("Morning (Fasting)");

    await user.click(
      screen.getByRole("button", { name: "Edit reading" })
    );

    expect(
      screen.getByRole("heading", { name: "Edit Reading" })
    ).toBeInTheDocument();

    const valueInput = screen.getByLabelText("Glucose value (mg/dl)");

    await user.clear(valueInput);
    await user.type(valueInput, "125");

    await user.click(
      screen.getByRole("button", { name: "Update Reading" })
    );

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith(
        "/readings/101",
        expect.objectContaining({
          time_slot: "morning",
          value: 125,
        })
      );
    });

    expect(await screen.findByRole("status"))
      .toHaveTextContent("Reading updated successfully.");
  });

  it("deletes a reading after confirmation", async () => {
    const user = userEvent.setup();

    vi.spyOn(window, "confirm").mockReturnValue(true);

    api.delete.mockResolvedValue({
      data: {
        message: "Reading deleted successfully.",
      },
    });

    api.get
      .mockResolvedValueOnce({
        data: {
          readings: [sampleReading],
          pagination,
        },
      })
      .mockResolvedValueOnce({
        data: {
          readings: [],
          pagination: {
            ...pagination,
            total: 0,
          },
        },
      });

    renderReadingsPage();

    await screen.findByText("Morning (Fasting)");

    await user.click(
      screen.getByRole("button", { name: "Delete reading" })
    );

    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith("/readings/101");
    });

    expect(window.confirm).toHaveBeenCalled();

    expect(await screen.findByRole("status"))
      .toHaveTextContent("Reading deleted successfully.");
  });

  it("displays backend errors when creating a duplicate reading", async () => {
    const user = userEvent.setup();

    api.post.mockRejectedValue({
      response: {
        data: {
          message: "You already have an After lunch reading for this date.",
        },
      },
    });

    renderReadingsPage();

    await screen.findByText("Morning (Fasting)");

    await user.selectOptions(
      screen.getByLabelText("Reading slot"),
      "after_lunch"
    );

    await user.clear(screen.getByLabelText("Glucose value (mg/dl)"));

    await user.type(
      screen.getByLabelText("Glucose value (mg/dl)"),
      "145"
    );

    await user.click(
      screen.getByRole("button", { name: "Add Reading" })
    );

    expect(await screen.findByRole("alert"))
      .toHaveTextContent(
        "You already have an After lunch reading for this date."
      );
  });
});
