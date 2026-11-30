/**
 * Real-judge regression (opt-in: PORTRAIT_LIVE_JUDGE=1, on slab, 2 vision
 * calls). Asks the live gemini judge chain about redo v1
 * (portrait/fixtures/2026-11-29-redo-v1.png) with the 11/29 brief and
 * requires the coherence and/or depth gates to fail it. Skipped in
 * `bun run check` because it needs OpenClaw and model credentials.
 *
 *   PORTRAIT_LIVE_JUDGE=1 bunx vitest run src/lib/portrait/regression.live.test.ts
 */
import path from "node:path";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { repoRoot } from "../paths";
import { geminiJudge } from "./openclaw";
import { planPortrait, SHOT_TYPES, type SceneBrief } from "./plan";
import { buildJudgePrompt, buildSubtractionPrompt, parseJudgeReply, parseSubtractionReply } from "./prompt";
import { scoringTools } from "./command";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { computeAutoMetrics, scoreCandidate } from "./score";

const live = process.env.PORTRAIT_LIVE_JUDGE === "1";

describe.skipIf(!live)("live judge: 2026-11-29 redo v1", () => {
  it("fails the coherence and/or depth gate", { timeout: 300_000 }, async () => {
    const brief = JSON.parse(readFileSync(path.join(repoRoot, "portrait/fixtures/2026-11-29-brief.json"), "utf8")) as SceneBrief;
    const plan = { ...planPortrait(brief), shot: SHOT_TYPES.find((s) => s.id === "into-the-light")! };
    const image = path.join(repoRoot, "portrait/fixtures/2026-11-29-redo-v1.png");
    const judge = geminiJudge();
    const reply = await judge.ask({ prompt: buildJudgePrompt(plan), files: [image] });
    const verdict = parseJudgeReply(reply.text);
    expect(verdict.bbox).not.toBeNull();
    const tools = await scoringTools(repoRoot);
    const dir = mkdtempSync(path.join(tmpdir(), "portrait-live-"));
    const erased = path.join(dir, "erased.png");
    const detail = path.join(dir, "detail.png");
    await tools.erase(image, verdict.bbox!, erased);
    await tools.crop!(image, verdict.bbox!, detail);
    const subReply = await judge.ask({ prompt: buildSubtractionPrompt(plan, true), files: [image, erased, detail] });
    const subtraction = parseSubtractionReply(subReply.text);
    const score = scoreCandidate(computeAutoMetrics(verdict.bbox, null, null), verdict, subtraction);
    console.log(JSON.stringify({ model: reply.model, verdict, subtraction, coherence: score.coherence, depth: score.depth, failed: score.failed }, null, 2));
    expect(score.coherence.pass && score.depth.pass).toBe(false);
    expect(score.publishable).toBe(false);
  });
});
