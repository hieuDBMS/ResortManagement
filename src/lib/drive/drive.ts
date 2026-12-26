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

/** Ids of folders that were found or made, by their key. */
const folders = new Map<string, string>();

/**
 * The folder with this key, made when it is missing. It is known by a mark on it and not
 * by its name: the owner may rename or move it.
 */
async function folder(
  key: string,
  name: string,
  parent?: string,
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
    const made = await call(`${FILES_URL}?fields=id`, {
      method: "POST",
      ...json({
        name,
        mimeType: FOLDER_TYPE,
        appProperties: { folder: key },
        ...(parent ? { parents: [parent] } : {}),
      }),
    });
    id = ((await made.json()) as { id: string }).id;
  }
  folders.set(key, id);
  return id;
}

export type DriveFile = {
  name: string;
  type: string;
  bytes: Uint8Array<ArrayBuffer>;
  /** "2026-12": the folder that it goes into. */
  month: string;
};

async function upload(file: DriveFile): Promise<string> {
  const root = await folder("receipts", ROOT_NAME);
  const parent = await folder(`receipts-${file.month}`, file.month, root);
  const boundary = `retreat-${crypto.randomUUID()}`;
  const about = JSON.stringify({ name: file.name, parents: [parent] });
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${about}\r\n`,
    `--${boundary}\r\nContent-Type: ${file.type}\r\n\r\n`,
    file.bytes,
    `\r\n--${boundary}--`,
  ]);
  const response = await call(`${UPLOAD_URL}?uploadType=multipart&fields=id`, {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  return ((await response.json()) as { id: string }).id;
}

/** Puts a file into the folder of its month and returns its id on Drive. */
export async function saveToDrive(file: DriveFile): Promise<string> {
  try {
    return await upload(file);
  } catch (error) {
    // The folder that this server remembers was deleted for good: look or make it again.
    if (!(error instanceof DriveError) || error.problem !== "gone") throw error;
    folders.clear();
    return upload(file);
  }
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
