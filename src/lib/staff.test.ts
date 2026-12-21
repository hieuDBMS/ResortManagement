import { describe, expect, it } from "vitest";

import {
  accountStatus,
  canUseConsole,
  isStaffRole,
  loginEmail,
  loginName,
  parseNewStaff,
  parseStaffSignUp,
} from "@/lib/staff";

function form(values: Record<string, string>) {
  const data = new FormData();
  Object.entries(values).forEach(([key, value]) => data.set(key, value));
  return data;
}

const valid = {
  full_name: " Trần Thu Hà ",
  email: " Ha.Tran@Resort.vn ",
  phone: "0905 123 456",
  role: "receptionist",
  password: "matkhau123",
};

describe("parseNewStaff", () => {
  it("returns trimmed data with a lower-case email", () => {
    expect(parseNewStaff(form(valid))).toEqual({
      data: {
        full_name: "Trần Thu Hà",
        email: "ha.tran@resort.vn",
        phone: "0905 123 456",
        role: "receptionist",
        password: "matkhau123",
      },
    });
  });

  it("reports every invalid field", () => {
    const result = parseNewStaff(
      form({ full_name: "", email: "abc", role: "guest", password: "123" }),
    );
    expect(result.errors).toEqual({
      full_name: expect.any(String),
      email: expect.any(String),
      role: expect.any(String),
      password: expect.stringContaining("8"),
    });
  });

  it("allows an empty phone number", () => {
    expect(parseNewStaff(form({ ...valid, phone: "" })).data?.phone).toBe("");
  });
});

describe("sign-in names (FR-A10)", () => {
  it("turns a name into the address of its account, and back", () => {
    expect(loginEmail(" DungHoa ")).toBe("dunghoa@resort.internal");
    expect(loginName("dunghoa@resort.internal")).toBe("dunghoa");
    expect(loginEmail(" Ha@Resort.vn ")).toBe("ha@resort.vn");
    expect(loginName("ha@resort.vn")).toBe("ha@resort.vn");
  });

  it("can be given by a manager, but signing up needs an email", () => {
    const named = { ...valid, email: "dunghoa", role: "director" };
    expect(parseNewStaff(form(named)).data).toMatchObject({
      email: "dunghoa@resort.internal",
      role: "director",
    });
    expect(
      parseStaffSignUp(form({ ...named, password_confirm: valid.password }))
        .errors,
    ).toEqual({ email: expect.any(String), role: expect.any(String) });
  });
});

describe("roles", () => {
  it("only staff roles may use the console", () => {
    expect(canUseConsole("manager")).toBe(true);
    expect(canUseConsole("director")).toBe(true);
    expect(canUseConsole("receptionist")).toBe(true);
    expect(canUseConsole("housekeeping")).toBe(true);
    expect(canUseConsole("guest")).toBe(false);
    expect(canUseConsole(null)).toBe(false);
  });

  it("rejects unknown roles", () => {
    expect(isStaffRole("admin")).toBe(false);
  });
});

describe("parseStaffSignUp", () => {
  it("accepts matching passwords", () => {
    const result = parseStaffSignUp(
      form({ ...valid, role: "manager", password_confirm: valid.password }),
    );
    expect(result.data?.role).toBe("manager");
  });

  it("rejects passwords that do not match", () => {
    const result = parseStaffSignUp(
      form({ ...valid, password_confirm: "khac123456" }),
    );
    expect(result.errors).toEqual({ password_confirm: expect.any(String) });
  });

  it("keeps the field errors of the base form", () => {
    const result = parseStaffSignUp(
      form({ ...valid, role: "guest", password_confirm: valid.password }),
    );
    expect(result.errors?.role).toBeDefined();
  });
});

describe("accountStatus", () => {
  it("lets active staff in", () => {
    expect(accountStatus({ role: "housekeeping", is_active: true })).toBe(
      "active",
    );
  });

  it("marks a self sign-up as pending until approved", () => {
    expect(
      accountStatus({
        role: "guest",
        is_active: true,
        requested_role: "manager",
      }),
    ).toBe("pending");
  });

  it("refuses locked accounts and plain guests", () => {
    expect(accountStatus({ role: "manager", is_active: false })).toBe("locked");
    expect(accountStatus({ role: "guest", is_active: true })).toBe("no_access");
  });
});
