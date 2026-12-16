/**
 * Generate a month landscape: images/YYYY-MM-landscape.png.
 *
 *   bun run content:landscape YYYY-MM --plan-only --pretty   # month entries + prompt, no model calls
 *   bun run content:landscape YYYY-MM --pretty               # generate + judge candidates, write nothing
 *   bun run content:landscape YYYY-MM --yes --pretty         # also write the best passing candidate
 *
 * Needs prompts/YYYY-MM-landscape-brief.json ({ theme, scene, norm }) written
 * from the month's entries. Uses the Google image models through
 * "openclaw infer image generate" and the Gemini vision judge chain.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { failJson, parseCliArgs, printJson } from "../lib/cli";
import { entriesForMonth } from "../lib/content";
import { monthSlugPattern } from "../lib/dates";
import { sitePaths } from "../lib/paths";
import {
  LANDSCAPE_IMAGE_MODELS, LANDSCAPE_JUDGE_PROMPT, buildLandscapePrompt, landscapeProblems, landscapeScore,
  parseLandscapeBrief, parseLandscapeVerdict, type LandscapeVerdict
} from "../lib/landscape";
import { geminiJudge, parseCliJson, spawnRunner } from "../lib/portrait/openclaw";

const argv = Bun.argv.slice(2);
const planOnly = argv.includes("--plan-only");
const options = parseCliArgs(argv.filter((a) => a !== "--plan-only"));
const month = options.positional[0];
const ROUNDS = 3;
const PER_ROUND = 2;

if (!month || !monthSlugPattern.test(month)) {
  failJson("Usage: bun run content:landscape YYYY-MM [--plan-only] [--yes] [--pretty]", 2, options.pretty);
}

const briefPath = path.join(sitePaths.repoRoot, "prompts", month + "-landscape-brief.json");
const promptPath = path.join(sitePaths.repoRoot, "prompts", month + "-landscape-prompt.txt");
const outPath = path.join(sitePaths.images, month + "-landscape.png");
const entries = entriesForMonth(month);
if (entries.length === 0) failJson("No entries found for " + month + ".", 1, options.pretty);

if (!fs.existsSync(briefPath)) {
  if (planOnly) {
    printJson({ ok: true, month, entries: entries.length, brief: null, briefPath: path.relative(sitePaths.repoRoot, briefPath),
      sentiments: entries.map((e) => e.slug + ": " + e.sentiment) }, options.pretty);
    process.exit(0);
  }
  failJson("Missing " + path.relative(sitePaths.repoRoot, briefPath) + " ({ theme, scene, norm } from the month's entries).", 1, options.pretty);
}

const brief = parseLandscapeBrief(fs.readFileSync(briefPath, "utf8"), month);
const prompt = buildLandscapePrompt(brief);

if (planOnly) {
  printJson({ ok: true, month, entries: entries.length, theme: brief.theme, prompt,
    sentiments: entries.map((e) => e.slug + ": " + e.sentiment) }, options.pretty);
  process.exit(0);
}

const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "norman-world-landscape-" + month + "-"));
const judge = geminiJudge(spawnRunner, undefined, 180_000);
interface Candidate { file: string; model: string; verdict?: LandscapeVerdict; problems: string[]; score: number; judgeModel?: string }
const candidates: Candidate[] = [];

async function generateOne(index: number): Promise<{ file: string; model: string } | null> {
  for (const model of LANDSCAPE_IMAGE_MODELS) {
    const base = path.join(workDir, "candidate-" + index + ".png");
    const result = await spawnRunner([
      "infer", "image", "generate", "--model", model, "--prompt", prompt,
      "--aspect-ratio", "16:9", "--resolution", "2K", "--count", "1",
      "--output", base, "--timeout-ms", "210000", "--json"
    ], null, 240_000);
    try {
      if (result.code !== 0) throw new Error("exit " + result.code);
      const json = parseCliJson(result.stdout);
      const file = json.ok ? json.outputs?.[0]?.path : undefined;
      if (typeof file === "string" && fs.existsSync(file)) return { file, model };
    } catch (error) {
      console.error(model + ": " + (error instanceof Error ? error.message : String(error)) + " " + (result.stderr || "").slice(0, 200));
    }
  }
  return null;
}

let best: Candidate | undefined;
for (let round = 0; round < ROUNDS && !best; round++) {
  const made = await Promise.all(Array.from({ length: PER_ROUND }, (_, i) => generateOne(round * PER_ROUND + i)));
  for (const item of made) {
    if (!item) continue;
    const candidate: Candidate = { ...item, problems: [], score: -99 };
    try {
      const answer = await judge.ask({ prompt: LANDSCAPE_JUDGE_PROMPT, files: [item.file] });
      candidate.verdict = parseLandscapeVerdict(answer.text);
      candidate.judgeModel = answer.model;
      candidate.problems = landscapeProblems(candidate.verdict);
      candidate.score = landscapeScore(candidate.verdict);
    } catch (error) {
      candidate.problems = ["judge failed: " + (error instanceof Error ? error.message : String(error)).slice(0, 200)];
    }
    candidates.push(candidate);
  }
  best = candidates.filter((c) => c.problems.length === 0).sort((a, b) => b.score - a.score)[0];
}

if (best && options.yes && !options.dryRun) {
  // Site size and format: PNG, 1376 px wide (the Feb-May standard).
  const sips = spawnSync("sips", ["-s", "format", "png", "--resampleWidth", "1376", best.file, "--out", outPath], { encoding: "utf8" });
  if (sips.status !== 0) failJson("sips failed: " + sips.stderr, 1, options.pretty);
  fs.writeFileSync(promptPath, prompt + "\n");
}

printJson({
  ok: Boolean(best),
  month,
  theme: brief.theme,
  workDir,
  selected: best?.file ?? null,
  wrote: best && options.yes && !options.dryRun ? [path.relative(sitePaths.repoRoot, outPath), path.relative(sitePaths.repoRoot, promptPath)] : [],
  candidates: candidates.map((c) => ({ file: c.file, model: c.model, judge: c.judgeModel, score: c.score, problems: c.problems, verdict: c.verdict }))
}, options.pretty);
if (!best) process.exit(1);
