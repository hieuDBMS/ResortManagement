import { scanAddresses } from "@/lib/finance/scan-drive";

/** Seconds; it is a few small requests to the database and to Google. */
export const maxDuration = 30;

/** Where the browser puts photos that are to be read (FR-F28): { count } → { uploads }. */
export async function POST(request: Request) {
  const said = (await request.json().catch(() => null)) as {
    count?: unknown;
  } | null;
  const uploads = await scanAddresses(
    said?.count,
    request.headers.get("origin"),
  );
  return Response.json({ uploads });
}
