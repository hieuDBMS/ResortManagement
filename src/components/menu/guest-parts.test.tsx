import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  GuestContext,
  PlaceChip,
  Stepper,
} from "@/components/menu/guest-parts";
import { MENU_STRINGS } from "@/lib/menu/i18n";

function withGuest(children: ReactNode) {
  return (
    <GuestContext.Provider
      value={{
        strings: MENU_STRINGS.en,
        language: "en",
        currency: null,
        rate: null,
      }}
    >
      {children}
    </GuestContext.Provider>
  );
}

describe("Stepper (FR-Q03)", () => {
  it("shows a bin on the last plate of a line, which takes it away", () => {
    const onChange = vi.fn();
    render(
      withGuest(
        <Stepper value={1} onChange={onChange} label="Quantity" removable />,
      ),
    );

    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onChange).toHaveBeenCalledWith(0);
    expect(screen.queryByRole("button", { name: "One less" })).toBeNull();
  });

  it("shows − from two plates, and never goes under its minimum", () => {
    const { rerender } = render(
      withGuest(
        <Stepper value={2} onChange={vi.fn()} label="Quantity" removable />,
      ),
    );
    expect(screen.getByRole("button", { name: "One less" })).toBeEnabled();

    rerender(
      withGuest(
        <Stepper value={1} min={1} onChange={vi.fn()} label="Quantity" />,
      ),
    );
    expect(screen.getByRole("button", { name: "One less" })).toBeDisabled();
  });
});

describe("PlaceChip (FR-Q01)", () => {
  it("says where the order goes", () => {
    render(
      withGuest(
        <PlaceChip
          place={{ kind: "room", label: "204", ordering_open: true }}
        />,
      ),
    );
    expect(screen.getByText("Room 204")).toBeInTheDocument();
  });
});
