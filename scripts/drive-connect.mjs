// Lets the app keep photos of bills in a Google Drive (FR-F26, ADR 0026). Run it once, on a
// computer where the owner of that Drive can sign in:
//
//   npm run drive:connect -- --client "C:/Users/.../client_secret_xxx.json"
//
// --client is the file that Google Cloud gives for an OAuth client of the type "Desktop app"
// (docs/deployment.md). Without it, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must already be
// in .env.local. The browser opens, the owner agrees, and the permission is written to
// .env.local; it is never shown. The app only sees the files that it makes itself.

import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { parseArgs } from "node:util";

const SCOPE = "https://www.googleapis.com/auth/drive.file";
const WAIT_MINUTES = 10;

function fail(message) {
  console.error(`Lỗi: ${message}`);
  process.exit(1);
}

const { values } = parseArgs({
  options: {
    client: { type: "string" },
    env: { type: "string", default: ".env.local" },
  },
});

const env = existsSync(values.env) ? readFileSync(values.env, "utf8") : "";
const fromEnv = (name) =>
  env.match(new RegExp(`^${name}=(.*)$`, "m"))?.[1].trim();

function readClient() {
  if (!values.client) {
    return {
      id: fromEnv("GOOGLE_CLIENT_ID"),
      secret: fromEnv("GOOGLE_CLIENT_SECRET"),
    };
  }
  let file;
  try {
    file = JSON.parse(readFileSync(values.client, "utf8"));
  } catch {
    fail(`không đọc được tệp ${values.client}`);
  }
  if (!file.installed) {
    fail("tệp này không phải của OAuth client loại “Desktop app”.");
  }
  return { id: file.installed.client_id, secret: file.installed.client_secret };
}

const client = readClient();
if (!client.id || !client.secret) {
  fail(
    "thiếu GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET. Truyền tệp đã tải ở Google Cloud bằng --client, xem docs/deployment.md.",
  );
}

/** Puts the values into the file, in place of older ones. */
function writeEnv(settings) {
  let text = existsSync(values.env) ? readFileSync(values.env, "utf8") : "";
  for (const [name, value] of Object.entries(settings)) {
    const line = `${name}=${value}`;
    const old = new RegExp(`^${name}=.*$`, "m");
    if (old.test(text)) text = text.replace(old, () => line);
    else text += `${text === "" || text.endsWith("\n") ? "" : "\n"}${line}\n`;
  }
  writeFileSync(values.env, text);
}

function openBrowser(url) {
  const [command, ...args] =
    process.platform === "win32"
      ? ["rundll32", "url.dll,FileProtocolHandler", url]
      : [process.platform === "darwin" ? "open" : "xdg-open", url];
  spawn(command, args, { detached: true, stdio: "ignore" })
    .on("error", () => {})
    .unref();
}

const verifier = randomBytes(48).toString("base64url");
const state = randomBytes(24).toString("base64url");

/** Waits for Google to send the browser back with a code. */
function askOwner() {
  return new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      const url = new URL(request.url, "http://127.0.0.1");
      if (url.pathname !== "/") return response.writeHead(404).end();
      const say = (text) =>
        response
          .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
          .end(
            `<!doctype html><meta name="viewport" content="width=device-width"><title>Google Drive</title><p style="font:18px system-ui;margin:3rem auto;max-width:32rem;padding:0 1rem">${text}</p>`,
          );
      // Somebody else's request: the right one still comes.
      if (url.searchParams.get("state") !== state) return say("Không hợp lệ.");
      const code = url.searchParams.get("code");
      say(
        code
          ? "Đã nhận quyền. Bạn có thể đóng trang này."
          : "Bạn chưa cấp quyền. Hãy chạy lại lệnh nếu muốn thử lại.",
      );
      server.close();
      server.closeAllConnections();
      if (code) resolve({ code, redirect });
      else reject(new Error("chủ tài khoản chưa cấp quyền."));
    });
    let redirect;
    server.listen(0, "127.0.0.1", () => {
      redirect = `http://127.0.0.1:${server.address().port}/`;
      const url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams(
        {
          client_id: client.id,
          redirect_uri: redirect,
          response_type: "code",
          scope: SCOPE,
          // A permission that lasts, also when it was given before.
          access_type: "offline",
          prompt: "consent",
          state,
          code_challenge: createHash("sha256")
            .update(verifier)
            .digest("base64url"),
          code_challenge_method: "S256",
        },
      )}`;
      console.log(
        `Trình duyệt sẽ mở để cấp quyền. Nếu không mở, hãy dán địa chỉ này vào trình duyệt trên máy này:\n\n${url}\n`,
      );
      openBrowser(url);
    });
    setTimeout(() => {
      server.close();
      reject(new Error(`đã chờ ${WAIT_MINUTES} phút mà chưa được cấp quyền.`));
    }, WAIT_MINUTES * 60_000).unref();
  });
}

async function exchange({ code, redirect }) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: client.id,
      client_secret: client.secret,
      code,
      code_verifier: verifier,
      grant_type: "authorization_code",
      redirect_uri: redirect,
    }),
  });
  const answer = await response.json();
  if (!response.ok) {
    fail(
      `Google từ chối: ${answer.error} ${answer.error_description ?? ""}`.trim(),
    );
  }
  if (!answer.scope?.split(" ").includes(SCOPE)) {
    fail(
      "chưa có quyền với Google Drive. Chạy lại và đánh dấu ô Google Drive khi được hỏi.",
    );
  }
  if (!answer.refresh_token) fail("Google không trả về quyền dùng lâu dài.");
  return answer;
}

const answer = await askOwner()
  .then(exchange)
  .catch((error) => fail(error.message));

/** Whose Drive it is and how full. Waits until the Drive API of the project is turned on. */
async function readDrive() {
  // An OAuth client's id starts with the number of its project.
  const page = `https://console.cloud.google.com/apis/library/drive.googleapis.com?project=${client.id.split("-")[0]}`;
  const end = Date.now() + WAIT_MINUTES * 60_000;
  for (let asked = false; ; asked = true) {
    const about = await fetch(
      "https://www.googleapis.com/drive/v3/about?fields=user(emailAddress),storageQuota(limit,usage)",
      { headers: { Authorization: `Bearer ${answer.access_token}` } },
    );
    const drive = await about.json();
    if (about.ok) return drive;
    const off = drive.error?.errors?.[0]?.reason === "accessNotConfigured";
    if (!off || Date.now() > end) {
      fail(
        `Google Drive chưa dùng được: ${drive.error?.message ?? about.status}`,
      );
    }
    if (!asked) {
      console.log(
        `Google Drive API chưa bật. Hãy bấm “Enable” (Bật) ở trang vừa mở, lệnh này sẽ tự làm tiếp:\n\n${page}\n`,
      );
      openBrowser(page);
    }
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
}
const drive = await readDrive();

writeEnv({
  GOOGLE_CLIENT_ID: client.id,
  GOOGLE_CLIENT_SECRET: client.secret,
  GOOGLE_DRIVE_REFRESH_TOKEN: answer.refresh_token,
});

const { limit, usage } = drive.storageQuota ?? {};
const free = limit
  ? `, còn trống ${((limit - usage) / 1024 ** 3).toFixed(1)} GB`
  : "";
console.log(`Đã nối Google Drive của ${drive.user.emailAddress}${free}.`);
console.log(
  `Đã ghi 3 giá trị GOOGLE_... vào ${values.env}. Hãy thêm đúng 3 giá trị đó vào Vercel (Settings > Environment Variables) rồi deploy lại.`,
);
process.exit(0);
