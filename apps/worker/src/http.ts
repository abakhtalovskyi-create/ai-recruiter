import type { Fetch } from "@air/core";

// Identify ourselves honestly; Djinni's robots.txt allows /jobs/.
const HEADERS = { "user-agent": "Mozilla/5.0 (compatible; job-search-assistant/0.1)" };

export const http: Fetch = (url, headers) => fetch(url, { headers: { ...HEADERS, ...headers }, signal: AbortSignal.timeout(30_000) });
