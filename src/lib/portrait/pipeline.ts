/**
 * Generate → score → keep the best, with bounded, cost-capped regeneration.
 *
 * Round 1 generates `initialCount` candidates from the character sheet.
 * Candidates are scored one at a time, cheapest first:
 *   1. one vision-judge call (bbox, checks 4–7, style, coherence, depth, legs)
 *      plus the free automatic checks 1–3 and the depth proxy;
 *   2. only if the candidate could still publish (or be a near miss), a second
 *      call with the Norm-erased copy and a zoomed detail crop (subtraction
 *      test, anatomy/legs and shadow re-check).
 * Scoring stops at the first publishable candidate. If none publishes but the
 * best is a near miss (no hard issue, at most 3 minor ones), it is accepted as passed
 * instead of regenerating. Otherwise the next round regenerates
 * `retryCount` with feedback naming the failed checks and the judge's own
 * notes. Hard caps: `maxRounds`, `maxImages`, `maxImageCalls`,
 * `maxVisionCalls` and `maxWallMs`. If nothing passes, the best candidate is
 * returned flagged, so the daily entry never fails because of the critic.
 */
import path from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import type { Box, FigureMasks } from "./mask";
import type { PortraitPlan } from "./plan";
import { buildJudgePrompt, buildPortraitPrompt, buildSubtractionPrompt, feedbackFor, parseJudgeReply, parseSubtractionReply, withRoundSingleNormGuard } from "./prompt";
import { acceptanceIssues, compareScores, computeAutoMetrics, isNearMiss, scoreCandidate, worthSecondCall, type CandidateScore, type JudgeVerdict, type SubtractionVerdict } from "./score";

export interface GenerateResult {
  files: string[];
  /** Provider-reported cost in USD, when the CLI reports it. */
  costUsd?: number;
}

export interface ImageGenerator {
  /** Generate `count` images for `prompt` using `referenceFile`; returns written file paths (or files + cost). */
  generate(req: { prompt: string; referenceFile: string; count: number; outputBase: string }): Promise<string[] | GenerateResult>;
}

export interface VisionJudge {
  ask(req: { prompt: string; files: string[] }): Promise<{ text: string; model: string; costUsd?: number }>;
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
  /** Hard cap on image-generation CLI calls per run. */
  maxImageCalls: number;
  /** Hard cap on vision-judge calls per run (judge + subtraction/detail). */
  maxVisionCalls: number;
  /** No new regeneration round starts after this much wall time (keeps the cron turn well under OpenClaw's 15-minute quiet-tool watchdog). */
  maxWallMs: number;
}

/**
 * 2026-12-05: was 4 + 2 + 2 images and up to 16 vision calls, and every run from
 * 11/30 to 12/04 spent all of it. Now 2 + 2 images, at most 2 image calls and
 * 8 vision calls; typical runs stop after round 1.
 */
export const DEFAULT_BUDGET: PipelineBudget = { initialCount: 2, retryCount: 2, maxRounds: 2, maxImages: 4, maxImageCalls: 2, maxVisionCalls: 8, maxWallMs: 300_000 };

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
  /** Publishable, or an accepted near miss (2026-12-07). The record status is "passed" when true. */
  accepted: boolean;
  flagged: boolean;
  flagReason: string | null;
  candidates: CandidateRecord[];
  rounds: RoundRecord[];
  calls: Calls;
  /** The chosen candidate is an accepted near miss: no hard issue, at most 3 minor ones. */
  nearMiss: boolean;
  stopReason: string;
}

