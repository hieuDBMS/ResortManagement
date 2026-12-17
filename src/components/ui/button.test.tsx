import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Button } from "./button";

describe("Button", () => {
  it("renders its label", () => {
    render(<Button>Book now</Button>);
    expect(
      screen.getByRole("button", { name: "Book now" }),
    ).toBeInTheDocument();
  });

  it("applies the variant classes", () => {
    render(<Button variant="outline">Cancel</Button>);
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveClass(
      "border",
    );
  });
});
