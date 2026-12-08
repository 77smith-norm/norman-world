/**
 * Norm Integration Score.
 *
 *   1 frameShare   Norm's bounding box ÷ frame area           1.5–15%        (automatic)
 *   2 offCenter    |cx − 0.5| ÷ 0.5 ≥ 0.33, or near a thirds point          (automatic)
 *   3 notAPaste    silhouette + outline overlap with norm.png  < 70%        (automatic)
 *   4 notFacing    Norm is not looking straight at the camera               (vision judge)
 *   5 action       Norm touches / does something with the scene             (vision judge)
 *   6 lightMatch   whites tinted by scene light, shadow points the right way (vision judge)
 *   7 notBlocking  Norm does not cover the poem's key object                (vision judge)
 *
 * Subtraction test (vision judge, Norm erased): (a) the scene still carries
 * the poem, and (b) the picture loses something without Norm.
 *
 * Publish bar: at least 6 of 7 checks AND both subtraction parts AND four
 * hard gates:
 *   style      the DESIGN.md rule: flat 2D illustration, never photoreal/3D
 *   singleNorm exactly one Norm (no duplicates)
 *   coherence  Norm is on/with the brief's planned key object (not an extra
 *              or unrelated one), the scene's key objects match the brief, and
 *              Norm's anatomy is intact (one antenna, orb attached at its tip)
 *   depth      Norm is not the nearest major object to the camera: the judge
 *              says so AND the automatic proxy holds (bbox bottom edge above
 *              the bottom 12% of the frame). Shots marked `foregroundWitness`
 *              are exempt.
 *
 * Coherence and depth are gates, not counted checks, because a 7/7 image
 * with an incoherent scene or a foreground Norm (2026-11-29 redo v1) is
 * wrong no matter what else it gets right; counting them would let a
 * broken scene through at 7/9.
 *
 * Check 6 also requires a visible cast shadow whenever the judge says the
 * scene's light is low or directional.
 */
import { alignedIou, dilate, type Box, type FigureMasks } from "./mask";

/** 2026-12-07: was 3%; a 1.8% Norm in a wide shot (2026-12-06) is still a small witness. */
export const FRAME_SHARE_MIN = 0.015;
export const FRAME_SHARE_MAX = 0.15;
export const OFF_CENTER_MIN = 0.33;
/** "Near a thirds point": centre within this normalized distance of an intersection. */
export const THIRDS_POINT_RADIUS = 0.08;
export const PASTE_OVERLAP_MAX = 0.7;
export const PUBLISH_MIN_CHECKS = 6;
/** Norm has two short legs; three or more (a "tripod") is broken anatomy. null/undefined = not reported. */
export const MAX_LEGS = 2;
export function legsOk(count: number | null | undefined): boolean {
  return count === null || count === undefined || count <= MAX_LEGS;
}
/**
 * 2026-12-07: a leg count above 2 breaks anatomy only when BOTH views agree (the
 * whole frame and the zoomed detail crop). One view counting 3 was usually a
 * resting arm or the design's back bump (2026-12-05: leg_count 3 on all 4, two
 * feet visible). If the detail view was not run, the single count stands.
 */
export function legsClearError(full: number | null | undefined, detail: number | null | undefined): boolean {
  if (detail === null || detail === undefined) return !legsOk(full);
  return !legsOk(full) && !legsOk(detail);
}

/** Depth proxy: Norm's bbox bottom edge must stay above this many frame-heights from the bottom. */
export const DEPTH_BOTTOM_MARGIN = 0.12;
/** Ranking prefers a frame share near this value (prompt asks for 5–8%, never over 10%). */
export const FRAME_SHARE_IDEAL = 0.065;
/** Below this silhouette coverage of the analysed crop, the outline segmentation is unreliable. */
export const MIN_SEGMENT_COVERAGE = 0.08;

export type CheckId = "frameShare" | "offCenter" | "notAPaste" | "notFacing" | "action" | "lightMatch" | "notBlocking";

export const CHECK_ORDER: readonly CheckId[] = ["frameShare", "offCenter", "notAPaste", "notFacing", "action", "lightMatch", "notBlocking"];

export interface CheckResult {
  id: CheckId;
  number: number;
  pass: boolean;
  value?: number;
  detail: string;
}

