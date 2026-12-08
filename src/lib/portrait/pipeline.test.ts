/**
 * Integration: the full content:portrait command against a temp repo, with
 * the image generator and the vision judge mocked. Scoring (decode,
 * segmentation, checks 1–3, erase) is real.
 */
import os from "node:os";
import path from "node:path";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { repoRoot } from "../paths";
import { REFERENCE_PATH, SHEET_PATH, portraitPaths, readRecentPicks, runPortraitCommand } from "./command";
import type { ImageGenerator, VisionJudge } from "./pipeline";
import { brief, outlinedBlob } from "./testkit";

/** paste: norm.png big and centred. good: passes everything. near: good but the scene drifted from the brief. tripod: good but three legs. wrongspot: good but on the wrong object. */
type Kind = "paste" | "good" | "near" | "tripod" | "wrongspot" | "foreground";
const kindOf = new Map<string, Kind>();

let tmp: string;
let normTxt: string;

beforeEach(() => {
  tmp = mkdtempSync(path.join(os.tmpdir(), "nw-portrait-"));
  for (const rel of [SHEET_PATH, REFERENCE_PATH]) {
    mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
    copyFileSync(path.join(repoRoot, rel), path.join(tmp, rel));
  }
  for (const dir of ["memory", "images", "prompts"]) mkdirSync(path.join(tmp, dir), { recursive: true });
  writeFileSync(path.join(tmp, portraitPaths("2026-11-29").brief), JSON.stringify(brief()));
  normTxt = path.join(tmp, "norm.txt");
  writeFileSync(normTxt, "Norm is a small, round, plump white creature with a thick black outline.");
});

afterEach(() => rmSync(tmp, { recursive: true, force: true }));

/** Paste: norm.png composited big and centred. Good: a small faceless back view on the right third. */
async function writeCandidate(file: string, kind: "paste" | "good") {
  const size = 512;
  if (kind === "paste") {
    const ref = await sharp(path.join(repoRoot, REFERENCE_PATH)).resize(420, 420).png().toBuffer();
    await sharp({ create: { width: size, height: size, channels: 3, background: { r: 90, g: 120, b: 150 } } })
      .composite([{ input: ref, left: 46, top: 46 }])
      .png()
      .toFile(file);
    return;
  }
  const blob = outlinedBlob(size, { cx: 341, cy: 341, r: 40, ry: 34, eyes: false, bg: [210, 150, 90] });
  await sharp(Buffer.from(blob.data), { raw: { width: size, height: size, channels: 3 } }).png().toFile(file);
}

function mockGenerator(plan: Kind[][] | "throw") {
  const prompts: string[] = [];
  let call = 0;
  const generator: ImageGenerator = {
    async generate({ prompt, count, outputBase }) {
      prompts.push(prompt);
      if (plan === "throw") throw new Error("provider down");
      const kinds = plan[call++] ?? [];
      const files: string[] = [];
      for (let i = 0; i < Math.min(count, kinds.length); i++) {
        const file = outputBase.replace(/\.png$/, `-${i + 1}.png`);
        await writeCandidate(file, kinds[i] === "paste" ? "paste" : "good");
        kindOf.set(path.basename(file), kinds[i]);
        files.push(file);
      }
      return files;
    }
  };
  return { generator, prompts };
}

