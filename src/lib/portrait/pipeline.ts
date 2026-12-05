/**
 * Generate → score → keep the best, with bounded regeneration.
 *
 * Round 1 generates `initialCount` candidates from the character sheet. Each
 * candidate gets one vision-judge call (bbox + checks 4–7 + style, coherence
 * and depth gates), automatic
 * checks 1–3 from the bbox and outline segmentation, and one subtraction call
 * (original + Norm-erased copy). If none meets the publish bar, the next
 * round regenerates `retryCount` candidates with feedback naming the best
 * candidate's failed checks, until `maxRounds` or `maxImages` is reached.
 * If still nothing passes, the best-scoring candidate is returned flagged,
 * so the daily entry never fails because of the critic.
 */
import path from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import type { Box, FigureMasks } from "./mask";
import type { PortraitPlan } from "./plan";
import { buildJudgePrompt, buildPortraitPrompt, buildSubtractionPrompt, feedbackFor, parseJudgeReply, parseSubtractionReply } from "./prompt";
import { compareScores, computeAutoMetrics, scoreCandidate, type CandidateScore, type JudgeVerdict, type SubtractionVerdict } from "./score";

export interface ImageGenerator {
  /** Generate `count` images for `prompt` using `referenceFile`; returns written file paths. */
  generate(req: { prompt: string; referenceFile: string; count: number; outputBase: string }): Promise<string[]>;
}

export interface VisionJudge {
  ask(req: { prompt: string; files: string[] }): Promise<{ text: string; model: string }>;
}

export interface ScoringTools {
  /** Segment Norm inside the (padded) box; null if the crop can't be read. */
  segment(file: string, box: Box): Promise<FigureMasks | null>;
  erase(file: string, box: Box, outFile: string): Promise<void>;
  /** Optional zoomed detail view of Norm and the surface under him (anatomy + shadow re-check). */
  crop?(file: string, box: Box, outFile: string): Promise<void>;
  reference: FigureMasks;
}

export interface PipelineBudget {
  initialCount: number;
  retryCount: number;
  maxRounds: number;
  maxImages: number;
  /** No new regeneration round starts after this much wall time (keeps the cron turn well under OpenClaw's 15-minute quiet-tool watchdog). */
  maxWallMs: number;
}

export const DEFAULT_BUDGET: PipelineBudget = { initialCount: 4, retryCount: 2, maxRounds: 3, maxImages: 8, maxWallMs: 300_000 };

export interface CandidateRecord {
  file: string;
  round: number;
  score: CandidateScore | null;
  judge?: JudgeVerdict & { model: string };
  subtraction?: SubtractionVerdict & { model?: string };
  error?: string;
}

export interface RoundRecord {
  round: number;
  promptFile: string;
  requested: number;
  generated: number;
  feedback: string[];
  error?: string;
}

export interface PipelineResult {
  chosen: CandidateRecord | null;
  chosenPrompt: string | null;
  publishable: boolean;
  flagged: boolean;
  flagReason: string | null;
  candidates: CandidateRecord[];
  rounds: RoundRecord[];
  calls: { imageCalls: number; imagesGenerated: number; visionCalls: number };
}

export interface PipelineOptions {
  plan: PortraitPlan;
  normDescription: string;
  sheetFile: string;
  workDir: string;
  budget?: PipelineBudget;
  log?: (message: string) => void;
}

export interface PipelineDeps {
  generator: ImageGenerator;
  judge: VisionJudge;
  tools: ScoringTools;
}

async function scoreOne(
  file: string,
  round: number,
  plan: PortraitPlan,
  deps: PipelineDeps,
  calls: PipelineResult["calls"]
): Promise<CandidateRecord> {
  const record: CandidateRecord = { file, round, score: null };
  try {
    calls.visionCalls++;
    const judgeReply = await deps.judge.ask({ prompt: buildJudgePrompt(plan), files: [file] });
    const verdict = parseJudgeReply(judgeReply.text);
    record.judge = { ...verdict, model: judgeReply.model };
    let subtraction: SubtractionVerdict = { sceneCarriesPoem: false, normAddsSomething: false, notes: "Norm not found; subtraction skipped" };
    let figure: FigureMasks | null = null;
    if (verdict.bbox) {
      figure = await deps.tools.segment(file, verdict.bbox);
      const erased = file.replace(/(\.[a-z]+)?$/i, ".erased.png");
      await deps.tools.erase(file, verdict.bbox, erased);
      const files = [file, erased];
      if (deps.tools.crop) {
        const detail = file.replace(/(\.[a-z]+)?$/i, ".detail.png");
        await deps.tools.crop(file, verdict.bbox, detail);
        files.push(detail);
      }
      calls.visionCalls++;
      const subReply = await deps.judge.ask({ prompt: buildSubtractionPrompt(plan, files.length === 3), files });
      subtraction = parseSubtractionReply(subReply.text);
      record.subtraction = { ...subtraction, model: subReply.model };
    } else {
      record.subtraction = subtraction;
    }
    const metrics = computeAutoMetrics(verdict.bbox, figure, deps.tools.reference);
    record.score = scoreCandidate(metrics, verdict, subtraction, { foregroundWitness: Boolean(plan.shot.foregroundWitness) });
  } catch (error) {
    record.error = error instanceof Error ? error.message : String(error);
  }
  return record;
}

