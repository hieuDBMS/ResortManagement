import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

/**
 * `next dev` starts a new process for every screen with a [parameter] and for the
 * CSS. Windows refuses that (exit code 3221225794) once the terminal that started
 * the server is gone, which happens when a tool runs it in the background. Threads
 * do the same work without a new process. Builds keep the default.
 */
const devConfig: NextConfig = {
  ...nextConfig,
  experimental: {
    workerThreads: true,
    turbopackPluginRuntimeStrategy: "workerThreads",
  },
};

export default function config(phase: string): NextConfig {
  return phase === PHASE_DEVELOPMENT_SERVER ? devConfig : nextConfig;
}
