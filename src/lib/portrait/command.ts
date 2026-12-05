/**
 * `content:portrait` logic, separated from the CLI so the integration test
 * can run it end to end against a temp repo with mocked model clients.
 */
import path from "node:path";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { segmentOutlinedFigure } from "./mask";
import { planPortrait, rotationPicks, validateSceneBrief, type PortraitPlan, type RotationPicks, type SceneBrief } from "./plan";
import { buildPortraitPrompt } from "./prompt";
import { runPortraitPipeline, DEFAULT_BUDGET, type ImageGenerator, type PipelineBudget, type PipelineResult, type ScoringTools, type VisionJudge } from "./pipeline";
import { detailBox, loadRgbCrop, padBox, writeCrop, writeErased, writePng } from "./raster";

export const SHEET_PATH = "portrait/norm-character-sheet.png";
export const REFERENCE_PATH = "portrait/norm-reference.png";
export const DEFAULT_NORM_TXT = "/Users/norm/.openclaw/workspace/avatars/norm.txt";

export const portraitPaths = (date: string) => ({
  brief: `memory/portrait-brief-${date}.json`,
  record: `memory/portrait-${date}.json`,
  prompt: `prompts/${date}-prompt.txt`,
  portrait: `images/${date}-norm.png`,
  workDir: `.portrait-work/${date}`
});

export interface PortraitCommandOptions {
  repoRoot: string;
  briefPath: string;
  mode: "plan-only" | "dry-run" | "yes";
  outDir?: string;
  normTxtPath?: string;
  budget?: PipelineBudget;
  log?: (message: string) => void;
}

export interface PortraitCommandDeps {
  generator: ImageGenerator;
  judge: VisionJudge;
}

export interface PortraitCommandResult {
  ok: boolean;
  exitCode: number;
  summary: Record<string, unknown>;
}

/** Rotation picks of earlier days, read from committed `memory/portrait-*.json` records. */
export function readRecentPicks(repoRoot: string, date: string, limit = 7): RotationPicks[] {
  const dir = path.join(repoRoot, "memory");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /^portrait-\d{4}-\d{2}-\d{2}\.json$/.test(f) && f.slice(9, 19) < date)
    .sort()
    .slice(-limit)
    .flatMap((f) => {
      try {
        const picks = JSON.parse(readFileSync(path.join(dir, f), "utf8"))?.plan?.picks;
        return picks && typeof picks.shot === "string" ? [picks as RotationPicks] : [];
      } catch {
        return [];
      }
    });
}

export function readNormDescription(file: string): string {
  if (!existsSync(file)) throw new Error(`canonical Norm description not found: ${file}`);
  const text = readFileSync(file, "utf8").trim();
  if (!text) throw new Error(`canonical Norm description is empty: ${file}`);
  return text;
}

function summarizeCandidate(c: PipelineResult["candidates"][number], workDir: string) {
  return {
    file: path.relative(workDir, c.file) || c.file,
    round: c.round,
    passed: c.score?.passed ?? null,
    publishable: c.score?.publishable ?? false,
    subtraction: c.score?.subtraction ?? null,
    styleOk: c.score?.styleOk ?? null,
    singleNorm: c.score?.singleNorm ?? null,
    normCount: c.judge?.normCount ?? null,
    coherence: c.score?.coherence ?? null,
    depth: c.score?.depth ?? null,
    coherenceNotes: c.judge?.coherenceNotes ?? null,
    legCount: c.judge?.legCount ?? null,
    detailLegCount: c.subtraction?.detailLegCount ?? null,
    secondCallSkipped: Boolean(c.subtraction?.skipped),
    failed: c.score?.failed ?? null,
    checks: c.score?.checks ?? null,
    metrics: c.score?.metrics ?? null,
    bbox: c.judge?.bbox ?? null,
    judgeModel: c.judge?.model ?? null,
    judgeNotes: c.judge?.notes ?? null,
    subtractionNotes: c.subtraction?.notes ?? null,
    error: c.error ?? null
  };
}

export function buildRecord(plan: PortraitPlan, result: PipelineResult, workDir: string, budget: PipelineBudget) {
  const status = !result.chosen ? "failed" : result.publishable ? "passed" : "flagged";
  return {
    version: 3,
    date: plan.date,
    status,
    flagged: result.flagged,
    flagReason: result.flagReason,
    nearMiss: result.nearMiss,
    stopReason: result.stopReason,
    plan: {
      picks: rotationPicks(plan),
      shot: plan.shot.prompt,
      position: plan.position.prompt,
      role: plan.role.prompt,
      facing: plan.facing.prompt,
      expression: plan.expression,
      action: plan.action,
      placement: plan.placement,
      foregroundWitness: Boolean(plan.shot.foregroundWitness)
    },
    brief: plan.brief,
    sheet: SHEET_PATH,
    reference: REFERENCE_PATH,
    budget,
    calls: result.calls,
    rounds: result.rounds.map((r) => ({ ...r, promptFile: path.relative(workDir, r.promptFile) })),
    chosen: result.chosen ? summarizeCandidate(result.chosen, workDir) : null,
    candidates: result.candidates.map((c) => summarizeCandidate(c, workDir))
  };
}