/** Best first; unscored candidates sort last in generation order. */
export function rankCandidates(candidates: CandidateRecord[]): CandidateRecord[] {
  return [...candidates].sort((a, b) => {
    if (a.score && b.score) return compareScores(a.score, b.score);
    if (a.score) return -1;
    if (b.score) return 1;
    return 0;
  });
}

export async function runPortraitPipeline(options: PipelineOptions, deps: PipelineDeps): Promise<PipelineResult> {
  const budget = options.budget ?? DEFAULT_BUDGET;
  const log = options.log ?? (() => {});
  mkdirSync(options.workDir, { recursive: true });
  const calls = { imageCalls: 0, imagesGenerated: 0, visionCalls: 0 };
  const candidates: CandidateRecord[] = [];
  const rounds: RoundRecord[] = [];
  const prompts = new Map<number, string>();
  let feedback: string[] = [];

  const startedAt = Date.now();
  for (let round = 1; round <= budget.maxRounds; round++) {
    if (round > 1 && Date.now() - startedAt > budget.maxWallMs) {
      log(`round ${round}: skipped, wall-time budget of ${Math.round(budget.maxWallMs / 1000)}s used`);
      break;
    }
    const remaining = budget.maxImages - calls.imagesGenerated;
    const count = Math.min(round === 1 ? budget.initialCount : budget.retryCount, remaining);
    if (count <= 0) break;
    const prompt = buildPortraitPrompt(options.plan, options.normDescription, feedback);
    prompts.set(round, prompt);
    const promptFile = path.join(options.workDir, `round-${round}-prompt.txt`);
    writeFileSync(promptFile, prompt + "\n");
    const roundRecord: RoundRecord = { round, promptFile, requested: count, generated: 0, feedback };
    rounds.push(roundRecord);
    log(`round ${round}: generating ${count}`);
    let files: string[] = [];
    try {
      calls.imageCalls++;
      files = await deps.generator.generate({
        prompt,
        referenceFile: options.sheetFile,
        count,
        outputBase: path.join(options.workDir, `round-${round}.png`)
      });
    } catch (error) {
      roundRecord.error = error instanceof Error ? error.message : String(error);
      log(`round ${round}: generation failed: ${roundRecord.error}`);
    }
    roundRecord.generated = files.length;
    calls.imagesGenerated += files.length;
    if (files.length === 0) {
      // A failed generation still spends a round; a second consecutive failure ends the run.
      if (rounds.length >= 2 && rounds[rounds.length - 2].generated === 0) break;
      continue;
    }
    const scored = await Promise.all(files.map((file) => scoreOne(file, round, options.plan, deps, calls)));
    candidates.push(...scored);
    const best = rankCandidates(candidates)[0];
    if (best.score?.publishable) break;
    feedback = best.score ? feedbackFor(best.score, options.plan, best.judge?.coherenceNotes) : [];
    log(`round ${round}: best ${best.score ? `${best.score.passed}/7` : "unscored"}; feedback ${feedback.length}`);
  }

  const chosen = rankCandidates(candidates)[0] ?? null;
  const publishable = Boolean(chosen?.score?.publishable);
  let flagReason: string | null = null;
  if (!chosen) flagReason = "no portrait could be generated";
  else if (!chosen.score) flagReason = `no candidate could be scored (${chosen.error ?? "unknown error"})`;
  else if (!publishable) {
    const parts = [...chosen.score.failed.map((id) => `check ${id}`)];
    if (!chosen.score.subtraction.pass) parts.push("subtraction test");
    if (!chosen.score.styleOk) parts.push("style");
    if (!chosen.score.singleNorm) parts.push("single Norm");
    if (!chosen.score.coherence.pass) parts.push("scene coherence");
    if (!chosen.score.depth.pass) parts.push("depth");
    flagReason = `best candidate missed the publish bar: ${chosen.score.passed}/7; failed ${parts.join(", ")}`;
  }
  return {
    chosen,
    chosenPrompt: chosen ? (prompts.get(chosen.round) ?? null) : null,
    publishable,
    flagged: !publishable,
    flagReason,
    candidates,
    rounds,
    calls
  };
}
