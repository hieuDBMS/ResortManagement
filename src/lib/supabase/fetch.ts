import "server-only";

import { Agent, fetch as undiciFetch } from "undici";

import { hedged } from "@/lib/supabase/hedge";

/**
 * Keeps idle connections to Supabase open for a minute. Node closes them
 * after 4 seconds by default, so nearly every click paid for new TCP and TLS
 * handshakes, which cost more than the query itself.
 */
const agent = new Agent({
  keepAliveTimeout: 60_000,
  keepAliveMaxTimeout: 120_000,
});

const send = ((input: string | URL, init?: RequestInit) =>
  undiciFetch(input, {
    ...(init as Parameters<typeof undiciFetch>[1]),
    dispatcher: agent,
  })) as unknown as typeof fetch;

/** `fetch` for Supabase clients that run on the server. */
export const supabaseFetch = hedged(send);
