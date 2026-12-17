import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ROOM_STATUS } from "@/lib/domain";

import { StatusBadge } from "./status-badge";

describe("StatusBadge", () => {
  it("shows the status as text, not only as a colour", () => {
    render(<StatusBadge {...ROOM_STATUS.cleaning} />);
    expect(screen.getByText("Đang dọn")).toBeInTheDocument();
  });
});