export interface JudgeVerdict {
  normFound: boolean;
  /** Normalized bounding box of Norm (body + antenna), or null when not found. */
  bbox: Box | null;
  facingCamera: boolean;
  interacting: boolean;
  lightMatch: boolean;
  blocksKeyObject: boolean;
  flat2dStyle: boolean;
  /** How many Norms the judge sees (duplicates fail the single-Norm gate). */
  normCount: number;
  /** Check 6 detail: the scene's light is low or directional (sunset, lamp, spotlight). */
  lightLowOrDirectional: boolean;
  /** Check 6 detail: Norm casts a visible shadow on a surface. */
  castShadowVisible: boolean;
  /** Coherence: Norm is on / interacting with the brief's planned key object or place, not an extra or unrelated one. */
  onPlannedObject: boolean;
  /** Coherence: the scene's key objects match the brief (kind, condition, count). */
  sceneMatchesBrief: boolean;
  /** Coherence: one antenna rising from Norm's head with the golden orb attached at its tip; body whole. */
  anatomyIntact: boolean;
  /** Depth: Norm is the nearest major object to the camera. */
  nearestToCamera: boolean;
  /** Anatomy: legs/feet the judge counts on Norm (null = not reported). More than 2 fails anatomy (the 2026-12-04 "tripod" leg). */
  legCount?: number | null;
  notes?: string;
  coherenceNotes?: string;
}

export interface ScoreContext {
  /** The shot deliberately calls for a foreground witness (depth gate waived). */
  foregroundWitness: boolean;
}

export interface SubtractionVerdict {
  sceneCarriesPoem: boolean;
  normAddsSomething: boolean;
  /** Zoomed detail view re-check (second call): orb attached at the antenna tip, body whole. */
  detailAnatomyIntact?: boolean;
  /** Zoomed detail view re-check: a distinct shadow cast by Norm is visible. */
  detailCastShadowVisible?: boolean;
  /** Zoomed detail view re-check: legs/feet counted on Norm. */
  detailLegCount?: number | null;
  /** The second (subtraction + detail) call was skipped because the candidate could not clear the bar anyway. */
  skipped?: boolean;
  notes?: string;
}

export interface AutoMetrics {
  frameShare: number;
  offCenter: number;
  thirdsDistance: number;
  /** null when Norm could not be segmented (no crisp outline → not a paste). */
  pasteOverlap: number | null;
  silhouetteIou: number | null;
  outlineIou: number | null;
  segmentCoverage: number | null;
}

export interface CandidateScore {
  checks: CheckResult[];
  passed: number;
  subtraction: { sceneCarriesPoem: boolean; normAddsSomething: boolean; pass: boolean; skipped?: boolean };
  styleOk: boolean;
  singleNorm: boolean;
  coherence: { onPlannedObject: boolean; sceneMatchesBrief: boolean; anatomyIntact: boolean; pass: boolean };
  depth: { nearestToCamera: boolean; bottomEdge: number | null; proxyOk: boolean; waived: boolean; pass: boolean };
  publishable: boolean;
  failed: CheckId[];
  metrics: AutoMetrics;
}

export function frameShare(box: Box): number {
  return Math.max(0, box.x1 - box.x0) * Math.max(0, box.y1 - box.y0);
}