export interface Calls {
  imageCalls: number;
  imagesGenerated: number;
  visionCalls: number;
  /** Second calls skipped because the candidate could not clear the bar. */
  visionCallsSkipped: number;
  /** Sum of provider-reported costs (USD); calls that report none add nothing. */
  reportedCostUsd: number;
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

class CapReached extends Error {}

async function ask(deps: PipelineDeps, calls: Calls, budget: PipelineBudget, req: { prompt: string; files: string[] }) {
  if (calls.visionCalls >= budget.maxVisionCalls) throw new CapReached(`vision-call cap (${budget.maxVisionCalls}) reached; not scored`);
  calls.visionCalls++;
  const reply = await deps.judge.ask(req);
  if (typeof reply.costUsd === "number") calls.reportedCostUsd += reply.costUsd;
  return reply;
}

async function scoreOne(
  file: string,
  round: number,
  plan: PortraitPlan,
  deps: PipelineDeps,
  calls: Calls,
  budget: PipelineBudget
): Promise<CandidateRecord> {
  const record: CandidateRecord = { file, round, score: null };
  const context = { foregroundWitness: Boolean(plan.shot.foregroundWitness) };
  try {
    const judgeReply = await ask(deps, calls, budget, { prompt: buildJudgePrompt(plan), files: [file] });
    const verdict = parseJudgeReply(judgeReply.text);
    record.judge = { ...verdict, model: judgeReply.model };
    let subtraction: SubtractionVerdict = { sceneCarriesPoem: false, normAddsSomething: false, notes: "Norm not found; subtraction skipped", skipped: true };
    let figure: FigureMasks | null = null;
    if (verdict.bbox) {
      figure = await deps.tools.segment(file, verdict.bbox);
      const metrics = computeAutoMetrics(verdict.bbox, figure, deps.tools.reference);
      if (!worthSecondCall(metrics, verdict, context)) {
        calls.visionCallsSkipped++;
        subtraction = { sceneCarriesPoem: false, normAddsSomething: false, notes: "skipped: cannot clear the bar on the first call", skipped: true };
      } else if (calls.visionCalls >= budget.maxVisionCalls) {
        subtraction = { sceneCarriesPoem: false, normAddsSomething: false, notes: `skipped: vision-call cap (${budget.maxVisionCalls}) reached`, skipped: true };
      } else {
        const erased = file.replace(/(\.[a-z]+)?$/i, ".erased.png");
        await deps.tools.erase(file, verdict.bbox, erased);
        const files = [file, erased];
        if (deps.tools.crop) {
          const detail = file.replace(/(\.[a-z]+)?$/i, ".detail.png");
          await deps.tools.crop(file, verdict.bbox, detail);
          files.push(detail);
        }
        const subReply = await ask(deps, calls, budget, { prompt: buildSubtractionPrompt(plan, files.length === 3), files });
        subtraction = { ...parseSubtractionReply(subReply.text) };
        record.subtraction = { ...subtraction, model: subReply.model };
      }
      if (!record.subtraction) record.subtraction = subtraction;
      record.score = scoreCandidate(metrics, verdict, subtraction, context);
    } else {
      record.subtraction = subtraction;
      record.score = scoreCandidate(computeAutoMetrics(null, null, deps.tools.reference), verdict, subtraction, context);
    }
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
  const calls: Calls = { imageCalls: 0, imagesGenerated: 0, visionCalls: 0, visionCallsSkipped: 0, reportedCostUsd: 0 };
  let stopReason = "round budget used";
  const candidates: CandidateRecord[] = [];
  const rounds: RoundRecord[] = [];
  const prompts = new Map<number, string>();
  let feedback: string[] = [];

  const startedAt = Date.now();
  for (let round = 1; round <= budget.maxRounds; round++) {
    if (round > 1 && Date.now() - startedAt > budget.maxWallMs) {
      stopReason = `wall-time budget (${Math.round(budget.maxWallMs / 1000)}s) used`;
      log(`round ${round}: skipped, ${stopReason}`);
      break;
    }
    if (calls.imageCalls >= budget.maxImageCalls) {
      stopReason = `image-call cap (${budget.maxImageCalls}) reached`;
      break;
    }
    if (round > 1 && calls.visionCalls >= budget.maxVisionCalls) {
      stopReason = `vision-call cap (${budget.maxVisionCalls}) reached`;
      break;
    }
    const remaining = budget.maxImages - calls.imagesGenerated;
    const count = Math.min(round === 1 ? budget.initialCount : budget.retryCount, remaining);
    if (count <= 0) {
      stopReason = `image cap (${budget.maxImages}) reached`;
      break;
    }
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
      const generated = await deps.generator.generate({
        prompt,
        referenceFile: options.sheetFile,
        count,
        outputBase: path.join(options.workDir, `round-${round}.png`)
      });
      files = Array.isArray(generated) ? generated : generated.files;
      if (!Array.isArray(generated) && typeof generated.costUsd === "number") calls.reportedCostUsd += generated.costUsd;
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
    // One at a time, so scoring stops at the first publishable candidate.
    let publishedEarly = false;
    for (const file of files) {
      const scored = await scoreOne(file, round, options.plan, deps, calls, budget);
      candidates.push(scored);
      if (scored.score?.publishable) {
        publishedEarly = true;
        break;
      }
    }
    const best = rankCandidates(candidates)[0];
    if (publishedEarly || best.score?.publishable) {
      stopReason = "a candidate cleared the publish bar";
      break;
    }
    if (best.score && isNearMiss(best.score)) {
      stopReason = "accepted a near miss (no hard issue, only minor ones)";
      break;
    }
    feedback = best.score ? feedbackFor(best.score, options.plan, best.judge?.coherenceNotes) : [];
    if (best.score) {
      const roundScores = candidates.filter((c) => c.round === round && c.score).map((c) => c.score!);
      feedback = withRoundSingleNormGuard(feedback, roundScores, options.plan);
    }
    log(`round ${round}: best ${best.score ? `${best.score.passed}/7` : "unscored"}; feedback ${feedback.length}`);
  }

  const chosen = rankCandidates(candidates)[0] ?? null;
  const publishable = Boolean(chosen?.score?.publishable);
  // 2026-12-07: an accepted near miss (no hard issue, ≤ 3 minor ones) counts as passed, not flagged.
  const acceptedNearMiss = !publishable && Boolean(chosen?.score && isNearMiss(chosen.score));
  let flagReason: string | null = null;
  if (!chosen) flagReason = "no portrait could be generated";
  else if (!chosen.score) flagReason = `no candidate could be scored (${chosen.error ?? "unknown error"})`;
  else if (acceptedNearMiss) {
    const minor = acceptanceIssues(chosen.score!).minor;
    flagReason = `near miss accepted: ${chosen.score!.passed}/7, only minor issues (${minor.join(", ") || "none"})`;
  } else if (!publishable) {
    const parts = [...chosen.score.failed.map((id) => `check ${id}`)];
    if (!chosen.score.subtraction.pass) parts.push(chosen.score.subtraction.skipped ? "subtraction test (not run)" : "subtraction test");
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
    accepted: publishable || acceptedNearMiss,
    flagged: !(publishable || acceptedNearMiss),
    flagReason,
    candidates,
    rounds,
    calls,
    nearMiss: acceptedNearMiss,
    stopReason
  };
}
