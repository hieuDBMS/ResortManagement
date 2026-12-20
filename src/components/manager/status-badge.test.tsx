import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EXPENSE_STATUS } from "@/lib/domain";

import { StatusBadge } from "./status-badge";

describe("StatusBadge", () => {
  it("shows the status as text, not only as a colour", () => {
    render(<StatusBadge {...EXPENSE_STATUS.draft} />);
    expect(screen.getByText("Chưa chi")).toBeInTheDocument();
  });
});
