import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  DoneRequest,
  KeepAnswer,
  StartRequest,
} from "@/lib/receipts/types";

/** What the server says to each picture, in order; the last answer stays. */
let answers: Array<KeepAnswer | "no-network" | "signed-out">;
/** What it is asked before each picture. */
const started: StartRequest[] = [];
/** What it is told after each picture. */
const received: DoneRequest[] = [];
/** What Google was sent, and whether it can be reached from this phone. */
const uploads: Array<{ url: string; init: RequestInit }> = [];
let google: "ok" | "blocked";
/** What came through our server, the longer way. */
const through: FormData[] = [];
const ADDRESS = "https://www.googleapis.com/upload/1";

vi.mock("@/lib/photo", () => ({ shrinkImage: async (file: File) => file }));

const RECORD = "0b2e7d14-5f3a-4e61-8c09-1d4a6b7c8e92";
const OTHER = "9d4c1b7e-2f60-4a35-b8d1-7e5a3c2f1b06";
const photo = (name = "bill.jpg") =>
  new File([Uint8Array.from([0xff, 0xd8, 0xff, 1])], name, {
    type: "image/jpeg",
  });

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
  for (const list of [started, received, uploads, through]) list.length = 0;
  google = "ok";
  answers = [{ ok: true }];
  URL.createObjectURL = vi.fn(() => "blob:picture");
  URL.revokeObjectURL = vi.fn();
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url === "/finance/receipts/start") {
      started.push(JSON.parse(init.body as string));
      return Response.json({ upload: ADDRESS });
    }
    if (url === ADDRESS) {
      uploads.push({ url, init });
      if (google === "blocked") throw new TypeError("Failed to fetch");
      return Response.json({ id: "drive-file-1" });
    }
    if (url === "/finance/receipts") {
      through.push(init.body as FormData);
      return Response.json({ ok: true });
    }
    received.push(JSON.parse(init.body as string));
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
    const { id } = started[0];
    expect(started).toEqual([
      {
        id,
        owner: "expense",
        records: [RECORD],
        type: "image/jpeg",
        size: 4,
        again: false,
      },
    ]);
    // Straight to Google, with nothing of our session.
    expect(uploads).toHaveLength(1);
    expect(uploads[0].init).toMatchObject({
      method: "PUT",
      headers: { "Content-Type": "image/jpeg" },
    });
    expect(uploads[0].init.credentials).toBeUndefined();
    expect(received).toEqual([
      {
        id,
        owner: "expense",
        records: [RECORD],
        file: "drive-file-1",
        again: false,
      },
    ]);
    expect(through).toEqual([]);
    expect(box.now().waiting).toEqual([]);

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

  it("goes through our server where Google cannot be reached", async () => {
    google = "blocked";
    answers = [{ problem: "missing", message: "Chưa nhận được." }];
    const box = await outbox();
    await box.keepPictures([photo()], "income", [RECORD]);
    await settled();
    // It might have arrived without an answer: that is asked first.
    expect(received).toEqual([
      {
        id: started[0].id,
        owner: "income",
        records: [RECORD],
        again: false,
      },
    ]);
    expect(through).toHaveLength(1);
    expect(through[0].get("id")).toBe(started[0].id);
    expect(through[0].get("records")).toBe(RECORD);
    expect(through[0].get("file")).toBeInstanceOf(Blob);
    expect(box.now()).toMatchObject({ waiting: [], message: undefined });
  });

  it("does not send it again when only Google's answer was lost", async () => {
    google = "blocked";
    const box = await outbox();
    await box.keepPictures([photo()], "income", [RECORD]);
    await settled();
    expect(received).toHaveLength(1);
    expect(through).toEqual([]);
    expect(box.now().waiting).toEqual([]);
  });

  it("waits when the network is gone while it sends", async () => {
    google = "blocked";
    const box = await outbox();
    const online = vi.spyOn(navigator, "onLine", "get");
    online.mockReturnValueOnce(true).mockReturnValue(false);
    await box.keepPictures([photo()], "income", [RECORD]);
    await settled();
    expect(received).toEqual([]);
    expect(box.now().message).toMatch(/mất mạng/);
    online.mockRestore();
  });

  describe("with several windows of the app open", () => {
    const locks = (request: unknown) =>
      Object.defineProperty(navigator, "locks", {
        value: { request },
        configurable: true,
      });
    type Work = () => Promise<void>;
    afterEach(() => Reflect.deleteProperty(navigator, "locks"));

    it("waits until the other window has sent, and shows what that one sent", async () => {
      let free = () => {};
      const turn = new Promise<void>((resolve) => (free = resolve));
      locks((_name: string, _options: object, work: Work) => turn.then(work));
      const box = await outbox();
      await box.keepPictures([photo("a.jpg"), photo("b.jpg")], "income", [
        RECORD,
      ]);
      await settled();
      expect(started).toEqual([]);
      expect(box.now().waiting).toHaveLength(2);

      // The other window has sent the first one: it is no longer on this phone.
      const [first, second] = box.now().waiting;
      const { dropFile } = await import("@/lib/receipts/outbox-files");
      await dropFile(first.key);
      free();
      await settled();
      expect(started.map(({ id }) => id)).toEqual([second.id]);
      expect(box.now().waiting).toEqual([]);
      expect(
        box.shownPictures(RECORD, undefined, box.now()).map(({ id }) => id),
      ).toEqual([first.id, second.id]);
    });

    it("does not wait for ever for a window that fell asleep", async () => {
      locks(async () => {
        throw new DOMException("too long", "TimeoutError");
      });
      const box = await outbox();
      await box.keepPictures([photo()], "income", [RECORD]);
      await settled();
      expect(received).toHaveLength(1);
      expect(box.now().waiting).toEqual([]);
    });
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
    expect(received[1].id).toBe(received[0].id);
    expect(started.map(({ again }) => again)).toEqual([false, true]);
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
    expect(received.map(({ records }) => records)).toEqual([[RECORD], [OTHER]]);
    expect(received[0].id).toBe(received[1].id);
  });

  it("forgets a picture that was taken away", async () => {
    const box = await outbox();
    await box.keepPictures([photo()], "income", [RECORD]);
    await settled();
    const { id } = received[0];
    box.forgetSent(RECORD, id);
    await settled();
    const old = [{ id, name: "x", mime_type: "image/jpeg" }];
    expect(box.shownPictures(RECORD, old, box.now())).toEqual([]);
  });
});
