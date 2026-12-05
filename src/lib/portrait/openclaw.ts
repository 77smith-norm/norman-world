/**
 * Live clients: image generation and the vision judge through the OpenClaw
 * CLI (`openclaw infer ...`), using Norm's saved provider auth.
 *
 * - Generation stays on `xai/grok-imagine-image` (edit/reference mode with the
 *   character sheet), pinned to aspect ratio 1:1 and resolution 1K.
 * - The judge uses the agents.defaults.imageModel chain: Gemini 4 Hydrogen,
 *   falling back to Gemini 3.1 Pro Preview, thinking high. No xAI in the
 *   judge chain.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import type { ImageGenerator, VisionJudge } from "./pipeline";

export const PORTRAIT_IMAGE_MODEL = "xai/grok-imagine-image";
export const JUDGE_MODEL_CHAIN = ["google/gemini-4-hydrogen", "google/gemini-3.1-pro-preview"] as const;

export function openclawBin(): string {
  if (process.env.OPENCLAW_BIN) return process.env.OPENCLAW_BIN;
  const launcher = "/Users/norm/bin/openclaw";
  return existsSync(launcher) ? launcher : "openclaw";
}

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

export type Runner = (args: string[], stdin: string | null, timeoutMs: number) => Promise<RunResult>;

/**
 * The OpenClaw CLI prints nothing under a test runner's env (VITEST*,
 * NODE_ENV=test), so strip those before spawning it; otherwise a live-judge
 * test sees exit 0 with empty stdout.
 */
export function childEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(env)) {
    if (key.startsWith("VITEST") || key === "TEST") continue;
    if (key === "NODE_ENV" && value === "test") continue;
    out[key] = value;
  }
  return out;
}

export const spawnRunner: Runner = (args, stdin, timeoutMs) =>
  new Promise((resolve) => {
    const child = spawn(openclawBin(), args, { stdio: ["pipe", "pipe", "pipe"], env: childEnv() });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGTERM"), timeoutMs);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, stderr });
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ code: 1, stdout, stderr: stderr + String(error) });
    });
    if (stdin !== null) child.stdin.end(stdin);
    else child.stdin.end();
  });

/** Parse `openclaw ... --json` output (tolerates a leading banner line). */
export function parseCliJson(stdout: string): Record<string, any> {
  const start = stdout.indexOf("{");
  if (start < 0) throw new Error("no JSON in openclaw output");
  return JSON.parse(stdout.slice(start));
}

/** `usage.cost.total` from `openclaw ... --json`, when the provider reports it. */
export function reportedCost(json: Record<string, any>): number | undefined {
  const v = json?.usage?.cost?.total;
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

export function grokImagineGenerator(runner: Runner = spawnRunner, timeoutMs = 240_000): ImageGenerator {
  return {
    async generate({ prompt, referenceFile, count, outputBase }) {
      const args = [
        "infer", "image", "edit",
        "--model", PORTRAIT_IMAGE_MODEL,
        "--file", referenceFile,
        "--prompt", prompt,
        "--aspect-ratio", "1:1",
        "--resolution", "1K",
        "--count", String(count),
        "--output", outputBase,
        "--timeout-ms", String(timeoutMs - 30_000),
        "--json"
      ];
      const result = await runner(args, null, timeoutMs);
      if (result.code !== 0) throw new Error(`image edit exited ${result.code}: ${(result.stderr || result.stdout).slice(0, 400)}`);
      const json = parseCliJson(result.stdout);
      if (!json.ok) throw new Error(`image edit failed: ${JSON.stringify(json.error ?? json).slice(0, 400)}`);
      const files = (json.outputs ?? []).map((o: { path?: string }) => o.path).filter((p: unknown): p is string => typeof p === "string");
      if (files.length === 0) throw new Error("image edit returned no files");
      return { files, costUsd: reportedCost(json) };
    }
  };
}

export function geminiJudge(runner: Runner = spawnRunner, chain: readonly string[] = JUDGE_MODEL_CHAIN, timeoutMs = 90_000): VisionJudge {
  return {
    async ask({ prompt, files }) {
      const errors: string[] = [];
      for (const model of chain) {
        const args = ["infer", "model", "run", "--gateway", "--model", model, "--thinking", "high", "--prompt-stdin", "--json"];
        for (const file of files) args.push("--file", file);
        const result = await runner(args, prompt, timeoutMs);
        try {
          if (result.code !== 0) throw new Error(`exit ${result.code}: ${(result.stderr || result.stdout).slice(0, 300)}`);
          const json = parseCliJson(result.stdout);
          const text = json.outputs?.[0]?.text;
          if (!json.ok || typeof text !== "string" || !text.trim()) throw new Error(`no text: ${JSON.stringify(json.error ?? {}).slice(0, 300)}`);
          return { text, model, costUsd: reportedCost(json) };
        } catch (error) {
          errors.push(`${model}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      throw new Error(`vision judge failed on every model: ${errors.join(" | ")}`);
    }
  };
}
