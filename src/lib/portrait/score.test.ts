import { describe, expect, it } from "vitest";
import { alignedIou, iou, normalizeMask, segmentOutlinedFigure, maskArea, fillHoles, largestComponent, union } from "./mask";
import {
  automaticChecks, compareScores, computeAutoMetrics, frameShare, meetsPublishBar, offCenterRatio, pasteOverlap,
  scoreCandidate, thirdsDistance, type JudgeVerdict
} from "./score";
import { ellipseMask, outlinedBlob, rectMask } from "./testkit";

const goodJudge: JudgeVerdict = {
  normFound: true, bbox: { x0: 0.6, y0: 0.55, x1: 0.8, y1: 0.8 }, facingCamera: false, interacting: true,
  lightMatch: true, blocksKeyObject: false, flat2dStyle: true, normCount: 1
};

describe("check 1: frame share", () => {
  it("is box area over frame area", () => {
    expect(frameShare({ x0: 0.1, y0: 0.1, x1: 0.4, y1: 0.4 })).toBeCloseTo(0.09);
    expect(frameShare({ x0: 0.152, y0: 0.108, x1: 0.85, y1: 0.9 })).toBeCloseTo(0.5528, 3);
  });

  it("passes 3–15% only", () => {
    const mk = (share: number) => automaticChecks({ frameShare: share, offCenter: 0.5, thirdsDistance: 0.3, pasteOverlap: 0.3, silhouetteIou: 0.5, outlineIou: 0.1, segmentCoverage: 0.3 }, true)[0];
    expect(mk(0.02).pass).toBe(false);
    expect(mk(0.03).pass).toBe(true);
    expect(mk(0.08).pass).toBe(true);
    expect(mk(0.15).pass).toBe(true);
    expect(mk(0.16).pass).toBe(false);
  });
});

describe("check 2: off-centre", () => {
  it("measures horizontal offset as a fraction of half the width", () => {
    expect(offCenterRatio({ x0: 0.4, y0: 0, x1: 0.6, y1: 1 })).toBeCloseTo(0);
    expect(offCenterRatio({ x0: 0.7, y0: 0, x1: 0.9, y1: 1 })).toBeCloseTo(0.6);
    expect(offCenterRatio({ x0: 0.0, y0: 0, x1: 0.2, y1: 1 })).toBeCloseTo(0.8);
  });

  it("passes at ≥ 0.33 or near a thirds point", () => {
    const base = { frameShare: 0.08, pasteOverlap: 0.3, silhouetteIou: 0.5, outlineIou: 0.1, segmentCoverage: 0.3 };
    const centred = { ...base, offCenter: 0.05, thirdsDistance: 0.25 };
    const offset = { ...base, offCenter: 0.34, thirdsDistance: 0.3 };
    const nearPoint = { ...base, offCenter: 0.25, thirdsDistance: 0.05 };
    expect(automaticChecks(centred, true)[1].pass).toBe(false);
    expect(automaticChecks(offset, true)[1].pass).toBe(true);
    expect(automaticChecks(nearPoint, true)[1].pass).toBe(true);
    expect(thirdsDistance({ x0: 0.3, y0: 0.63, x1: 0.366, y1: 0.7 })).toBeLessThan(0.02);
  });
});

