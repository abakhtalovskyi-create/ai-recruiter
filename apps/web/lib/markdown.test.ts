import { expect, it } from "vitest";
import { renderMarkdown } from "./markdown";

it("shows HTML from job data as text and drops non-http links", () => {
  const out = renderMarkdown('| a |\n|---|\n| <img src=x onerror=alert(1)> [x](javascript:alert(1)) [ok](https://djinni.co/jobs/1/) |');
  expect(out).not.toContain("<img");
  expect(out).toContain("&lt;img");
  expect(out).not.toContain('href="javascript');
  expect(out).toContain('href="https://djinni.co/jobs/1/"');
});
