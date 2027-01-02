import { createHash, timingSafeEqual } from "node:crypto";

const hash = (s: string) => createHash("sha256").update(s).digest();

/**
 * One login and password for the whole site while it is a closed test: SITE_LOGIN="user:password".
 * Empty means the site is open. Returns the answer for a stranger, or null to let the request in.
 */
export function gate(path: string, authorization: string | null, login: string | undefined): Response | null {
  if (!login || path === "/healthz") return null; // the container health check has no password
  const sent = /^Basic (.+)$/i.exec(authorization ?? "")?.[1];
  if (sent && timingSafeEqual(hash(Buffer.from(sent, "base64").toString("utf8")), hash(login))) return null;
  return new Response("Closed test. A login and password are needed.\n", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Closed test", charset="UTF-8"', "X-Robots-Tag": "noindex, nofollow, noarchive", "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
  });
}
