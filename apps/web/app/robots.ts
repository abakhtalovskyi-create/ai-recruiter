import type { MetadataRoute } from "next";
import { LOCALES } from "@air/core";

const url = process.env.APP_URL ?? "";
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/app", "/admin", "/api", "/pay", "/auth", "/reset", ...Object.keys(LOCALES).map((l) => `/${l}/reset`)] }, ...(url && { sitemap: `${url}/sitemap.xml` }) };
}
