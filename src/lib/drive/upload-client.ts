/**
 * Puts a file on Drive from the browser, at an address that our server asked for (ADR 0026).
 * Returns its id there, or nothing when Google's answer was not heard.
 */
export async function putOnDrive(
  address: string,
  body: Blob | ArrayBuffer,
  type: string,
  waitMs: number,
): Promise<string | undefined> {
  try {
    const response = await fetch(address, {
      method: "PUT",
      headers: { "Content-Type": type },
      body,
      signal: AbortSignal.timeout(waitMs),
    });
    return ((await response.json()) as { id?: string }).id;
  } catch {
    return undefined;
  }
}
