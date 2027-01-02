import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { CvExtraction } from "../src/llm/cv-schema.js";
import { TailorOutput } from "../src/llm/tailor-schema.js";
import { cliSchema, extractCvCli, llmMode } from "../src/llm/claude-cli.js";

const sample = readFileSync(new URL("../../../scripts/concierge/sample/extraction.json", import.meta.url), "utf8");

/** A stand-in for the `claude` binary: records its args and stdin, prints a canned reply. */
function fakeClaude(reply: object): { bin: string; dir: string } {
  const dir = mkdtempSync(join(tmpdir(), "fake-claude-"));
  const bin = join(dir, "claude");
  writeFileSync(join(dir, "reply.json"), JSON.stringify(reply));
  writeFileSync(bin, `#!/usr/bin/env node
const fs = require("fs");
fs.writeFileSync(${JSON.stringify(join(dir, "args.json"))}, JSON.stringify(process.argv.slice(2)));
let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  fs.writeFileSync(${JSON.stringify(join(dir, "stdin.txt"))}, input);
  process.stdout.write(fs.readFileSync(${JSON.stringify(join(dir, "reply.json"))}, "utf8"));
});
`);
  chmodSync(bin, 0o755);
  return { bin, dir };
}

it("runs the CLI without tools, sends the CV on stdin and validates the JSON", async () => {
  const f = fakeClaude({ is_error: false, result: "```json\n" + sample + "\n```" });
  const x = await extractCvCli("Олена Тестова, Python developer", { bin: f.bin });
  expect(x.facts.length).toBeGreaterThan(3);
  const args = JSON.parse(readFileSync(join(f.dir, "args.json"), "utf8")) as string[];
  expect(args.slice(0, 5)).toEqual(["-p", "--output-format", "json", "--tools", ""]);
  expect(args).toContain("--json-schema");
  expect(readFileSync(join(f.dir, "stdin.txt"), "utf8")).toContain("Олена Тестова");
});

it("prefers structured_output and rejects errors and wrong shapes", async () => {
  const ok = fakeClaude({ is_error: false, result: "", structured_output: JSON.parse(sample) });
  expect((await extractCvCli("cv", { bin: ok.bin })).skills.length).toBeGreaterThan(0);
  await expect(extractCvCli("cv", { bin: fakeClaude({ is_error: true, terminal_reason: "api_error" }).bin })).rejects.toThrow(/api_error/);
  await expect(extractCvCli("cv", { bin: fakeClaude({ is_error: false, result: "{\"facts\": 1}" }).bin })).rejects.toThrow();
});

it("picks the mode from the environment", () => {
  expect(llmMode({ ANTHROPIC_API_KEY: "k", CLAUDE_CODE_OAUTH_TOKEN: "t" })).toBe("api");
  expect(llmMode({ CLAUDE_CODE_OAUTH_TOKEN: "t" })).toBe("cli");
  expect(llmMode({})).toBe("none");
});

it("sends the schema without a draft address, which the CLI refuses", () => {
  for (const schema of [CvExtraction, TailorOutput]) { const s = JSON.parse(cliSchema(schema)); expect(s.$schema).toBeUndefined(); expect(s.type).toBe("object"); }
});
