import { act, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { useBackLayers } from "@/lib/back";

/** A screen with layers; `stays` is a layer that does not close, such as one being sent. */
function Layers({ stays = false }: { stays?: boolean }) {
  const [depth, setDepth] = useState(0);
  useBackLayers(depth, () => {
    if (!stays) setDepth((n) => n - 1);
  });
  return (
    <>
      <output>{depth}</output>
      <button onClick={() => setDepth((n) => n + 1)}>open</button>
      <button onClick={() => setDepth((n) => n - 1)}>close</button>
      <button onClick={() => setDepth(0)}>close all</button>
    </>
  );
}

const depth = () => Number(screen.getByRole("status").textContent);
const press = (name: string) =>
  act(async () => screen.getByRole("button", { name }).click());
/** The browser goes back a moment later, as a real one does. */
const settled = () =>
  act(async () => new Promise((resolve) => setTimeout(resolve, 60)));

afterEach(settled);

describe("useBackLayers", () => {
  it("closes the top layer first and leaves the page alone", async () => {
    window.history.pushState({ at: "menu" }, "");
    render(<Layers />);
    await press("open");
    await press("open");
    window.history.back();
    await waitFor(() => expect(depth()).toBe(1));
    window.history.back();
    await waitFor(() => expect(depth()).toBe(0));
    expect(window.history.state).toEqual({ at: "menu" });
  });

  it("takes the step out of the history when a layer is closed on the screen", async () => {
    window.history.pushState({ at: "menu" }, "");
    render(<Layers />);
    await press("open");
    await press("open");
    expect(window.history.state).toBeNull();
    await press("close all");
    await waitFor(() => expect(window.history.state).toEqual({ at: "menu" }));
    await settled();
    // Its own step back closed nothing more.
    expect(depth()).toBe(0);
    await press("open");
    window.history.back();
    await waitFor(() => expect(depth()).toBe(0));
  });

  it("asks again for a layer that stayed open", async () => {
    window.history.pushState({ at: "menu" }, "");
    render(<Layers stays />);
    await press("open");
    window.history.back();
    await settled();
    expect(depth()).toBe(1);
    // Still over the menu: the next "back" is not the way out either.
    expect(window.history.state).toBeNull();
  });
});
