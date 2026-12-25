import type { Fetch } from "@air/core";

// Identify ourselves honestly; Djinni's robots.txt allows /jobs/.
const HEADERS = { "user-agent": "Mozilla/5.0 (compatible; ai-recruiter/0.1; +https://github.com/abakhtalovskyi-create/ai-recruiter)" };

export const http: Fetch = (url) => fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30_000) });
