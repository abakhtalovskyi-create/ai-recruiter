import type { NextConfig } from "next";

const config: NextConfig = {
  // The workspace packages ship TypeScript sources with NodeNext-style ".js" imports.
  transpilePackages: ["@air/core", "@air/db"],
  serverExternalPackages: ["postgres", "unpdf", "mammoth"],
  output: "standalone" === process.env.NEXT_OUTPUT ? "standalone" : undefined,
  experimental: { serverActions: { bodySizeLimit: "10mb" } },
  webpack: (cfg) => {
    cfg.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    return cfg;
  },
};
export default config;
