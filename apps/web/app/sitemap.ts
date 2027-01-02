import type { MetadataRoute } from "next";
import { promiseFromEnv } from "@air/db";
import { everyLanguage } from "@/lib/i18n";

/** Every public page in every language, each pointing at the others. */
export const dynamic = "force-dynamic";
export default function sitemap(): MetadataRoute.Sitemap {
  const url = process.env.APP_URL ?? "";
  return ["/", "/how", "/results", "/about", "/register", "/terms", "/refund", "/privacy", ...(promiseFromEnv().on ? ["/guarantee"] : [])].flatMap((path) => {
    const { "x-default": main, ...rest } = everyLanguage(path), languages = Object.fromEntries(Object.entries({ "x-default": main, ...rest }).map(([l, p]) => [l, url + p]));
    return [...new Set(Object.values(rest))].map((p) => ({ url: url + p, alternates: { languages } }));
  });
}
