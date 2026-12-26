import "server-only";

/**
 * The Google Drive of the resort's owner, where pictures of bills are kept (FR-F26,
 * ADR 0026). The app signs in with the owner's own permission (`npm run drive:connect`)
 * and sees only files that it made itself (scope drive.file).
 */

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const FILES_URL = "https://www.googleapis.com/drive/v3/files";
const UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files";
const FOLDER_TYPE = "application/vnd.google-apps.folder";

/** Longest wait for one answer of Google; a function on Vercel ends after 60 seconds. */
const TIME_LIMIT_MS = 25_000;

const ROOT_NAME = "Hóa đơn Retreat Tây Ninh";

export type DriveProblem =
  /** No permission yet, or it was taken back: the owner must connect again. */
  | "not-connected"
  | "full"
  /** The file is no longer on Drive. */
  | "gone"
  | "unavailable";

export class DriveError extends Error {
  constructor(
    readonly problem: DriveProblem,
    detail: string,
  ) {
    super(detail);
    this.name = "DriveError";
  }
}

export const DRIVE_MESSAGES: Record<DriveProblem, string> = {
  "not-connected":
    "Chưa nối được Google Drive. Người quản trị cần cấp quyền lại (npm run drive:connect).",
  full: "Google Drive đã đầy. Hãy xóa bớt tệp trên Drive rồi thử lại.",
  gone: "Ảnh không còn trên Google Drive.",
  unavailable: "Google Drive chưa trả lời. Hãy thử lại sau.",
};

function settings() {
  const {
    GOOGLE_CLIENT_ID: clientId,
    GOOGLE_CLIENT_SECRET: clientSecret,
    GOOGLE_DRIVE_REFRESH_TOKEN: refreshToken,
  } = process.env;
  return clientId && clientSecret && refreshToken
    ? { clientId, clientSecret, refreshToken }
    : null;
}

/** False until the owner has connected Drive: then the app offers no pictures. */
export const driveReady = () => settings() !== null;

/** Google's answer in time, or a DriveError when there is none. */
async function reach(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(TIME_LIMIT_MS),
    });
  } catch (error) {
    throw new DriveError("unavailable", `No answer: ${String(error)}`);
  }
}

type Token = { value: string; until: number };
/** Good for an hour; shared by the requests that this server answers. */
let token: Promise<Token> | null = null;

async function newToken(): Promise<Token> {
  const keys = settings();
  if (!keys) throw new DriveError("not-connected", "No Google settings");
  const asked = Date.now();
  const response = await reach(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      client_id: keys.clientId,
      client_secret: keys.clientSecret,
      refresh_token: keys.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const answer = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  };
  if (!response.ok || !answer.access_token) {
    throw new DriveError(
      // invalid_grant: the permission ran out or was taken back; invalid_client: wrong keys.
      response.status >= 500 || response.status === 429
        ? "unavailable"
        : "not-connected",
      `Token refused: ${response.status} ${answer.error ?? ""}`,
    );
  }
  return {
    value: answer.access_token,
    // A minute early, so that it does not run out on the way.
    until: asked + ((answer.expires_in ?? 3600) - 60) * 1000,
  };
}

async function accessToken(): Promise<string> {
  const known = await token?.catch(() => null);
  if (known && known.until > Date.now()) return known.value;
  token = newToken();
  return (await token).value;
}

async function problemOf(response: Response): Promise<DriveError> {
  const answer = (await response.json().catch(() => null)) as {
    error?: { message?: string; errors?: Array<{ reason?: string }> };
  } | null;
  const reason = answer?.error?.errors?.[0]?.reason ?? "";
  const detail = `Drive ${response.status} ${reason} ${answer?.error?.message ?? ""}`;
  if (response.status === 404) return new DriveError("gone", detail);
  if (reason === "storageQuotaExceeded") return new DriveError("full", detail);
  const refused =
    response.status === 401 ||
    // The Drive API is off in the Google project, or the permission is too small.
    ["accessNotConfigured", "insufficientPermissions"].includes(reason);
  return new DriveError(refused ? "not-connected" : "unavailable", detail);
}

async function call(
  url: string,
  init: RequestInit = {},
  again = true,
): Promise<Response> {
  const response = await reach(url, {
    ...init,
    headers: {
      ...init.headers,
      Authorization: `Bearer ${await accessToken()}`,
    },
  });
  if (response.ok) return response;
  if (response.status === 401 && again) {
    token = null;
    return call(url, init, false);
  }
  throw await problemOf(response);
}

