import { describe, expect, it } from "vitest";
import { gate } from "./gate";

const basic = (s: string) => `Basic ${Buffer.from(s).toString("base64")}`;

describe("closed test gate", () => {
  it("is open when no login is set", () => expect(gate("/", null, "")).toBeNull());
  it("asks strangers for the password everywhere", () => {
    for (const path of ["/", "/uk/how", "/api/me", "/_next/static/a.js", "/offer/hero.webp", "/robots.txt", "/healthz/x"]) {
      const res = gate(path, null, "team:secret")!;
      expect(res.status).toBe(401);
      expect(res.headers.get("x-robots-tag")).toContain("noindex");
    }
  });
  it("refuses a wrong password and lets the right one in", () => {
    expect(gate("/", basic("team:wrong"), "team:secret")?.status).toBe(401);
    expect(gate("/", "Basic", "team:secret")?.status).toBe(401);
    expect(gate("/", basic("team:secret"), "team:secret")).toBeNull();
  });
  it("leaves the health check open", () => expect(gate("/healthz", null, "team:secret")).toBeNull());
});
