import type { NextConfig } from "next";

// 'unsafe-inline' scripts: Next streams its own inline bootstrap. Everything else stays on our origin.
const dev = process.env.NODE_ENV === "development";
const CSP = [
  "default-src 'self'", `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data:",
  "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'", "form-action 'self' https://secure.wayforpay.com",
].join("; ");
/** The payment page, and only it, opens Paddle's own form. */
const PAY_CSP = CSP.replace("script-src 'self'", "script-src 'self' https://cdn.paddle.com").replace("style-src 'self'", "style-src 'self' https://cdn.paddle.com").replace("connect-src 'self'", "connect-src 'self' https://*.paddle.com").replace("img-src 'self' data:", "img-src 'self' data: https://*.paddle.com") + "; frame-src https://*.paddle.com";

const config: NextConfig = {
  // The workspace packages ship TypeScript sources with NodeNext-style ".js" imports.
  transpilePackages: ["@air/core", "@air/db"],
  serverExternalPackages: ["postgres", "unpdf", "mammoth"],
  output: "standalone" === process.env.NEXT_OUTPUT ? "standalone" : undefined,
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false, serverActions: { bodySizeLimit: "10mb" } },
  async headers() {
    return [{ source: "/((?!pay$).*)", headers: [{ key: "Content-Security-Policy", value: CSP }] }, { source: "/pay", headers: [{ key: "Content-Security-Policy", value: PAY_CSP }] }, { source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "same-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ] }];
  },
  webpack: (cfg) => {
    cfg.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    return cfg;
  },
};
export default config;
