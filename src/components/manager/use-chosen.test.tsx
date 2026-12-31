import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import { expect, it } from "vitest";

import { useChosen } from "@/components/manager/use-chosen";

/** The end of the navigation that is under way, as Next.js would bring it. */
let arrive: (at: string) => void;

function Tabs() {
  const [current, setCurrent] = useState("/dashboard");
  const { chosen, choose } = useChosen(current);
  return ["/dashboard", "/finance/reports"].map((href) => (
    <button
      key={href}
      aria-current={href === chosen ? "page" : undefined}
      onClick={() => {
        startTransition(
          () =>
            new Promise<void>((done) => {
              arrive = (at) => {
                startTransition(() => setCurrent(at));
                done();
              };
            }),
        );
        choose(href);
      }}
    >
      {href}
    </button>
  ));
}

const marked = () => screen.getByRole("button", { current: "page" });

it("marks the tapped screen at once, long before it is there (FR-M10)", async () => {
  render(<Tabs />);
  fireEvent.click(screen.getByText("/finance/reports"));
  expect(marked()).toHaveTextContent("/finance/reports");
  await act(async () => arrive("/finance/reports"));
  expect(marked()).toHaveTextContent("/finance/reports");
});

it("goes back when the screen did not come", async () => {
  render(<Tabs />);
  fireEvent.click(screen.getByText("/finance/reports"));
  expect(marked()).toHaveTextContent("/finance/reports");
  await act(async () => arrive("/dashboard"));
  expect(marked()).toHaveTextContent("/dashboard");
});