export async function scoringTools(repoRoot: string): Promise<ScoringTools> {
  const reference = segmentOutlinedFigure(await loadRgbCrop(path.join(repoRoot, REFERENCE_PATH), null));
  return {
    reference,
    segment: async (file, box) => segmentOutlinedFigure(await loadRgbCrop(file, padBox(box, 0.05))),
    erase: (file, box, outFile) => writeErased(file, padBox(box, 0.08), outFile),
    crop: (file, box, outFile) => writeCrop(file, detailBox(box), outFile)
  };
}

export async function runPortraitCommand(options: PortraitCommandOptions, deps: PortraitCommandDeps | null): Promise<PortraitCommandResult> {
  const fail = (error: string, exitCode = 1): PortraitCommandResult => ({ ok: false, exitCode, summary: { ok: false, error } });
  const briefFile = path.resolve(options.repoRoot, options.briefPath);
  if (!existsSync(briefFile)) return fail(`brief not found: ${options.briefPath}`, 2);
  let brief: SceneBrief;
  try {
    brief = JSON.parse(readFileSync(briefFile, "utf8"));
  } catch (error) {
    return fail(`brief is not valid JSON: ${error instanceof Error ? error.message : String(error)}`, 2);
  }
  const errors = validateSceneBrief(brief);
  if (errors.length > 0) return fail(`invalid brief: ${errors.join("; ")}`, 2);

  const date = brief.date;
  const paths = portraitPaths(date);
  const plan = planPortrait(brief, readRecentPicks(options.repoRoot, date));
  let normDescription: string;
  try {
    normDescription = readNormDescription(options.normTxtPath ?? DEFAULT_NORM_TXT);
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }

  if (options.mode === "plan-only") {
    return {
      ok: true,
      exitCode: 0,
      summary: { ok: true, mode: "plan-only", date, picks: rotationPicks(plan), action: plan.action, expression: plan.expression, prompt: buildPortraitPrompt(plan, normDescription) }
    };
  }
  if (!deps) return fail("model clients are required unless --plan-only");
  if (options.mode === "yes" && existsSync(path.join(options.repoRoot, paths.portrait))) {
    return fail(`${paths.portrait} already exists; refusing to overwrite a published portrait`, 3);
  }
  for (const rel of [SHEET_PATH, REFERENCE_PATH]) {
    if (!existsSync(path.join(options.repoRoot, rel))) return fail(`missing ${rel}`);
  }

  const workDir = path.resolve(options.repoRoot, options.outDir ?? paths.workDir);
  mkdirSync(workDir, { recursive: true });
  const budget = options.budget ?? DEFAULT_BUDGET;
  const tools = await scoringTools(options.repoRoot);
  const result = await runPortraitPipeline(
    { plan, normDescription, sheetFile: path.join(options.repoRoot, SHEET_PATH), workDir, budget, log: options.log },
    { generator: deps.generator, judge: deps.judge, tools }
  );
  const record = buildRecord(plan, result, workDir, budget);
  writeFileSync(path.join(workDir, "record.json"), JSON.stringify(record, null, 2) + "\n");

  if (!result.chosen || !result.chosenPrompt) {
    return { ok: false, exitCode: 1, summary: { ok: false, date, status: "failed", error: result.flagReason, calls: result.calls, workDir } };
  }
  const bestFile = path.join(workDir, "best.png");
  await writePng(result.chosen.file, bestFile);
  writeFileSync(path.join(workDir, "best-prompt.txt"), result.chosenPrompt + "\n");

  const installed: string[] = [];
  if (options.mode === "yes") {
    copyFileSync(bestFile, path.join(options.repoRoot, paths.portrait));
    writeFileSync(path.join(options.repoRoot, paths.prompt), result.chosenPrompt + "\n");
    writeFileSync(path.join(options.repoRoot, paths.record), JSON.stringify(record, null, 2) + "\n");
    installed.push(paths.portrait, paths.prompt, paths.record);
  }
  const s = result.chosen.score;
  return {
    ok: true,
    exitCode: 0,
    summary: {
      ok: true,
      mode: options.mode,
      date,
      status: record.status,
      flagged: result.flagged,
      flagReason: result.flagReason,
      nearMiss: result.nearMiss,
      stopReason: result.stopReason,
      passed: s ? `${s.passed}/7` : null,
      subtraction: s?.subtraction.pass ?? null,
      styleOk: s?.styleOk ?? null,
      singleNorm: s?.singleNorm ?? null,
      coherence: s?.coherence.pass ?? null,
      depth: s?.depth.pass ?? null,
      failedChecks: s?.failed ?? null,
      picks: rotationPicks(plan),
      calls: result.calls,
      best: path.relative(options.repoRoot, bestFile),
      record: options.mode === "yes" ? paths.record : path.relative(options.repoRoot, path.join(workDir, "record.json")),
      installed
    }
  };
}
