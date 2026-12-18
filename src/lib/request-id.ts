/**
 * A random UUID for a new record, chosen by the form so that saving twice
 * cannot record it twice (ADR 0010). crypto.randomUUID() only exists on
 * https and localhost; getRandomValues() also works on a phone that opens the
 * dev server by its address.
 */
export function newRequestId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
