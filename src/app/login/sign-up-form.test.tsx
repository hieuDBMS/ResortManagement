import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SignUpForm } from "@/app/login/sign-up-form";

vi.mock("@/app/login/actions", () => ({ signUp: vi.fn() }));

describe("SignUpForm (FR-A08)", () => {
  it("lets staff pick only the three fixed roles", () => {
    render(<SignUpForm />);

    const select = screen.getByLabelText("Vai trò");
    const options = within(select)
      .getAllByRole("option")
      .map((option) => option.textContent);

    expect(options).toEqual(["Quản lý", "Lễ tân", "Buồng phòng"]);
    expect(select).toHaveValue("receptionist");
  });

  it("asks for email and the password twice", () => {
    render(<SignUpForm />);

    expect(screen.getByLabelText("Email")).toBeRequired();
    expect(screen.getByLabelText("Mật khẩu")).toHaveAttribute(
      "type",
      "password",
    );
    expect(screen.getByLabelText("Nhập lại mật khẩu")).toBeRequired();
    expect(screen.getByRole("button", { name: "Đăng ký" })).toBeEnabled();
  });
});