/** Judge answers by candidate kind (recorded by the mock generator). */
function mockJudge(opts: { failFile?: string } = {}) {
  const calls: string[][] = [];
  const judge: VisionJudge = {
    async ask({ prompt, files }) {
      calls.push(files);
      if (opts.failFile && files[0].endsWith(opts.failFile)) throw new Error("judge offline");
      const kind = kindOf.get(path.basename(files[0])) ?? "paste";
      const good = kind !== "paste";
      if (prompt.includes("scene_carries_poem")) {
        return {
          model: "mock",
          costUsd: 0.01,
          text: JSON.stringify({ scene_carries_poem: good, norm_adds_something: good, detail_anatomy_intact: good, detail_leg_count: kind === "tripod" ? 3 : 2, detail_cast_shadow_visible: good, notes: kind })
        };
      }
      const reply =
        kind === "paste"
          ? { norm_found: true, bbox: [90, 90, 910, 910], facing_camera: true, interacting: false, light_match: false, blocks_key_object: true, flat_2d_style: true, norm_count: 1, notes: "pasted" }
          : {
              norm_found: true, bbox: [560, 570, 775, 775], facing_camera: false, interacting: true, light_match: true, blocks_key_object: false,
              flat_2d_style: true, norm_count: 1, light_low_or_directional: true, cast_shadow_visible: true,
              on_planned_object: kind !== "wrongspot", scene_matches_brief: kind !== "near", anatomy_intact: true,
              leg_count: kind === "tripod" ? 3 : 2, nearest_to_camera: kind === "foreground",
              coherence_notes: kind === "near" ? "The hull has a small wheelhouse" : kind === "wrongspot" ? "Norm sits on the closed box instead of the split box" : "ok",
              notes: kind
            };
      return { model: "mock", costUsd: 0.01, text: "```json\n" + JSON.stringify(reply) + "\n```" };
    }
  };
  return { judge, calls };
}

const run = (mode: "plan-only" | "dry-run" | "yes", deps: Parameters<typeof runPortraitCommand>[1]) =>
  runPortraitCommand({ repoRoot: tmp, briefPath: portraitPaths("2026-11-29").brief, mode, normTxtPath: normTxt }, deps);

