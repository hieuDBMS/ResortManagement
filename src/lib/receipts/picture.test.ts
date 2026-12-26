import { describe, expect, it } from "vitest";

import { pictureName, typeOfBytes } from "@/lib/receipts/picture";

const bytes = (text: string) =>
  Uint8Array.from(text, (char) => char.charCodeAt(0));

describe("typeOfBytes (FR-F26)", () => {
  it("knows a file by what is in it", () => {
    expect(typeOfBytes(bytes("\xff\xd8\xff\xe0..."))).toBe("image/jpeg");
    expect(typeOfBytes(bytes("\x89PNG\r\n\x1a\n"))).toBe("image/png");
    expect(typeOfBytes(bytes("RIFF\x10\x00\x00\x00WEBPVP8 "))).toBe(
      "image/webp",
    );
    expect(typeOfBytes(bytes("%PDF-1.7\n"))).toBe("application/pdf");
  });

  it("takes nothing else, whatever it is called", () => {
    for (const text of ["<html><script>", "GIF89a", "RIFF\0\0\0\0WAVE", ""]) {
      expect(typeOfBytes(bytes(text))).toBeNull();
    }
  });
});

describe("pictureName", () => {
  const record = {
    date: "2026-12-24",
    kind: "Chi",
    amount: 1_250_000,
    text: "Nước đá, rau",
  };

  it("says what the bill is, so that it is found again on Drive", () => {
    expect(pictureName(record, "image/jpeg")).toBe(
      "2026-12-24 Chi 1.250.000đ Nước đá, rau.jpg",
    );
    expect(pictureName({ ...record, amount: null }, "application/pdf")).toBe(
      "2026-12-24 Chi Nước đá, rau.pdf",
    );
  });

  it("is a file name on every computer", () => {
    expect(
      pictureName({ ...record, text: 'Bàn 3/4: "gà"\n<nướng>. ' }, "image/png"),
    ).toBe("2026-12-24 Chi 1.250.000đ Bàn 3 4 gà nướng.png");
    expect(
      pictureName({ ...record, text: "a".repeat(500) }, "image/png"),
    ).toHaveLength(124);
  });
});