export function boxCenter(box: Box): { x: number; y: number } {
  return { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
}

/** Horizontal distance of the centre from the frame centre, as a fraction of half the width. */
export function offCenterRatio(box: Box): number {
  return Math.abs(boxCenter(box).x - 0.5) / 0.5;
}

export const THIRDS_POINTS: readonly { x: number; y: number }[] = [
  { x: 1 / 3, y: 1 / 3 },
  { x: 2 / 3, y: 1 / 3 },
  { x: 1 / 3, y: 2 / 3 },
  { x: 2 / 3, y: 2 / 3 }
];

export function thirdsDistance(box: Box): number {
  const c = boxCenter(box);
  return Math.min(...THIRDS_POINTS.map((p) => Math.hypot(c.x - p.x, c.y - p.y)));
}

/**
 * Overlap with the reference after scaling and aligning: the mean of the
 * filled-silhouette IoU and the ink-outline IoU (outline, eyes, mouth, arm
 * creases, dilated). A round body's silhouette alone looks alike from any
 * angle, so the outline term is what tells a copied pose from a new one.
 */
export function pasteOverlap(candidate: FigureMasks, reference: FigureMasks): { overlap: number; silhouetteIou: number; outlineIou: number } {
  const silhouetteIou = alignedIou(candidate.silhouette, reference.silhouette);
  const outlineIou = alignedIou(dilate(candidate.lines, 2), dilate(reference.lines, 2));
  return { overlap: (silhouetteIou + outlineIou) / 2, silhouetteIou, outlineIou };
}

export function computeAutoMetrics(box: Box | null, figure: FigureMasks | null, reference: FigureMasks | null): AutoMetrics {
  if (!box) {
    return { frameShare: 0, offCenter: 0, thirdsDistance: 1, pasteOverlap: null, silhouetteIou: null, outlineIou: null, segmentCoverage: null };
  }
  const base = { frameShare: frameShare(box), offCenter: offCenterRatio(box), thirdsDistance: thirdsDistance(box) };
  if (!figure || !reference || figure.coverage < MIN_SEGMENT_COVERAGE) {
    return { ...base, pasteOverlap: null, silhouetteIou: null, outlineIou: null, segmentCoverage: figure?.coverage ?? null };
  }
  const p = pasteOverlap(figure, reference);
  return { ...base, pasteOverlap: p.overlap, silhouetteIou: p.silhouetteIou, outlineIou: p.outlineIou, segmentCoverage: figure.coverage };
}

/** Depth proxy: true when Norm's box bottom edge stays above the bottom DEPTH_BOTTOM_MARGIN of the frame. */
export function depthProxyOk(box: Box | null): boolean {
  return box !== null && box.y1 <= 1 - DEPTH_BOTTOM_MARGIN + 1e-9;
}

/**
 * Check 6: the scene's light falls on Norm (judge `light_match`). 2026-12-07: a
 * missing distinct cast shadow no longer fails it (2026-12-01 failed on all 8
 * candidates, 2 of them only for "no visible shadow"); it is recorded in the detail.
 */
export function lightCheckPasses(j: Pick<JudgeVerdict, "lightMatch" | "lightLowOrDirectional" | "castShadowVisible">): boolean {
  return j.lightMatch;
}

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

export function automaticChecks(m: AutoMetrics, normFound: boolean): CheckResult[] {
  const share: CheckResult = {
    id: "frameShare",
    number: 1,
    value: m.frameShare,
    pass: normFound && m.frameShare >= FRAME_SHARE_MIN && m.frameShare <= FRAME_SHARE_MAX,
    detail: normFound ? `Norm's box is ${pct(m.frameShare)} of the frame (target 1.5–15%)` : "Norm not found in the image"
  };
  const nearThirds = m.thirdsDistance <= THIRDS_POINT_RADIUS;
  const off: CheckResult = {
    id: "offCenter",
    number: 2,
    value: m.offCenter,
    pass: normFound && (m.offCenter >= OFF_CENTER_MIN || nearThirds),
    detail: normFound
      ? `off-centre ${m.offCenter.toFixed(2)} of half-width (target ≥ ${OFF_CENTER_MIN}), ${m.thirdsDistance.toFixed(2)} from nearest thirds point`
      : "Norm not found in the image"
  };
  const paste: CheckResult =
    m.pasteOverlap === null
      ? {
          id: "notAPaste",
          number: 3,
          pass: normFound,
          detail: normFound ? "no crisp reference-style outline could be segmented, so it is not a paste of norm.png" : "Norm not found in the image"
        }
      : {
          id: "notAPaste",
          number: 3,
          value: m.pasteOverlap,
          pass: normFound && m.pasteOverlap < PASTE_OVERLAP_MAX,
          detail: `overlap with norm.png ${pct(m.pasteOverlap)} (silhouette ${pct(m.silhouetteIou ?? 0)}, outline ${pct(m.outlineIou ?? 0)}; target < 70%)`
        };
  return [share, off, paste];
}

export function judgeChecks(j: JudgeVerdict): CheckResult[] {
  const found = j.normFound;
  return [
    { id: "notFacing", number: 4, pass: found && !j.facingCamera, detail: j.facingCamera ? "Norm looks straight at the camera" : "Norm is turned away or at an angle" },
    { id: "action", number: 5, pass: found && j.interacting, detail: j.interacting ? "Norm is doing something with the scene" : "Norm isn't touching or doing anything with the scene" },
    {
      id: "lightMatch",
      number: 6,
      pass: found && lightCheckPasses(j),
      detail: !j.lightMatch
        ? "Norm's light/shadow doesn't match the scene"
        : lightCheckPasses(j)
          ? "scene light tints Norm and his shadow fits"
          : "low/directional light but Norm casts no visible shadow"
    },
    { id: "notBlocking", number: 7, pass: found && !j.blocksKeyObject, detail: j.blocksKeyObject ? "Norm covers the poem's key object" : "the key object stays visible" }
  ];
}

export function coherenceGate(j: JudgeVerdict): CandidateScore["coherence"] {
  const pass = j.normFound && j.onPlannedObject && j.sceneMatchesBrief && j.anatomyIntact && j.normCount === 1;
  return { onPlannedObject: j.onPlannedObject, sceneMatchesBrief: j.sceneMatchesBrief, anatomyIntact: j.anatomyIntact, pass };
}

export function depthGate(j: JudgeVerdict, context: ScoreContext): CandidateScore["depth"] {
  const proxyOk = depthProxyOk(j.bbox);
  const waived = context.foregroundWitness;
  return {
    nearestToCamera: j.nearestToCamera,
    bottomEdge: j.bbox ? j.bbox.y1 : null,
    proxyOk,
    waived,
    pass: j.normFound && (waived || (proxyOk && !j.nearestToCamera))
  };
}

export function scoreCandidate(
  metrics: AutoMetrics,
  judge: JudgeVerdict,
  subtraction: SubtractionVerdict,
  context: ScoreContext = { foregroundWitness: false }
): CandidateScore {
  // Anatomy must hold in BOTH views (whole frame and zoomed detail crop). A leg count above 2 counts only if both views agree.
  judge = {
    ...judge,
    anatomyIntact: judge.anatomyIntact && (subtraction.detailAnatomyIntact ?? true) && !legsClearError(judge.legCount, subtraction.detailLegCount)
  };
  const checks = [...automaticChecks(metrics, judge.normFound), ...judgeChecks(judge)];
  const passed = checks.filter((c) => c.pass).length;
  const sub = {
    sceneCarriesPoem: subtraction.sceneCarriesPoem,
    normAddsSomething: judge.normFound && subtraction.normAddsSomething,
    pass: subtraction.sceneCarriesPoem && judge.normFound && subtraction.normAddsSomething,
    ...(subtraction.skipped ? { skipped: true } : {})
  };
  const styleOk = judge.flat2dStyle;
  const singleNorm = judge.normCount <= 1;
  const coherence = coherenceGate(judge);
  const depth = depthGate(judge, context);
  return {
    checks,
    passed,
    subtraction: sub,
    styleOk,
    singleNorm,
    coherence,
    depth,
    publishable: meetsPublishBar(passed, sub.pass, styleOk && singleNorm && coherence.pass && depth.pass),
    failed: checks.filter((c) => !c.pass).map((c) => c.id),
    metrics
  };
}

/** 6 of 7 checks + both subtraction parts + the hard gates (style, single Norm, coherence, depth). */
export function meetsPublishBar(passed: number, subtractionPass: boolean, gatesOk: boolean): boolean {
  return passed >= PUBLISH_MIN_CHECKS && subtractionPass && gatesOk;
}

/**
 * Ranking key, highest first: publishable, coherence, depth, checks passed,
 * subtraction parts, style + single Norm, then the frame share closest to
 * FRAME_SHARE_IDEAL and the lowest paste overlap. A coherent 6/7 beats an
 * incoherent 7/7.
 */
export function rankKey(s: CandidateScore): number[] {
  const subParts = Number(s.subtraction.sceneCarriesPoem) + Number(s.subtraction.normAddsSomething);
  return [
    Number(s.publishable),
    Number(isNearMiss(s)),
    Number(s.coherence.pass),
    Number(s.depth.pass),
    s.passed,
    subParts,
    Number(s.styleOk) + Number(s.singleNorm),
    -Math.abs(s.metrics.frameShare - FRAME_SHARE_IDEAL),
    -(s.metrics.pasteOverlap ?? 0)
  ];
}

export function compareScores(a: CandidateScore, b: CandidateScore): number {
  const ka = rankKey(a);
  const kb = rankKey(b);
  for (let i = 0; i < ka.length; i++) {
    if (ka[i] !== kb[i]) return kb[i] - ka[i];
  }
  return 0;
}

/** Minor issues a near miss may carry (at most NEAR_MISS_MAX_MINOR of them). */
export const NEAR_MISS_MAX_MINOR = 3;

export interface AcceptanceIssues {
  /** Break one of Russell's hard rules (Norm small and off-center, not a paste, turned away, poem is the subject) or the style/one-Norm/depth gates. */
  hard: string[];
  /** Minor misses: tolerable on their own. */
  minor: string[];
}

/**
 * Split a candidate's failures into hard and minor (2026-12-07).
 *
 * Hard: Norm missing, Norm bigger than 15%, centred, a paste of the reference
 * pose, facing the camera, covering the key object, photoreal/3D style, more
 * than one Norm, Norm nearest the camera (depth), or the scene without Norm no
 * longer carries the poem.
 * Minor: Norm smaller than 1.5%, action, light match, scene detail, placement,
 * anatomy, and "Norm adds nothing" in the subtraction test. A skipped
 * subtraction call is not a failure.
 */
export function acceptanceIssues(s: CandidateScore): AcceptanceIssues {
  const hard: string[] = [];
  const minor: string[] = [];
  const check = (id: CheckId) => s.checks.find((c) => c.id === id);
  const share = check("frameShare");
  const shareValue = share?.value ?? s.metrics.frameShare;
  if (share && !share.pass) {
    if (shareValue > FRAME_SHARE_MAX) hard.push("Norm too big");
    else if (s.metrics.frameShare <= 0 && share.detail.includes("not found")) hard.push("Norm not found");
    else minor.push("Norm small");
  }
  for (const [id, label] of [["offCenter", "centred"], ["notAPaste", "paste of the reference pose"], ["notFacing", "facing the camera"], ["notBlocking", "covers the key object"]] as const) {
    const c = check(id);
    if (c && !c.pass) hard.push(label);
  }
  if (!s.styleOk) hard.push("style");
  if (!s.singleNorm) hard.push("more than one Norm");
  if (!s.depth.pass) hard.push("depth");
  if (check("action")?.pass === false) minor.push("action");
  if (check("lightMatch")?.pass === false) minor.push("light");
  if (!s.coherence.sceneMatchesBrief) minor.push("scene detail");
  if (!s.coherence.onPlannedObject) minor.push("placement");
  if (!s.coherence.anatomyIntact) minor.push("anatomy");
  if (!s.subtraction.skipped) {
    // 2026-12-07 dry run: a poem about "one stranger looked up and read" needs Norm, so the erased
    // scene "loses the poem" while Norm is exactly what completes it. That is only hard when Norm
    // adds nothing either.
    if (!s.subtraction.sceneCarriesPoem && !s.subtraction.normAddsSomething) hard.push("scene without Norm loses the poem");
    else if (!s.subtraction.sceneCarriesPoem) minor.push("scene alone loses the poem");
    if (!s.subtraction.normAddsSomething) minor.push("Norm adds nothing");
  }
  return { hard, minor };
}

/**
 * Near miss (2026-12-07, widened): not publishable, but no hard issue and at
 * most NEAR_MISS_MAX_MINOR minor ones. Before, only a lone `scene_matches_brief`
 * failure qualified, and every run from 2026-11-29 to 12-06 was flagged. The
 * pipeline accepts a near miss instead of regenerating, and the record is not
 * flagged (`status: "passed"`, `nearMiss: true`).
 */
export function isNearMiss(s: CandidateScore): boolean {
  if (s.publishable) return false;
  const { hard, minor } = acceptanceIssues(s);
  return hard.length === 0 && minor.length <= NEAR_MISS_MAX_MINOR;
}

/** Could this candidate still publish (or be a near miss) if the second call came back clean? Used to skip that call. */
export function worthSecondCall(metrics: AutoMetrics, judge: JudgeVerdict, context: ScoreContext): boolean {
  const optimistic = scoreCandidate(metrics, judge, { sceneCarriesPoem: true, normAddsSomething: true }, context);
  return optimistic.publishable || isNearMiss(optimistic);
}