describe("content:portrait pipeline (mocked models)", () => {
  it("runs the cheap judge call first, skips the second call for a hopeless candidate, and stops at the first pass", async () => {
    const { generator, prompts } = mockGenerator([["paste", "good"]]);
    const { judge, calls } = mockJudge();
    const result = await run("dry-run", { generator, judge });
    expect(result.exitCode).toBe(0);
    expect(result.summary).toMatchObject({
      status: "passed", flagged: false, passed: "7/7", nearMiss: false,
      calls: { imageCalls: 1, imagesGenerated: 2, visionCalls: 3, visionCallsSkipped: 1, reportedCostUsd: 0.03 }
    });
    expect(prompts).toHaveLength(1);
    expect(calls.filter((f) => f.length === 3)).toHaveLength(1);

    const workDir = path.join(tmp, portraitPaths("2026-11-29").workDir);
    const record = JSON.parse(readFileSync(path.join(workDir, "record.json"), "utf8"));
    expect(record.version).toBe(3);
    expect(record.chosen.file).toBe("round-1-2.png");
    const paste = record.candidates.find((c: { file: string }) => c.file === "round-1-1.png");
    expect(paste.failed).toEqual(expect.arrayContaining(["frameShare", "offCenter", "notAPaste"]));
    expect(paste.secondCallSkipped).toBe(true);
    expect(existsSync(path.join(workDir, "best.png"))).toBe(true);
    expect(existsSync(path.join(workDir, "round-1-2.erased.png"))).toBe(true);
    expect(existsSync(path.join(workDir, "round-1-2.detail.png"))).toBe(true);
    expect(existsSync(path.join(workDir, "round-1-1.erased.png"))).toBe(false);
    // Dry run leaves production paths alone.
    for (const rel of [portraitPaths("2026-11-29").portrait, portraitPaths("2026-11-29").prompt, portraitPaths("2026-11-29").record]) {
      expect(existsSync(path.join(tmp, rel))).toBe(false);
    }
  });

  it("stops scoring a round as soon as one candidate clears the bar", async () => {
    const { generator } = mockGenerator([["good", "good"]]);
    const { judge, calls } = mockJudge();
    const result = await run("dry-run", { generator, judge });
    expect(result.summary).toMatchObject({ status: "passed", calls: { imageCalls: 1, visionCalls: 2 }, stopReason: "a candidate cleared the publish bar" });
    expect(new Set(calls.map((f) => path.basename(f[0])))).toEqual(new Set(["round-1-1.png"]));
  });

  it("accepts a near miss (only scene detail off) instead of regenerating", async () => {
    const { generator, prompts } = mockGenerator([["near", "paste"], ["good", "good"]]);
    const result = await run("yes", { generator, judge: mockJudge().judge });
    expect(prompts).toHaveLength(1);
    // 2026-12-07: an accepted near miss is reported as passed (not flagged), with nearMiss: true.
    expect(result.summary).toMatchObject({ status: "passed", flagged: false, nearMiss: true, calls: { imageCalls: 1 } });
    expect(String(result.summary.flagReason)).toContain("near miss accepted");
    expect(String(result.summary.flagReason)).toContain("scene detail");
  });

  it("accepts a wrong-spot or single-view tripod candidate as a near miss instead of regenerating (2026-12-07)", async () => {
    const { generator, prompts } = mockGenerator([["wrongspot", "tripod"], ["good", "good"]]);
    const result = await run("dry-run", { generator, judge: mockJudge().judge });
    expect(prompts).toHaveLength(1);
    expect(result.summary).toMatchObject({ status: "passed", nearMiss: true, calls: { imageCalls: 1, imagesGenerated: 2 } });
  });

  it("still regenerates with the judge's notes when the best candidate has a hard issue (depth)", async () => {
    const { generator, prompts } = mockGenerator([["foreground", "foreground"], ["good", "good"]]);
    const result = await run("dry-run", { generator, judge: mockJudge().judge });
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain("Depth gate failed");
    expect(result.summary).toMatchObject({ status: "passed", calls: { imageCalls: 2 } });
  });

  it("regenerates with feedback naming the failed checks, then publishes the best flagged, within the default caps", async () => {
    const { generator, prompts } = mockGenerator([["paste", "paste"], ["paste", "paste"], ["paste", "paste"]]);
    const { judge } = mockJudge();
    const result = await run("yes", { generator, judge });
    expect(result.exitCode).toBe(0);
    expect(result.summary).toMatchObject({ status: "flagged", flagged: true, calls: { imageCalls: 2, imagesGenerated: 4, visionCalls: 4, visionCallsSkipped: 4 } });
    expect(String(result.summary.flagReason)).toContain("frameShare");
    expect(String(result.summary.flagReason)).toContain("subtraction test (not run)");
    expect(prompts).toHaveLength(2);
    expect(prompts[0]).not.toContain("previous attempt failed");
    for (const name of ["Check 1 (frame share)", "Check 2 (off-center)", "Check 3 (not a paste)", "Check 4 (facing)", "Check 7 (not blocking)"]) {
      expect(prompts[1]).toContain(name);
    }
    expect(prompts[1]).not.toContain("Subtraction test");
    const paths = portraitPaths("2026-11-29");
    const record = JSON.parse(readFileSync(path.join(tmp, paths.record), "utf8"));
    expect(record).toMatchObject({ status: "flagged", flagged: true, plan: { picks: { date: "2026-11-29" } } });
    expect(record.rounds.map((r: { requested: number }) => r.requested)).toEqual([2, 2]);
    // The installed prompt is exactly the prompt of the chosen candidate's round.
    expect(readFileSync(path.join(tmp, paths.prompt), "utf8")).toBe(prompts[record.chosen.round - 1] + "\n");
    const meta = await sharp(path.join(tmp, paths.portrait)).metadata();
    expect(meta.format).toBe("png");
    expect(meta.width).toBe(meta.height);
  });

  it("never exceeds the vision-call cap", async () => {
    const { generator } = mockGenerator([["wrongspot", "near", "near", "near"]]);
    const { judge, calls } = mockJudge();
    const result = await runPortraitCommand(
      {
        repoRoot: tmp,
        briefPath: portraitPaths("2026-11-29").brief,
        mode: "dry-run",
        normTxtPath: normTxt,
        budget: { initialCount: 4, retryCount: 2, maxRounds: 3, maxImages: 8, maxImageCalls: 3, maxVisionCalls: 3, maxWallMs: 300_000 }
      },
      { generator, judge }
    );
    expect(calls).toHaveLength(3);
    expect(result.summary).toMatchObject({ calls: { visionCalls: 3 } });
    const record = JSON.parse(readFileSync(path.join(tmp, portraitPaths("2026-11-29").workDir, "record.json"), "utf8"));
    expect(record.candidates.some((c: { error: string | null }) => String(c.error).includes("vision-call cap"))).toBe(true);
  });

  it("starts no regeneration round once the wall-time budget is used", async () => {
    const { generator, prompts } = mockGenerator([["paste", "paste", "paste", "paste"], ["good", "good"]]);
    const result = await runPortraitCommand(
      {
        repoRoot: tmp,
        briefPath: portraitPaths("2026-11-29").brief,
        mode: "dry-run",
        normTxtPath: normTxt,
        budget: { initialCount: 4, retryCount: 2, maxRounds: 3, maxImages: 8, maxImageCalls: 3, maxVisionCalls: 16, maxWallMs: 0 }
      },
      { generator, judge: mockJudge().judge }
    );
    expect(prompts).toHaveLength(1);
    expect(result.summary).toMatchObject({ status: "flagged", calls: { imageCalls: 1, imagesGenerated: 4 }, stopReason: "wall-time budget (0s) used" });
  });

  it("fails cleanly when generation keeps failing", async () => {
    const { generator, prompts } = mockGenerator("throw");
    const result = await run("yes", { generator, judge: mockJudge().judge });
    expect(result.exitCode).toBe(1);
    expect(result.summary).toMatchObject({ ok: false, status: "failed" });
    expect(prompts).toHaveLength(2);
    expect(existsSync(path.join(tmp, portraitPaths("2026-11-29").portrait))).toBe(false);
  });

  it("ranks unscored candidates last when the judge fails on one", async () => {
    const { generator } = mockGenerator([["good", "paste"], ["paste", "paste"]]);
    const { judge } = mockJudge({ failFile: "round-1-1.png" });
    const result = await run("dry-run", { generator, judge });
    expect(result.summary.status).toBe("flagged");
    const record = JSON.parse(readFileSync(path.join(tmp, portraitPaths("2026-11-29").workDir, "record.json"), "utf8"));
    expect(record.candidates.find((c: { file: string }) => c.file === "round-1-1.png").error).toContain("judge offline");
  });

  it("refuses to overwrite a published portrait and plans without model calls", async () => {
    writeFileSync(path.join(tmp, portraitPaths("2026-11-29").portrait), "x");
    const refused = await run("yes", { generator: mockGenerator([["good"]]).generator, judge: mockJudge().judge });
    expect(refused.exitCode).toBe(3);
    const planned = await run("plan-only", null);
    expect(planned.exitCode).toBe(0);
    expect(String(planned.summary.prompt)).toContain("identity only, not pose");
  });

  it("rotates against earlier days' records and rejects bad briefs", async () => {
    writeFileSync(
      path.join(tmp, "memory/portrait-2026-11-28.json"),
      JSON.stringify({ plan: { picks: { date: "2026-11-28", shot: "low-angle", position: "lower-left-third", role: "witness", facing: "profile" } } })
    );
    expect(readRecentPicks(tmp, "2026-11-29")).toHaveLength(1);
    const planned = await run("plan-only", null);
    const picks = planned.summary.picks as Record<string, string>;
    expect(picks.role).not.toBe("witness");
    expect(picks.facing).not.toBe("profile");
    writeFileSync(path.join(tmp, portraitPaths("2026-11-29").brief), JSON.stringify({ ...brief(), mood: "cheerful" }));
    expect((await run("plan-only", null)).exitCode).toBe(2);
  });
});
