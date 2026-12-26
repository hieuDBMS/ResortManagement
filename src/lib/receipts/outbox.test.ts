import { beforeEach, describe, expect, it, vi } from "vitest";

import type { KeepAnswer } from "@/lib/receipts/types";

/** What the server says to each picture, in order; the last answer stays. */
let answers: Array<KeepAnswer | "no-network" | "signed-out">;
const received: FormData[] = [];

vi.mock("@/lib/photo", () => ({ shrinkImage: async (file: File) => file }));

const RECORD = "0b2e7d14-5f3a-4e61-8c09-1d4a6b7c8e92";
const OTHER = "9d4c1b7e-2f60-4a35-b8d1-7e5a3c2f1b06";
const photo = (name = "bill.jpg") =>
  new File(["picture"], name, { type: "image/jpeg" });

/** jsdom has no IndexedDB: the queue then lives as long as the page, as in a private window. */
async function outbox() {
  vi.resetModules();
  const fresh = await import("@/lib/receipts/outbox");
  const { renderHook } = await import("@testing-library/react");
  const { result } = renderHook(() => fresh.useOutbox());
  return { ...fresh, now: () => result.current };
}
const settled = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  received.length = 0;
  answers = [{ ok: true }];
  URL.createObjectURL = vi.fn(() => "blob:picture");
  URL.revokeObjectURL = vi.fn();
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    received.push(init.body as FormData);
    const answer = answers.length > 1 ? answers.shift()! : answers[0];
    if (answer === "no-network") throw new TypeError("Failed to fetch");
    const response = Response.json(answer === "signed-out" ? {} : answer);
    if (answer === "signed-out") {
      Object.defineProperty(response, "redirected", { value: true });
    }
    return response;
  });
});

describe("the queue of pictures (FR-F26)", () => {
  it("sends a picture and shows it with its record at once", async () => {
    const box = await outbox();
    await box.keepPictures([photo()], "expense", [RECORD]);
    await settled();
    expect(received).toHaveLength(1);
    expect(received[0].get("owner")).toBe("expense");
    expect(received[0].get("records")).toBe(RECORD);
    expect(box.now().waiting).toEqual([]);

    const id = received[0].get("id") as string;
    expect(box.shownPictures(RECORD, undefined, box.now())).toEqual([
      {
        id,
        name: "bill.jpg",
        type: "image/jpeg",
        src: `/finance/receipts/${id}`,
      },
    ]);
    // A list read later has it as well: one picture, not two.
    expect(
      box.shownPictures(
        RECORD,
        [{ id, name: "x.jpg", mime_type: "image/jpeg" }],
        box.now(),
      ),
    ).toHaveLength(1);
  });

  it("keeps it while the server does not answer, and sends it again by itself", async () => {
    answers = ["no-network", { ok: true }];
    const box = await outbox();
    await box.keepPictures([photo()], "income", [RECORD]);
    await settled();
    expect(box.now().waiting).toHaveLength(1);
    expect(box.now().message).toBeTruthy();
    expect(box.shownPictures(RECORD, undefined, box.now())).toMatchObject([
      { src: "blob:picture", waiting: {} },
    ]);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(received).toHaveLength(2);
    // The same id both times, so that Drive keeps it once.
    expect(received[1].get("id")).toBe(received[0].get("id"));
    expect(box.now()).toMatchObject({ waiting: [], message: undefined });
  });

  it("says to sign in again when the session ended", async () => {
    answers = ["signed-out"];
    const box = await outbox();
    await box.keepPictures([photo()], "income", [RECORD]);
    await settled();
    expect(box.now().message).toMatch(/Đăng nhập lại/);
    expect(box.now().waiting).toHaveLength(1);
  });

  it("does not send again what the server will never take, and sends the rest", async () => {
    answers = [{ problem: "refused", message: "Chỉ lưu ảnh." }, { ok: true }];
    const box = await outbox();
    await box.keepPictures([photo("a.jpg"), photo("b.jpg")], "income", [
      RECORD,
    ]);
    await settled();
    expect(received).toHaveLength(2);
    expect(box.now().waiting).toMatchObject([
      { name: "a.jpg", refused: "Chỉ lưu ảnh." },
    ]);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(received).toHaveLength(2);

    await box.dropPicture(box.now().waiting[0]);
    expect(box.now().waiting).toEqual([]);
  });

  it("gives one photo of two receipts one id, for each of its records", async () => {
    const box = await outbox();
    const file = photo();
    await box.keepPictures([file], "income", [RECORD]);
    await box.keepPictures([file], "income", [OTHER]);
    await settled();
    expect(received.map((data) => data.get("records"))).toEqual([
      RECORD,
      OTHER,
    ]);
    expect(received[0].get("id")).toBe(received[1].get("id"));
  });

  it("forgets a picture that was taken away", async () => {
    const box = await outbox();
    await box.keepPictures([photo()], "income", [RECORD]);
    await settled();
    const id = received[0].get("id") as string;
    box.forgetSent(RECORD, id);
    await settled();
    const old = [{ id, name: "x", mime_type: "image/jpeg" }];
    expect(box.shownPictures(RECORD, old, box.now())).toEqual([]);
  });
});
