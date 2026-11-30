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

type Kind = "paste" | "good";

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
async function writeCandidate(file: string, kind: Kind) {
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
        await writeCandidate(file, kinds[i]);
        files.push(file);
      }
      return files;
    }
  };
  return { generator, prompts };
}

/** Judge answers by candidate kind, read back from the file's pixels (paste = blue-grey background). */
function mockJudge(opts: { failFile?: string } = {}) {
  const calls: string[][] = [];
  const judge: VisionJudge = {
    async ask({ prompt, files }) {
      calls.push(files);
      if (opts.failFile && files[0].endsWith(opts.failFile)) throw new Error("judge offline");
      const { data } = await sharp(files[0]).raw().toBuffer({ resolveWithObject: true });
      const kind: Kind = data[0] < 120 ? "paste" : "good";
      if (prompt.includes("scene_carries_poem")) {
        const good = kind === "good";
        return { model: "mock", text: JSON.stringify({ scene_carries_poem: good, norm_adds_something: good, detail_anatomy_intact: good, detail_cast_shadow_visible: good, notes: kind }) };
      }
      const reply =
        kind === "paste"
          ? { norm_found: true, bbox: [90, 90, 910, 910], facing_camera: true, interacting: false, light_match: false, blocks_key_object: true, flat_2d_style: true, norm_count: 1, notes: "pasted" }
          : { norm_found: true, bbox: [560, 570, 775, 775], facing_camera: false, interacting: true, light_match: true, blocks_key_object: false, flat_2d_style: true, norm_count: 1, light_low_or_directional: true, cast_shadow_visible: true, on_planned_object: true, scene_matches_brief: true, anatomy_intact: true, nearest_to_camera: false, notes: "integrated" };
      return { model: "mock", text: "```json\n" + JSON.stringify(reply) + "\n```" };
    }
  };
  return { judge, calls };
}

const run = (mode: "plan-only" | "dry-run" | "yes", deps: Parameters<typeof runPortraitCommand>[1]) =>
  runPortraitCommand({ repoRoot: tmp, briefPath: portraitPaths("2026-11-29").brief, mode, normTxtPath: normTxt }, deps);

describe("content:portrait pipeline (mocked models)", () => {
  it("keeps the best of four and stops when one passes", async () => {
    const { generator, prompts } = mockGenerator([["paste", "paste", "good", "paste"]]);
    const { judge, calls } = mockJudge();
    const result = await run("dry-run", { generator, judge });
    expect(result.exitCode).toBe(0);
    expect(result.summary).toMatchObject({ status: "passed", flagged: false, passed: "7/7", calls: { imageCalls: 1, imagesGenerated: 4, visionCalls: 8 } });
    expect(prompts).toHaveLength(1);
    expect(calls.filter((f) => f.length === 3)).toHaveLength(4);

    const workDir = path.join(tmp, portraitPaths("2026-11-29").workDir);
    const record = JSON.parse(readFileSync(path.join(workDir, "record.json"), "utf8"));
    expect(record.chosen.file).toBe("round-1-3.png");
    const paste = record.candidates.find((c: { file: string }) => c.file === "round-1-1.png");
    expect(paste.failed).toEqual(expect.arrayContaining(["frameShare", "offCenter", "notAPaste"]));
    expect(existsSync(path.join(workDir, "best.png"))).toBe(true);
    expect(existsSync(path.join(workDir, "round-1-3.erased.png"))).toBe(true);
    expect(existsSync(path.join(workDir, "round-1-3.detail.png"))).toBe(true);
    // Dry run leaves production paths alone.
    for (const rel of [portraitPaths("2026-11-29").portrait, portraitPaths("2026-11-29").prompt, portraitPaths("2026-11-29").record]) {
      expect(existsSync(path.join(tmp, rel))).toBe(false);
    }
  });

  it("regenerates with feedback naming the failed checks, then publishes the best flagged", async () => {
    const { generator, prompts } = mockGenerator([["paste", "paste", "paste", "paste"], ["paste", "paste"], ["paste", "paste"]]);
    const { judge } = mockJudge();
    const result = await run("yes", { generator, judge });
    expect(result.exitCode).toBe(0);
    expect(result.summary).toMatchObject({ status: "flagged", flagged: true, calls: { imageCalls: 3, imagesGenerated: 8, visionCalls: 16 } });
    expect(String(result.summary.flagReason)).toContain("frameShare");
    expect(prompts).toHaveLength(3);
    expect(prompts[0]).not.toContain("previous attempt failed");
    for (const name of ["Check 1 (frame share)", "Check 2 (off-center)", "Check 3 (not a paste)", "Check 4 (facing)", "Check 7 (not blocking)", "Subtraction test (a)"]) {
      expect(prompts[1]).toContain(name);
    }
    const paths = portraitPaths("2026-11-29");
    const record = JSON.parse(readFileSync(path.join(tmp, paths.record), "utf8"));
    expect(record).toMatchObject({ status: "flagged", flagged: true, plan: { picks: { date: "2026-11-29" } } });
    expect(record.rounds.map((r: { requested: number }) => r.requested)).toEqual([4, 2, 2]);
    // The installed prompt is exactly the prompt of the chosen candidate's round.
    expect(readFileSync(path.join(tmp, paths.prompt), "utf8")).toBe(prompts[record.chosen.round - 1] + "\n");
    const meta = await sharp(path.join(tmp, paths.portrait)).metadata();
    expect(meta.format).toBe("png");
    expect(meta.width).toBe(meta.height);
  });

  it("starts no regeneration round once the wall-time budget is used", async () => {
    const { generator, prompts } = mockGenerator([["paste", "paste", "paste", "paste"], ["good", "good"]]);
    const result = await runPortraitCommand(
      {
        repoRoot: tmp,
        briefPath: portraitPaths("2026-11-29").brief,
        mode: "dry-run",
        normTxtPath: normTxt,
        budget: { initialCount: 4, retryCount: 2, maxRounds: 3, maxImages: 8, maxWallMs: 0 }
      },
      { generator, judge: mockJudge().judge }
    );
    expect(prompts).toHaveLength(1);
    expect(result.summary).toMatchObject({ status: "flagged", calls: { imageCalls: 1, imagesGenerated: 4 } });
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
    const { generator } = mockGenerator([["good", "paste", "paste", "paste"]]);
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
