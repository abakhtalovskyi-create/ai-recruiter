import { type NextRequest, NextResponse } from "next/server";
import { gate } from "@/lib/gate";
import { DEFAULT_LOCALE, isLocale } from "@air/core/src/i18n/t";

/** Everything that has no language: code, pictures, the API. */
const PLAIN = /^\/(api\/|_next\/|healthz|fonts\/|.*\.[a-z0-9]+$)/;

/** Pages that everybody can open have an address in every language. The rest speaks the person's own. */
const PRIVATE = /^\/(app|admin|pay|auth)(\/|$)/;

export function proxy(req: NextRequest) {
  const closed = gate(req.nextUrl.pathname, req.headers.get("authorization"), process.env.SITE_LOGIN);
  if (closed) return closed;
  const res = PLAIN.test(req.nextUrl.pathname) ? NextResponse.next() : localize(req);
  if (process.env.SITE_LOGIN) res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return res;
}

/**
 * "/uk/how" is the page "/how" read in Ukrainian; English has no prefix. A reader is sent to
 * another language only when they chose it themselves before, never because of a guess.
 */
function localize(req: NextRequest) {
  const url = req.nextUrl.clone(), headers = new Headers(req.headers), first = url.pathname.split("/")[1]!;
  headers.delete("x-locale");
  if (isLocale(first)) {
    url.pathname = url.pathname.slice(first.length + 1) || "/";
    if (first === DEFAULT_LOCALE || PRIVATE.test(url.pathname)) return NextResponse.redirect(url, 308);
    headers.set("x-locale", first);
    return NextResponse.rewrite(url, { request: { headers } });
  }
  if (!PRIVATE.test(url.pathname)) {
    const saved = req.cookies.get("air_lang")?.value;
    if (req.method === "GET" && isLocale(saved) && saved !== DEFAULT_LOCALE) { url.pathname = `/${saved}${url.pathname === "/" ? "" : url.pathname}`; return NextResponse.redirect(url, 307); }
    headers.set("x-locale", DEFAULT_LOCALE);
  }
  return NextResponse.next({ request: { headers } });
}
// No matcher on purpose: with SITE_LOGIN set, files and the API must be closed too.
