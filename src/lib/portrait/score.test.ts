import { describe, expect, it } from "vitest";
import { alignedIou, iou, normalizeMask, segmentOutlinedFigure, maskArea, fillHoles, largestComponent, union } from "./mask";
import {
  automaticChecks, compareScores, computeAutoMetrics, frameShare, meetsPublishBar, offCenterRatio, pasteOverlap,
  scoreCandidate, thirdsDistance, type JudgeVerdict, depthProxyOk, lightCheckPasses, DEPTH_BOTTOM_MARGIN, coherenceGate, depthGate, legsOk, legsClearError, isNearMiss, worthSecondCall
} from "./score";
import { ellipseMask, outlinedBlob, rectMask } from "./testkit";

const goodJudge: JudgeVerdict = {
  normFound: true, bbox: { x0: 0.6, y0: 0.55, x1: 0.8, y1: 0.8 }, facingCamera: false, interacting: true,
  lightMatch: true, blocksKeyObject: false, flat2dStyle: true, normCount: 1,
  lightLowOrDirectional: true, castShadowVisible: true, onPlannedObject: true, sceneMatchesBrief: true,
  anatomyIntact: true, nearestToCamera: false
};

describe("check 1: frame share", () => {
  it("is box area over frame area", () => {
    expect(frameShare({ x0: 0.1, y0: 0.1, x1: 0.4, y1: 0.4 })).toBeCloseTo(0.09);
    expect(frameShare({ x0: 0.152, y0: 0.108, x1: 0.85, y1: 0.9 })).toBeCloseTo(0.5528, 3);
  });

  it("passes 1.5–15% (2026-12-07: a 1.8% Norm is no longer fatal)", () => {
    const mk0 = (share: number) => automaticChecks({ frameShare: share, offCenter: 0.5, thirdsDistance: 0.3, pasteOverlap: 0.3, silhouetteIou: 0.5, outlineIou: 0.1, segmentCoverage: 0.3 }, true)[0];
    expect(mk0(0.01).pass).toBe(false);
    expect(mk0(0.018).pass).toBe(true);
    const mk = (share: number) => automaticChecks({ frameShare: share, offCenter: 0.5, thirdsDistance: 0.3, pasteOverlap: 0.3, silhouetteIou: 0.5, outlineIou: 0.1, segmentCoverage: 0.3 }, true)[0];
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

/**
 * The 2026-11-29 redo v1 (portrait/fixtures/2026-11-29-redo-v1.png) scored
 * 7/7 under round 1 but Russell found: Norm on a third, unplanned boat; the
 * towed hull drawn as a working ship with a wheelhouse; the antenna orb
 * detached; no long shadow; Norm the nearest object to the camera. This is
 * that review, as a judge verdict.
 */
const redoV1Judge: JudgeVerdict = {
  ...goodJudge,
  bbox: { x0: 0.584, y0: 0.474, x1: 0.84, y1: 0.905 },
  lightMatch: true,
  lightLowOrDirectional: true,
  castShadowVisible: false,
  onPlannedObject: false,
  sceneMatchesBrief: false,
  anatomyIntact: false,
  nearestToCamera: true
};
const redoV1Metrics = { ...computeAutoMetrics(redoV1Judge.bbox, null, null), pasteOverlap: 0.52 };
const passingSub = { sceneCarriesPoem: true, normAddsSomething: true };

describe("depth proxy", () => {
  it("fails when Norm's box bottom edge is inside the bottom 12% of the frame", () => {
    expect(DEPTH_BOTTOM_MARGIN).toBe(0.12);
    expect(depthProxyOk({ x0: 0.6, y0: 0.5, x1: 0.8, y1: 0.88 })).toBe(true);
    expect(depthProxyOk({ x0: 0.6, y0: 0.5, x1: 0.8, y1: 0.881 })).toBe(false);
    expect(depthProxyOk({ x0: 0.6, y0: 0.5, x1: 0.8, y1: 0.7 })).toBe(true);
    expect(depthProxyOk(redoV1Judge.bbox)).toBe(false);
    expect(depthProxyOk(null)).toBe(false);
  });

  it("depth gate needs the proxy AND the judge, unless the shot is a foreground witness", () => {
    const mid = { ...goodJudge, bbox: { x0: 0.6, y0: 0.4, x1: 0.75, y1: 0.6 } };
    expect(depthGate(mid, { foregroundWitness: false }).pass).toBe(true);
    expect(depthGate({ ...mid, nearestToCamera: true }, { foregroundWitness: false }).pass).toBe(false);
    expect(depthGate({ ...mid, bbox: { ...mid.bbox, y1: 0.95 } }, { foregroundWitness: false }).pass).toBe(false);
    const waived = depthGate({ ...mid, bbox: { ...mid.bbox, y1: 0.95 }, nearestToCamera: true }, { foregroundWitness: true });
    expect(waived).toMatchObject({ pass: true, waived: true, proxyOk: false });
  });
});

describe("check 6 light rule", () => {
  it("follows the judge's light_match; a missing cast shadow alone no longer fails it (2026-12-07)", () => {
    expect(lightCheckPasses({ lightMatch: true, lightLowOrDirectional: true, castShadowVisible: false })).toBe(true);
    expect(lightCheckPasses({ lightMatch: true, lightLowOrDirectional: true, castShadowVisible: true })).toBe(true);
    expect(lightCheckPasses({ lightMatch: true, lightLowOrDirectional: false, castShadowVisible: false })).toBe(true);
    expect(lightCheckPasses({ lightMatch: false, lightLowOrDirectional: false, castShadowVisible: true })).toBe(false);
  });
});

describe("scene-coherence gate", () => {
  it("fails on an unplanned object, a mismatched scene, broken anatomy or a duplicate Norm", () => {
    expect(coherenceGate(goodJudge).pass).toBe(true);
    expect(coherenceGate({ ...goodJudge, onPlannedObject: false }).pass).toBe(false);
    expect(coherenceGate({ ...goodJudge, sceneMatchesBrief: false }).pass).toBe(false);
    expect(coherenceGate({ ...goodJudge, anatomyIntact: false }).pass).toBe(false);
    expect(coherenceGate({ ...goodJudge, normCount: 2 }).pass).toBe(false);
    expect(coherenceGate({ ...goodJudge, normFound: false }).pass).toBe(false);
  });
});

describe("2026-11-29 redo v1 (mocked judge)", () => {
  const score = scoreCandidate(redoV1Metrics, redoV1Judge, passingSub);

  it("now fails coherence, depth and check 6, so it is not publishable", () => {
    expect(score.coherence).toMatchObject({ pass: false, onPlannedObject: false, sceneMatchesBrief: false, anatomyIntact: false });
    expect(score.depth).toMatchObject({ pass: false, proxyOk: false, nearestToCamera: true });
    expect(score.failed).not.toContain("lightMatch"); // 2026-12-07: the cast-shadow rule is gone
    expect(score.publishable).toBe(false);
  });

  it("would still fail even if the judge had called its light and depth fine (coherence alone blocks it)", () => {
    const s = scoreCandidate(redoV1Metrics, { ...redoV1Judge, castShadowVisible: true, nearestToCamera: false, bbox: { ...redoV1Judge.bbox!, y1: 0.8 } }, passingSub);
    expect(s.passed).toBe(7);
    expect(s.depth.pass).toBe(true);
    expect(s.publishable).toBe(false);
  });

  it("ranks below a coherent mid-ground 6/7", () => {
    const coherent = scoreCandidate(
      computeAutoMetrics({ x0: 0.6, y0: 0.4, x1: 0.8, y1: 0.7 }, null, null),
      { ...goodJudge, bbox: { x0: 0.6, y0: 0.4, x1: 0.8, y1: 0.7 }, facingCamera: true },
      passingSub
    );
    expect(coherent.passed).toBe(6);
    expect(coherent.publishable).toBe(true);
    const incoherent7 = scoreCandidate(redoV1Metrics, { ...redoV1Judge, castShadowVisible: true }, passingSub);
    expect(incoherent7.passed).toBe(7);
    expect(compareScores(coherent, incoherent7)).toBeLessThan(0);
  });
});

describe("detail-view re-check", () => {
  it("anatomy must hold in both the full frame and the zoomed crop; the detail cast shadow does not fail light (2026-12-07)", () => {
    const mid = { ...goodJudge, bbox: { x0: 0.6, y0: 0.4, x1: 0.8, y1: 0.7 } };
    const m = computeAutoMetrics(mid.bbox, null, null);
    expect(scoreCandidate(m, mid, { ...passingSub, detailAnatomyIntact: true, detailCastShadowVisible: true }).publishable).toBe(true);
    const orb = scoreCandidate(m, mid, { ...passingSub, detailAnatomyIntact: false, detailCastShadowVisible: true });
    expect(orb.coherence).toMatchObject({ anatomyIntact: false, pass: false });
    expect(orb.publishable).toBe(false);
    const shadow = scoreCandidate(m, mid, { ...passingSub, detailAnatomyIntact: true, detailCastShadowVisible: false });
    expect(shadow.failed).toEqual([]);
  });
});

describe("tripod leg (2026-12-04)", () => {
  const mid = { ...goodJudge, bbox: { x0: 0.6, y0: 0.4, x1: 0.8, y1: 0.7 } };
  const m = computeAutoMetrics(mid.bbox, null, null);
  it("more than two legs breaks anatomy only when both views agree, or when the only view says so (2026-12-07)", () => {
    expect([legsOk(2), legsOk(1), legsOk(null), legsOk(undefined), legsOk(3)]).toEqual([true, true, true, true, false]);
    expect([legsClearError(3, 3), legsClearError(3, 2), legsClearError(2, 3), legsClearError(3, null), legsClearError(2, null)]).toEqual([true, false, false, true, false]);
    expect(scoreCandidate(m, { ...mid, legCount: 3 }, passingSub).coherence.anatomyIntact).toBe(false); // no detail view
    expect(scoreCandidate(m, { ...mid, legCount: 3 }, { ...passingSub, detailLegCount: 2 }).coherence.anatomyIntact).toBe(true);
    expect(scoreCandidate(m, { ...mid, legCount: 3 }, { ...passingSub, detailLegCount: 3 }).coherence.anatomyIntact).toBe(false);
    expect(scoreCandidate(m, mid, { ...passingSub, detailLegCount: 3 }).publishable).toBe(true); // full frame 2, detail 3: views disagree
    expect(scoreCandidate(m, { ...mid, legCount: 2 }, { ...passingSub, detailLegCount: 2 }).publishable).toBe(true);
  });
});

describe("near miss and the cheap-first second call", () => {
  const mid = { ...goodJudge, bbox: { x0: 0.6, y0: 0.4, x1: 0.8, y1: 0.7 } };
  const m = computeAutoMetrics(mid.bbox, null, null);
  it("a near miss has no hard issue and at most 3 minor ones (2026-12-07)", () => {
    expect(isNearMiss(scoreCandidate(m, { ...mid, sceneMatchesBrief: false }, passingSub))).toBe(true);
    expect(isNearMiss(scoreCandidate(m, mid, passingSub))).toBe(false); // publishable, not a miss
    expect(isNearMiss(scoreCandidate(m, { ...mid, sceneMatchesBrief: false, onPlannedObject: false }, passingSub))).toBe(true); // placement is minor
    expect(isNearMiss(scoreCandidate(m, { ...mid, sceneMatchesBrief: false, onPlannedObject: false, interacting: false }, passingSub))).toBe(true);
    expect(isNearMiss(scoreCandidate(m, { ...mid, sceneMatchesBrief: false, onPlannedObject: false, interacting: false, lightMatch: false, anatomyIntact: false }, passingSub))).toBe(false); // 5 minor
    // hard issues
    expect(isNearMiss(scoreCandidate(m, { ...mid, sceneMatchesBrief: false, facingCamera: true }, passingSub))).toBe(false);
    expect(isNearMiss(scoreCandidate(m, { ...mid, sceneMatchesBrief: false, flat2dStyle: false }, passingSub))).toBe(false);
    expect(isNearMiss(scoreCandidate(m, { ...mid, sceneMatchesBrief: false, nearestToCamera: true }, passingSub))).toBe(false);
    // erased scene loses the poem but Norm adds something: Norm completes the poem -> minor (2026-12-07 dry run)
    expect(isNearMiss(scoreCandidate(m, { ...mid, sceneMatchesBrief: false }, { sceneCarriesPoem: false, normAddsSomething: true }))).toBe(true);
    expect(isNearMiss(scoreCandidate(m, { ...mid, sceneMatchesBrief: false }, { sceneCarriesPoem: false, normAddsSomething: false }))).toBe(false);
    // a skipped subtraction call is not a failure
    expect(isNearMiss(scoreCandidate(m, { ...mid, sceneMatchesBrief: false }, { sceneCarriesPoem: false, normAddsSomething: false, skipped: true }))).toBe(true);
  });

  it("a 1.8% Norm with everything else fine is a near miss, but one over 15% is not", () => {
    const tinyBox = { x0: 0.65, y0: 0.45, x1: 0.77, y1: 0.6 };
    const tiny = computeAutoMetrics(tinyBox, null, null);
    expect(tiny.frameShare).toBeLessThan(0.02);
    expect(isNearMiss(scoreCandidate(tiny, { ...mid, bbox: tinyBox }, { sceneCarriesPoem: false, normAddsSomething: false, skipped: true }))).toBe(true);
    const big = { x0: 0.5, y0: 0.3, x1: 0.95, y1: 0.8 };
    expect(isNearMiss(scoreCandidate(computeAutoMetrics(big, null, null), { ...mid, bbox: big }, passingSub))).toBe(false);
  });

  it("ranks a near miss above a miss with a hard issue", () => {
    const near = scoreCandidate(m, { ...mid, sceneMatchesBrief: false }, passingSub);
    const depthFail = scoreCandidate(m, { ...mid, nearestToCamera: true }, passingSub);
    expect(compareScores(near, depthFail)).toBeLessThan(0);
  });
});
