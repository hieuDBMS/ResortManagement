import { render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useSettle } from "@/components/manager/use-settle";

const animate = vi.fn();
let lessMotion = false;

beforeEach(() => {
  lessMotion = false;
  Element.prototype.animate = animate;
  vi.stubGlobal("matchMedia", () => ({ matches: lessMotion }));
});
afterEach(() => {
  animate.mockReset();
  delete (Element.prototype as Partial<Element>).animate;
  vi.unstubAllGlobals();
});

function Figure({ text }: { text: string }) {
  const box = useRef<HTMLParagraphElement>(null);
  useSettle(box, text);
  return <p ref={box}>{text}</p>;
}

it("moves figures that changed, never the first ones", () => {
  const { rerender } = render(<Figure text="1.000" />);
  rerender(<Figure text="1.000" />);
  expect(animate).not.toHaveBeenCalled();
  rerender(<Figure text="2.000" />);
  expect(animate).toHaveBeenCalledOnce();
});

it("keeps still for who asked the device for less motion", () => {
  lessMotion = true;
  const { rerender } = render(<Figure text="1.000" />);
  rerender(<Figure text="2.000" />);
  expect(animate).not.toHaveBeenCalled();
});