describe("check 3: not a paste (synthetic masks)", () => {
  it("IoU of identical masks is 1 and of disjoint masks is 0", () => {
    const a = rectMask(20, 20, 2, 2, 10, 10);
    expect(iou(a, a)).toBe(1);
    expect(iou(a, rectMask(20, 20, 12, 12, 18, 18))).toBe(0);
  });

  it("scales and aligns before comparing", () => {
    const small = ellipseMask(100, 100, 20, 30, 8, 10);
    const big = ellipseMask(100, 100, 60, 55, 32, 40);
    expect(iou(small, big)).toBeLessThan(0.2);
    expect(alignedIou(small, big)).toBeGreaterThan(0.9);
  });

  it("compares against the mirror image too", () => {
    const left = union(rectMask(40, 40, 5, 5, 25, 35), rectMask(40, 40, 25, 5, 35, 12));
    const right = union(rectMask(40, 40, 15, 5, 35, 35), rectMask(40, 40, 5, 5, 15, 12));
    expect(alignedIou(left, right)).toBeGreaterThan(0.95);
  });

  it("normalizes into a centred square canvas", () => {
    const n = normalizeMask(rectMask(50, 50, 10, 20, 30, 30), 32);
    expect(n.width).toBe(32);
    expect(maskArea(n)).toBe(32 * 16);
  });

  it("fills holes and keeps the largest component", () => {
    const ring = rectMask(20, 20, 2, 2, 12, 12);
    ring.data[7 * 20 + 7] = 0;
    expect(maskArea(fillHoles(ring))).toBe(100);
    const two = union(rectMask(20, 20, 0, 0, 3, 3), rectMask(20, 20, 10, 10, 16, 16));
    expect(maskArea(largestComponent(two))).toBe(36);
  });

  it("segments an outlined figure and separates a copy from a new pose", () => {
    const ref = segmentOutlinedFigure(outlinedBlob(120, { cx: 60, cy: 60, r: 45 }));
    const copy = segmentOutlinedFigure(outlinedBlob(80, { cx: 40, cy: 40, r: 30, bg: [200, 120, 60] }));
    const back = segmentOutlinedFigure(outlinedBlob(80, { cx: 40, cy: 40, r: 30, ry: 18, eyes: false }));
    expect(ref.coverage).toBeGreaterThan(0.3);
    expect(pasteOverlap(copy, ref).overlap).toBeGreaterThan(0.7);
    expect(pasteOverlap(back, ref).overlap).toBeLessThan(0.7);
  });

  it("passes when no reference-style outline can be segmented", () => {
    const m = computeAutoMetrics({ x0: 0.6, y0: 0.6, x1: 0.8, y1: 0.8 }, null, null);
    expect(m.pasteOverlap).toBeNull();
    expect(automaticChecks(m, true)[2].pass).toBe(true);
    expect(automaticChecks(m, false)[2].pass).toBe(false);
  });
});

describe("publish bar and ranking", () => {
  const metrics = computeAutoMetrics(goodJudge.bbox, null, null);

  it("passes 7/7 with the subtraction test and style", () => {
    const s = scoreCandidate(metrics, goodJudge, { sceneCarriesPoem: true, normAddsSomething: true });
    expect(s.passed).toBe(7);
    expect(s.publishable).toBe(true);
  });

  it("allows one failed check but not two", () => {
    const one = scoreCandidate(metrics, { ...goodJudge, lightMatch: false }, { sceneCarriesPoem: true, normAddsSomething: true });
    const two = scoreCandidate(metrics, { ...goodJudge, lightMatch: false, interacting: false }, { sceneCarriesPoem: true, normAddsSomething: true });
    expect(one.publishable).toBe(true);
    expect(one.failed).toEqual(["lightMatch"]);
    expect(two.publishable).toBe(false);
  });

  it("requires both parts of the subtraction test and the style gate", () => {
    expect(scoreCandidate(metrics, goodJudge, { sceneCarriesPoem: false, normAddsSomething: true }).publishable).toBe(false);
    expect(scoreCandidate(metrics, goodJudge, { sceneCarriesPoem: true, normAddsSomething: false }).publishable).toBe(false);
    expect(scoreCandidate(metrics, { ...goodJudge, flat2dStyle: false }, { sceneCarriesPoem: true, normAddsSomething: true }).publishable).toBe(false);
    expect(scoreCandidate(metrics, { ...goodJudge, normCount: 2 }, { sceneCarriesPoem: true, normAddsSomething: true }).publishable).toBe(false);
    expect(meetsPublishBar(6, true, true)).toBe(true);
    expect(meetsPublishBar(5, true, true)).toBe(false);
  });

  it("fails every check when Norm is not found", () => {
    const s = scoreCandidate(computeAutoMetrics(null, null, null), { ...goodJudge, normFound: false, bbox: null }, { sceneCarriesPoem: true, normAddsSomething: true });
    expect(s.passed).toBe(0);
    expect(s.subtraction.pass).toBe(false);
  });

  it("ranks publishable first, then more checks passed", () => {
    const best = scoreCandidate(metrics, goodJudge, { sceneCarriesPoem: true, normAddsSomething: true });
    const fivePass = scoreCandidate(metrics, { ...goodJudge, lightMatch: false, interacting: false }, { sceneCarriesPoem: true, normAddsSomething: true });
    const fourPass = scoreCandidate(metrics, { ...goodJudge, lightMatch: false, interacting: false, facingCamera: true }, { sceneCarriesPoem: true, normAddsSomething: true });
    expect([fourPass, best, fivePass].sort(compareScores)).toEqual([best, fivePass, fourPass]);
  });
});
