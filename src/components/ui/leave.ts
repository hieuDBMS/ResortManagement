"use client";

import { dialogOpen } from "@/lib/open-dialog";

const CONTENT = '[data-slot="sheet-content"],[data-slot="dialog-content"]';

/** A copy that only is looked at, for the moment in which it leaves. */
function pictureOf(node: HTMLElement) {
  const copy = node.cloneNode(true) as HTMLElement;
  copy.dataset.state = "closed";
  copy.dataset.leaving = "";
  copy.inert = true;
  copy.ariaHidden = "true";
  for (const part of [copy, ...copy.querySelectorAll("[id],[name]")]) {
    part.removeAttribute("id");
    part.removeAttribute("name");
  }
  document.body.append(copy);
  // A copy starts at its top: show the lines that were on screen.
  const parts = copy.getElementsByTagName("*");
  [...node.getElementsByTagName("*")].forEach((part, index) => {
    if (part.scrollTop > 0) parts[index].scrollTop = part.scrollTop;
  });
  copy.scrollTop = node.scrollTop;
  return copy;
}

/**
 * For a sheet or dialog and the dark layer behind it. Most forms are taken off the page the moment they
 * close, so there is nothing left that could slide out: a picture of them does it (FR-M10).
 * One that is closed with `open={false}` stays until its own movement is over and needs none.
 */
function leave(node: HTMLElement) {
  if (
    !node.animate ||
    !node.isConnected ||
    node.dataset.state !== "open" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }
  const picture = pictureOf(node);
  const remove = () => picture.remove();
  // Before anything is drawn: another sheet has taken its place, which appears without moving.
  queueMicrotask(() => {
    if (dialogOpen(`:is(${CONTENT})[data-state="open"]`)) {
      remove();
    }
  });
  setTimeout(remove, 200);
}

/** The ref of a sheet, a dialog or its dark layer: it hears when that is taken off the page. */
export function leaving(node: HTMLElement | null) {
  if (node) return () => leave(node);
}
