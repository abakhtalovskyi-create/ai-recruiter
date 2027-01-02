import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { z } from "zod/v4";
import type { Job, ProofProfile } from "../types.js";
import { CV_SYSTEM, CvExtraction } from "./cv-schema.js";
import { ANALYSIS_SYSTEM, type AnalysisInput, AnalysisOutput, analysisPrompt } from "../path/analysis.js";
import { type Draft, TAILOR_SYSTEM, TailorOutput, guardDraft, tailorPrompt, templateDraft } from "./tailor-schema.js";

/**
 * Runs the model through the Claude Code CLI in print mode, so testing can use a
 * Claude subscription instead of an API key: create a token once with
 * `claude setup-token` and put it in CLAUDE_CODE_OAUTH_TOKEN. No tools, no project
 * files: the CLI only turns the prompt into JSON matching the schema.
 * For testing with our own data; real users need the API (ANTHROPIC_API_KEY).
 */
export interface CliOpts {
  bin?: string;
  timeoutMs?: number;
  model?: string;
}

/** The CLI checks the schema itself and does not know the address of the newest JSON Schema draft, so it goes without one. */
export function cliSchema(schema: z.ZodType): string {
  const { $schema: _, ...rest } = z.toJSONSchema(schema);
  return JSON.stringify(rest);
}

const unfence = (s: string) => s.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");

export async function claudeCliJson<T>(schema: z.ZodType<T>, system: string, user: string, o: CliOpts = {}): Promise<T> {
  const args = [
    "-p", "--output-format", "json", "--tools", "",
    "--system-prompt", `${system}\n\nAnswer with one JSON object that matches the given schema and nothing else.`,
    "--json-schema", cliSchema(schema),
  ];
  const model = o.model ?? process.env.CLAUDE_CLI_MODEL;
  if (model) args.push("--model", model);
  const out = await new Promise<string>((resolve, reject) => {
    const child = spawn(o.bin ?? process.env.CLAUDE_BIN ?? "claude", args, { cwd: tmpdir(), stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    const timer = setTimeout(() => { child.kill("SIGKILL"); reject(new Error("claude cli timed out")); }, o.timeoutMs ?? 240_000);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => { clearTimeout(timer); reject(e); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout); else reject(new Error(`claude cli exited ${code}: ${stderr.slice(0, 300) || stdout.slice(0, 300)}`));
    });
    child.stdin.end(user);
  });
  const res = JSON.parse(out) as { is_error?: boolean; result?: string; structured_output?: unknown; terminal_reason?: string };
  if (res.is_error) throw new Error(`claude cli: ${res.terminal_reason ?? res.result ?? "error"}`);
  const raw = res.structured_output ?? JSON.parse(unfence(res.result ?? ""));
  return schema.parse(raw);
}

export const extractCvCli = (cvText: string, o?: CliOpts) => claudeCliJson(CvExtraction, CV_SYSTEM, `<cv>\n${cvText}\n</cv>`, o);

/** Reads and compares a lot, so it gets more time than a CV. */
export const analyseCli = (x: AnalysisInput, o?: CliOpts) => claudeCliJson(AnalysisOutput, ANALYSIS_SYSTEM, analysisPrompt(x), { timeoutMs: 480_000, ...o });

export async function tailorCli(p: ProofProfile, job: Job, o?: CliOpts): Promise<Draft> {
  try {
    const d = guardDraft(p, await claudeCliJson(TailorOutput, TAILOR_SYSTEM, tailorPrompt(p, job), o));
    return d.cvLines.length >= 2 ? d : templateDraft(p, job);
  } catch {
    return templateDraft(p, job);
  }
}

/** Which way to call the model: API key wins, then the subscription CLI, else nothing (hand extraction). */
export function llmMode(env: NodeJS.ProcessEnv = process.env): "api" | "cli" | "none" {
  if (env.ANTHROPIC_API_KEY) return "api";
  if (env.CLAUDE_CODE_OAUTH_TOKEN || env.LLM_MODE === "cli") return "cli";
  return "none";
}
