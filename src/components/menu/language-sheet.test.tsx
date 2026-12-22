import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LanguageSheet } from "@/components/menu/language-sheet";
import { LANGUAGES } from "@/lib/menu/languages";

describe("LanguageSheet (FR-Q04)", () => {
  it("offers every language, the phone's own first, asking in it and in English", () => {
    render(<LanguageSheet guessed="ko" onChoose={vi.fn()} />);

    const sheet = screen.getByRole("dialog");
    expect(
      within(sheet).getByRole("heading", { name: /언어를 선택하세요/ }),
    ).toBeInTheDocument();
    expect(within(sheet).getByText("Choose your language")).toBeInTheDocument();
    const buttons = within(sheet).getAllByRole("button", { name: /\S/ });
    const choices = buttons.filter((b) => b.getAttribute("lang"));
    expect(choices).toHaveLength(LANGUAGES.length);
    expect(choices[0]).toHaveTextContent("한국어");
    expect(choices[0]).toHaveTextContent("Korean");
  });

  it("opens the menu in the language tapped", () => {
    const onChoose = vi.fn();
    render(<LanguageSheet guessed="en" onChoose={onChoose} />);

    fireEvent.click(screen.getByRole("button", { name: /ລາວ/ }));
    expect(onChoose).toHaveBeenCalledWith("lo");
  });

  it("keeps the phone's language when closed without a choice", () => {
    const onChoose = vi.fn();
    render(<LanguageSheet guessed="fr" onChoose={onChoose} />);

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onChoose).toHaveBeenCalledWith("fr");
  });
});
