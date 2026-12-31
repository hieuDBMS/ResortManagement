import { afterEach, expect, it } from "vitest";

import { dialogOpen } from "@/lib/open-dialog";

afterEach(() => document.body.replaceChildren());

it("sees a dialog, but not one left open on a hidden screen", () => {
  expect(dialogOpen()).toBe(false);
  document.body.innerHTML =
    '<div role="dialog" id="left" style="display: none !important"></div>';
  expect(dialogOpen()).toBe(false);
  document.body.insertAdjacentHTML("beforeend", '<div role="dialog"></div>');
  expect(dialogOpen()).toBe(true);
  expect(dialogOpen('[role="dialog"][data-other]')).toBe(false);
});
