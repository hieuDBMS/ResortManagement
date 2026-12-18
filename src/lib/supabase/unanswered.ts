/**
 * True when a Supabase call failed on the way (network, time limit) instead of
 * being refused: Postgres and the API always give an error code, supabase-js
 * leaves it empty.
 */
export function isUnanswered(
  error: { code?: string | null; message?: string | null } | null,
): boolean {
  return (
    !!error &&
    !error.code &&
    /fetch|abort|network|timeout|took too long/i.test(error.message ?? "")
  );
}