const json = (body: unknown) => ({
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** Gets the permission for the requests that follow, while the database is asked. */
export const warmDrive = () => void accessToken().catch(() => {});

/** Ids of folders that were found or made, by their key. */
const folders = new Map<string, string>();

/**
 * The folder with this key, made when it is missing. It is known by a mark on it and not
 * by its name: the owner may rename or move it.
 */
async function folder(
  key: string,
  name: string,
  parent?: () => Promise<string>,
): Promise<string> {
  const known = folders.get(key);
  if (known) return known;
  const search = new URLSearchParams({
    q: `appProperties has { key='folder' and value='${key}' } and mimeType='${FOLDER_TYPE}' and trashed=false`,
    orderBy: "createdTime",
    pageSize: "1",
    fields: "files(id)",
  });
  const found = (await (await call(`${FILES_URL}?${search}`)).json()) as {
    files?: Array<{ id: string }>;
  };
  let id = found.files?.[0]?.id;
  if (!id) {
    const parents = parent ? { parents: [await parent()] } : {};
    const made = await call(`${FILES_URL}?fields=id`, {
      method: "POST",
      ...json({
        name,
        mimeType: FOLDER_TYPE,
        appProperties: { folder: key },
        ...parents,
      }),
    });
    id = ((await made.json()) as { id: string }).id;
  }
  folders.set(key, id);
  return id;
}

/** Does something in the folder of a month, "2026-12". */
async function inMonth<T>(
  month: string,
  work: (parent: string) => Promise<T>,
): Promise<T> {
  const find = () =>
    // The folder above it matters only while there is none for the month.
    folder(`receipts-${month}`, month, () => folder("receipts", ROOT_NAME));
  try {
    return await work(await find());
  } catch (error) {
    // The folder that this server remembers was deleted for good: look or make it again.
    if (!(error instanceof DriveError) || error.problem !== "gone") throw error;
    folders.clear();
    return work(await find());
  }
}

export type DriveFile = {
  /** The app's own id of the picture: a mark on the file, to find it again. */
  picture: string;
  name: string;
  type: string;
  /** "2026-12": the folder that it goes into. */
  month: string;
};

const metadata = ({ name, type, picture }: DriveFile, parent: string) =>
  JSON.stringify({
    name,
    mimeType: type,
    parents: [parent],
    appProperties: { picture },
  });

/** Puts a file into the folder of its month and returns its id on Drive. */
export function saveToDrive(
  file: DriveFile & { bytes: Uint8Array<ArrayBuffer> },
): Promise<string> {
  return inMonth(file.month, async (parent) => {
    const boundary = `retreat-${crypto.randomUUID()}`;
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata(file, parent)}\r\n`,
      `--${boundary}\r\nContent-Type: ${file.type}\r\n\r\n`,
      file.bytes,
      `\r\n--${boundary}--`,
    ]);
    const response = await call(
      `${UPLOAD_URL}?uploadType=multipart&fields=id`,
      {
        method: "POST",
        headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
        body,
      },
    );
    return ((await response.json()) as { id: string }).id;
  });
}

/**
 * An address that takes one file, once, from a page of `origin`: Google stands much closer
 * to the resort than our server does (ADR 0026). Whoever has it can do nothing else with it.
 */
async function uploadAddress(
  about: string,
  origin: string | null,
  headers: Record<string, string> = {},
): Promise<string> {
  const response = await call(`${UPLOAD_URL}?uploadType=resumable&fields=id`, {
    method: "POST",
    headers: {
      ...headers,
      "Content-Type": "application/json; charset=UTF-8",
      // Without it the browser may send the file, but not read the answer.
      ...(origin ? { Origin: origin } : {}),
    },
    body: about,
  });
  const address = response.headers.get("location");
  if (!address) throw new DriveError("unavailable", "No upload address");
  return address;
}

/** An address for the picture of a bill; Google refuses a file of another size. */
export const openUpload = (
  file: DriveFile & { size: number },
  origin: string | null,
): Promise<string> =>
  inMonth(file.month, (parent) =>
    uploadAddress(metadata(file, parent), origin, {
      "X-Upload-Content-Type": file.type,
      "X-Upload-Content-Length": String(file.size),
    }),
  );

// ------------------------------------------------ Photos that are only read (FR-F28)

/** The mark of a photo that lies on Drive only until it was read. */
const SCAN_MARK = { use: "scan" };

/** An address for a photo to be read. It is asked for before the photo is taken. */
export const openScanUpload = (
  month: string,
  origin: string | null,
): Promise<string> =>
  inMonth(month, (parent) =>
    uploadAddress(
      JSON.stringify({
        name: "Ảnh đang đọc (tự xóa)",
        parents: [parent],
        appProperties: SCAN_MARK,
      }),
      origin,
    ),
  );

/**
 * A photo to be read, exactly as the browser sent it: at most `limit` bytes, with its real
 * size. Null when Drive has no such photo, also when the id is one of a kept picture.
 */
export async function takeScan(
  id: string,
  limit: number,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; size: number } | null> {
  const address = `${FILES_URL}/${encodeURIComponent(id)}`;
  // Both at once: somebody waits for it.
  const content = call(`${address}?alt=media`, {
    headers: { Range: `bytes=0-${limit - 1}` },
  }).then((response) => response.arrayBuffer());
  content.catch(() => {});
  const about = await aboutFile(id);
  if (about?.trashed || about?.appProperties?.use !== SCAN_MARK.use) {
    return null;
  }
  return { bytes: new Uint8Array(await content), size: Number(about.size) };
}

/** Photos that were never read, because the app was closed on the way. */
export async function leftScans(before: Date): Promise<string[]> {
  const search = new URLSearchParams({
    q: `appProperties has { key='use' and value='${SCAN_MARK.use}' } and createdTime < '${before.toISOString()}' and trashed=false`,
    pageSize: "50",
    fields: "files(id)",
  });
  const answer = (await (await call(`${FILES_URL}?${search}`)).json()) as {
    files?: Array<{ id: string }>;
  };
  return (answer.files ?? []).map(({ id }) => id);
}

/** Not into the bin: nobody misses the copy of a photo that was only read. */
export async function deleteScan(id: string): Promise<void> {
  await call(`${FILES_URL}/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export type FileOnDrive = {
  id: string;
  name: string;
  size: number;
  /** Its first bytes: what it really is. */
  head: Uint8Array;
};

/** What the first bytes of a file are needed for ends within these. */
const HEAD_BYTES = 16;

type About = {
  id: string;
  name: string;
  size?: string;
  trashed?: boolean;
  appProperties?: { picture?: string; use?: string };
};

/** What Drive says about one file; null when there is none. */
async function aboutFile(id: string): Promise<About | null> {
  try {
    const fields = "id,name,size,trashed,appProperties";
    const response = await call(
      `${FILES_URL}/${encodeURIComponent(id)}?fields=${fields}`,
    );
    return (await response.json()) as About;
  } catch (error) {
    if (error instanceof DriveError && error.problem === "gone") return null;
    throw error;
  }
}

async function headOf(id: string): Promise<Uint8Array> {
  const response = await call(
    `${FILES_URL}/${encodeURIComponent(id)}?alt=media`,
    { headers: { Range: `bytes=0-${HEAD_BYTES - 1}` } },
  );
  return new Uint8Array(await response.arrayBuffer()).subarray(0, HEAD_BYTES);
}

const found = ({ id, name, size }: About, head: Uint8Array): FileOnDrive => ({
  id,
  name,
  size: Number(size ?? 0),
  head,
});

/**
 * The file with the mark of this picture; null when Drive has none. `id` is what a browser
 * says that Google called it: only believed when the mark is right.
 */
export async function findOnDrive(
  picture: string,
  id?: string,
): Promise<FileOnDrive | null> {
  if (id) {
    // Both at once: somebody waits for it.
    const head = headOf(id);
    head.catch(() => {});
    const file = await aboutFile(id);
    // It went into a folder that the owner has put into the bin: look for a new one.
    if (file?.trashed) folders.clear();
    else if (file?.appProperties?.picture === picture) {
      return found(file, await head);
    }
    return null;
  }
  const search = new URLSearchParams({
    q: `appProperties has { key='picture' and value='${picture}' } and trashed=false`,
    orderBy: "createdTime",
    pageSize: "1",
    fields: "files(id,name,size)",
  });
  const answer = (await (await call(`${FILES_URL}?${search}`)).json()) as {
    files?: About[];
  };
  const [file] = answer.files ?? [];
  return file ? found(file, await headOf(file.id)) : null;
}

/** The file itself, to be passed on as it arrives. */
export async function openOnDrive(id: string) {
  const response = await call(
    `${FILES_URL}/${encodeURIComponent(id)}?alt=media`,
  );
  return response.body;
}

/** Into Drive's bin, where the owner can still find it for 30 days. */
export async function removeFromDrive(id: string): Promise<void> {
  try {
    await call(`${FILES_URL}/${encodeURIComponent(id)}?fields=id`, {
      method: "PATCH",
      ...json({ trashed: true }),
    });
  } catch (error) {
    if (error instanceof DriveError && error.problem === "gone") return;
    throw error;
  }
}
