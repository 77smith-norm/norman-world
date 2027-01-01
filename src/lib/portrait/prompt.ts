/**
 * Portrait prompt, regeneration feedback and vision-judge prompts.
 */
import type { PortraitPlan } from "./plan";
import type { CandidateScore, CheckId, JudgeVerdict, SubtractionVerdict } from "./score";
import type { Box } from "./mask";

/** Russell's integration block (2026-11-30), verbatim. */
export const INTEGRATION_BLOCK =
  "Norm is a small supporting figure, not the focal point. Place Norm off-center, on a rule-of-thirds line, taking up less than 15% of the frame. Show Norm turned away from or at an angle to the camera, doing something tied to the scene. The scene's light, shadow and weather fall on Norm. Do not copy the reference image's pose, angle, framing or expression.";

export const SHEET_LABEL = "identity only, not pose";

export const STYLE_LEAD =
  "A flat 2D soft storybook illustration: clean dark outlines, flat colour fills with soft gradients, simple painted shapes, no photographic texture or realism, not a 3D render. Square format. No text, letters or words anywhere.";

export const STYLE_CLOSE =
  "Keep the whole picture, scene and Norm alike, in that same flat 2D illustration style — never photorealistic, never a 3D render, no glossy or plastic shading. Norm stays round, never flattened or stretched. Do not include any text, letters, or words in the image.";

export const ANATOMY_LINE =
  "Norm's anatomy stays intact: exactly one thin curved antenna rising from the top of his head, with the small golden orb attached at its tip (never floating loose or drawn as a separate light); one round body; two small stubby arms attached at the sides of the body about halfway up; and exactly two short rounded feet under the body, one on each side (in a side or three-quarter view that reads as a front foot and a back foot, with nothing between them). His arms are not feet: even when an arm touches or rests on something it stays an arm reaching out from mid-body, never planted on the ground like a foot. The small bumps along the bottom edge of the character sheet are only these two feet seen from different angles, so draw exactly two feet in every view.";

function depthLine(plan: PortraitPlan): string {
  if (plan.shot.foregroundWitness) {
    return "This shot deliberately places Norm as a small foreground witness at the frame edge, with the scene stretching away beyond him.";
  }
  return "Depth: Norm is in the mid-ground, at the same distance as the scene object he is on. The camera floats in the scene's open foreground (over open floor, ground, water or air): it is never mounted on a deck, dock, vessel, table, desk, counter or other structure, the bottom edge of the frame shows only that open foreground, and nothing is beneath Norm but the object named in his placement — never a second table, bench, ledge or surface between him and the camera. He is never the nearest object to the camera.";
}

export function buildPortraitPrompt(plan: PortraitPlan, normDescription: string, feedback: string[] = []): string {
  const b = plan.brief;
  const lines = [
    STYLE_LEAD,
    "",
    `The attached image is Norm's character sheet: ${SHEET_LABEL}. Use it only to learn what Norm looks like. Do not reproduce the sheet's layout, background, poses, angles or expressions.`,
    "",
    `The poem is the subject; Norm is a witness. Poem: "${b.sentiment}"`,
    `Subject: ${b.subject}. Moment: ${b.moment}. Feeling: ${b.feeling}. Mood: ${b.mood}.`,
    `Scene: ${b.setting}`,
    `Camera: ${plan.shot.prompt}`,
    `Light: ${b.light}`,
    `Focal point: ${b.focalPoint}. Keep ${b.keyObject} clearly visible and unobstructed.`,
    "",
    `Then add exactly one Norm, in the scene, not on it: tiny, about 5–8% of the frame and never more than 10%. Identity: ${normDescription.trim()}`,
    `Placement (exact): Norm ${plan.placement}. He is on that exact spot in the scene described above — not on an extra vehicle, object or structure — and do not add any major objects that the scene description doesn't name. The foreground stays empty of platforms: no deck, dock, railing, boat edge, extra table, desk, counter or ledge beneath or in front of him. Do not invent a foreground snow drift, mound, hill, or a second/cropped copy of the named object or roof for him to sit on. Words like "near edge", "near corner", "near end" or "in front of" in his placement mean a spot on that same named object, seen across the room in the mid-ground — never a separate surface closer to the camera. The whole scene fits inside the frame at once: every object the scene names is fully visible, including the entire object Norm sits on — Norm and that object are inside the picture together, never the platform the camera rests on.`,
    depthLine(plan),
    `Today Norm is ${plan.role.prompt}: ${plan.action}. He is physically part of the scene, sitting, standing or leaning on that solid surface, never floating in front of it. He is ${plan.facing.prompt}, placed ${plan.position.prompt} as nearly as his placement allows (the placement wins): frame the camera so the object he is on falls near that point, and if it can't, leave him on that object anyway (scaled to fit it, even if smaller) — never add a rock, step, ledge, snow drift, mound, or a second copy of that object or roof there, and never draw a second Norm to fill that point. Expression: ${plan.expression} (this overrides his default smile).`,
    ANATOMY_LINE,
    INTEGRATION_BLOCK,
    `His white body takes on the colour of the scene's light (${b.light}), with a warm rim where the light is behind him, and he casts a clearly visible shadow on the surface under him, pointing away from the light; with low or directional light the shadow is long.`,
    STYLE_CLOSE
  ];
  if (feedback.length > 0) {
    lines.push("", "The previous attempt failed these checks; fix them:", ...feedback.map((f) => `- ${f}`));
  }
  return lines.join("\n");
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** One instruction per failed check, naming the check (used for regeneration). */
/** coherenceNotes: the judge's own words on what didn't match, passed through so the retry fixes specifics. */
export function feedbackFor(score: CandidateScore, plan: PortraitPlan, coherenceNotes?: string): string[] {
  const b = plan.brief;
  const out: string[] = [];
  const share = score.metrics.frameShare;
  const messages: Record<CheckId, string> = {
    frameShare:
      share > 0.15
        ? `Check 1 (frame share) failed: Norm filled ${pct(share)} of the frame. Make him much smaller, about 8% and never over 15%.`
        : `Check 1 (frame share) failed: Norm was ${share > 0 ? `only ${pct(share)} of the frame` : "missing"}. Make him clearly visible at about 6–10% of the frame.`,
    offCenter: `Check 2 (off-center) failed: Norm sat near the middle. Put him ${plan.position.prompt}.`,
    notAPaste: `Check 3 (not a paste) failed: Norm copied the reference pose. Draw a new pose: ${plan.facing.prompt}.`,
    notFacing: `Check 4 (facing) failed: Norm looked straight at the camera. Turn him away: ${plan.facing.prompt}, looking toward ${b.focalPoint}.`,
    action: `Check 5 (action) failed: Norm looked idle and disconnected from the scene. Show him doing this: ${plan.action}. Looking at, reading or watching something in the scene counts as engagement; he does not have to touch it.`,
    lightMatch: `Check 6 (light match) failed: Norm's light or shadow didn't match. Tint him with the scene light (${b.light}), add rim light, and cast a clearly visible, long shadow on the surface under him, away from the light.`,
    notBlocking: `Check 7 (not blocking) failed: Norm covered ${b.keyObject}. Keep ${b.keyObject} fully visible and move Norm aside.`
  };
  for (const id of score.failed) out.push(messages[id]);
  if (!score.subtraction.skipped && !score.subtraction.sceneCarriesPoem) {
    out.push(`Subtraction test (a) failed: without Norm the scene didn't carry the poem. Make ${b.subject} and ${b.keyObject} the clear subject.`);
  }
  if (!score.subtraction.skipped && !score.subtraction.normAddsSomething) {
    out.push(`Subtraction test (b) failed: the picture lost nothing without Norm. Give him a real part in the story: ${plan.action}.`);
  }
  if (!score.coherence.pass) {
    const parts: string[] = [];
    if (!score.coherence.onPlannedObject) parts.push(`Norm wasn't where the brief puts him; place him so that he ${plan.placement}, not on any other object`);
    if (!score.coherence.sceneMatchesBrief) parts.push(`the scene's objects didn't match the brief; draw exactly what it describes (${b.keyObject}) and add nothing else`);
    if (!score.coherence.anatomyIntact) parts.push("Norm's anatomy broke; one antenna from the top of his head with the golden orb attached at its tip, exactly two short rounded feet under his body (one on each side, nothing between them) and two stubby arms at mid-body, held off the ground");
    const notes = coherenceNotes?.trim();
    const seen = notes && notes.toLowerCase() !== "ok" ? ` The judge saw: ${notes.replace(/[.\s]+$/, "")}. Correct each of those.` : "";
    out.push(`Scene-coherence gate failed: ${parts.join("; ") || "draw exactly one Norm, on the planned spot"}.${seen}`);
  }
  if (!score.depth.pass && !score.depth.waived) {
    out.push(
      `Depth gate failed: Norm was the nearest object to the camera${score.depth.proxyOk ? "" : " (his feet were at the bottom edge of the frame)"}. Put him in the mid-ground so that he ${plan.placement} (directly on that single named object at its distance, scaled to fit it — never on a foreground drift, mound, platform, or a second/cropped copy of that object or roof nearer the camera; do not add or extend one), smaller (about 2–6%), with open floor or ground between him and the camera.`
    );
  }
  if (!score.singleNorm) out.push(singleNormFeedback(plan));
  if (!score.styleOk) out.push(`Style failed: the scene drifted toward photoreal or 3D painting. Draw everything, ${b.keyObject}, the whole setting and Norm alike, as a flat 2D storybook illustration with clean dark outlines and flat colour fills: no photographic textures, glossy 3D shading or depth-of-field blur.`);
  return out;
}

const SINGLE_NORM_PREFIX = "Single-Norm gate failed";

export function singleNormFeedback(plan: PortraitPlan): string {
  return `${SINGLE_NORM_PREFIX}: the picture showed more than one Norm. Draw exactly one Norm, the one who ${plan.placement}, and remove every other Norm, above all a larger one nearer the camera or on a nearer roof, wall or ledge, or an extra one filling an empty rule-of-thirds point; a small, distant Norm on the right object is correct.`;
}

/**
 * 2026-12-31: retry feedback came only from the best candidate, so a round where another
 * candidate drew two Norms gave no single-Norm warning and the next round drew two Norms.
 * Add the single-Norm line when any candidate scored in the round had more than one Norm.
 */
export function withRoundSingleNormGuard(feedback: string[], roundScores: CandidateScore[], plan: PortraitPlan): string[] {
  if (feedback.some((f) => f.startsWith(SINGLE_NORM_PREFIX))) return feedback;
  if (!roundScores.some((s) => !s.singleNorm)) return feedback;
  return [...feedback, singleNormFeedback(plan)];
}

export function buildJudgePrompt(plan: PortraitPlan): string {
  const b = plan.brief;
  return [
    "You are an art critic scoring how well a small cartoon character, Norm, is integrated into an illustration.",
    "Norm: a small round white creature with a thick black outline, a thin curved antenna ending in a golden orb, dark eyes, stubby arms and legs.",
    `The picture illustrates this poem: "${b.sentiment}". The poem's key object is: ${b.keyObject}.`,
    `The planned scene (without Norm): ${b.setting}`,
    `The planned light: ${b.light}`,
    `The planned placement: Norm ${plan.placement}.`,
    "Answer only about what is actually visible. Judge whether the picture works as a whole: when a detail is ambiguous, small or only slightly off, give it the benefit of the doubt. Answer against Norm only for clear problems. Reply with ONLY one JSON object, no prose, with exactly these keys:",
    '{"norm_found": boolean, "bbox": [x0, y0, x1, y1], "facing_camera": boolean, "interacting": boolean, "light_match": boolean, "light_low_or_directional": boolean, "cast_shadow_visible": boolean, "blocks_key_object": boolean, "flat_2d_style": boolean, "norm_count": integer, "on_planned_object": boolean, "scene_matches_brief": boolean, "anatomy_intact": boolean, "leg_count": integer, "nearest_to_camera": boolean, "coherence_notes": string, "notes": string}',
    "- bbox: Norm's tight bounding box including his antenna, integers 0-1000, origin top-left; [0,0,0,0] if not found.",
    "- facing_camera: true if Norm's face looks straight at the viewer.",
    "- norm_count: how many Norm figures appear in the image (0, 1, 2, ...).",
    "- interacting: true if Norm is visibly engaged with the scene in any way: touching, holding, leaning on or sitting on part of it, or looking at, reading, watching or listening to something in it (his head or gaze turned toward it). false only if he looks idle, posing or disconnected from the scene.",
    "- light_match: true if the scene's light falls on Norm: his whites pick up some of the light's colour, or he is shaded or rim-lit consistently with it. false only if his lighting clearly contradicts the scene (e.g. brightly lit from the opposite side, or stark flat white in a strongly coloured light). Do not fail him merely because a cast shadow is faint or hard to see.",
    "- light_low_or_directional: true if the scene's light is low or clearly directional (sunset, sunrise, a lamp, a spotlight, strong sun from one side).",
    "- cast_shadow_visible: true only if you can see a distinct shadow cast by Norm on a surface (deck, ground, water), not just shading on his body.",
    "- on_planned_object: true if Norm is on, or right beside, the object/part named in the planned placement, or on the same surface. false only if he is clearly somewhere else: on a different or extra object (such as an invented foreground platform between him and the camera), or floating.",
    "- scene_matches_brief: true if the poem's key object and the scene's one or two main elements are present and recognisable in kind and condition (e.g. a rusted derelict hull is not a working ship with a wheelhouse), and no extra major object competes with them. Ignore minor props, background details and exact counts of small items; judge only what carries the poem.",
    "- anatomy_intact: true if there is one antenna rising from the top of Norm's head with the golden orb attached at its tip, and his body is whole. false only for a clear error: a detached or floating orb, a missing or doubled antenna, or a clearly separate extra leg or foot that makes a tripod. The small rounded bump on the back of his body in side and back views is part of his design (see the character sheet), and his stubby arms are arms, not legs: neither is an extra leg.",
    "- leg_count: how many feet Norm visibly has (he should have 2). Look along the underside of his body and count the distinct rounded foot stubs he stands or sits on. In a side or three-quarter view his two feet read as a front and a back foot. Report 3 only when you can point to three separate foot-like stubs of similar size underneath him. Note that his two stubby arms are not legs (an arm is attached higher up, on the flank at mid-body, even when it rests on a surface), and neither is the small rounded bump on the back of his body, a shadow, or a fold of his outline.",
    "- nearest_to_camera: true only if Norm is clearly closer to the camera than the object named in his placement: on an invented foreground surface, or out in the open foreground between the camera and that object. false if he is on, or right at, that object (its step, threshold, edge or front) at about its distance, even when that puts him slightly in front of it or makes him the nearest figure in a scene with only one main object.",
    "- coherence_notes: one short sentence naming any coherence problem (wrong object, extra object, broken anatomy), or \"ok\".",
    "- blocks_key_object: true if Norm covers or hides a meaningful part of the key object.",
    "- flat_2d_style: true only if the WHOLE image, background included, is a flat 2D illustration with outlines and flat fills; false if the scene is photorealistic, photographic or 3D-rendered, even when Norm himself is drawn flat.",
    "- notes: one short sentence."
  ].join("\n");
}

export function buildSubtractionPrompt(plan: PortraitPlan, withDetail = false): string {
  const b = plan.brief;
  const lines = [
    withDetail
      ? "Three images are attached. Image 1 is an illustration. Image 2 is the same illustration with the small white character (Norm) roughly erased. Image 3 is a zoomed crop of image 1 around Norm and the surface below him."
      : "Two images are attached. Image 1 is an illustration. Image 2 is the same illustration with the small white character (Norm) roughly erased.",
    `The illustration is meant to carry this poem: "${b.sentiment}" (key object: ${b.keyObject}).`,
    "Reply with ONLY one JSON object, no prose:",
    withDetail
      ? '{"scene_carries_poem": boolean, "norm_adds_something": boolean, "detail_anatomy_intact": boolean, "detail_leg_count": integer, "detail_cast_shadow_visible": boolean, "notes": string}'
      : '{"scene_carries_poem": boolean, "norm_adds_something": boolean, "notes": string}',
    "- scene_carries_poem: in image 2 (Norm erased), does the scene alone still clearly convey the poem?",
    "- norm_adds_something: comparing image 1 with image 2, does image 1 gain something real from Norm (story, emotion, scale, a point of view)? false if Norm is a distraction or the poem reads better without him."
  ];
  if (withDetail) {
    lines.push(
      "- detail_anatomy_intact: in image 3, is there exactly one thin antenna growing out of the top of Norm's head, with the golden orb joined to its tip by the antenna line (not floating loose, not sitting on or in front of another object), and is his body whole? Answer false only for a clear error: the orb is detached, the antenna is missing or doubled, or there is a clearly separate extra leg or foot. The small rounded bump on the back of his body and his stubby arms are not extra legs.",
      "- detail_leg_count: in image 3, how many feet does Norm have? (He should have exactly 2.) Count only the distinct rounded foot stubs under his body that he stands or sits on; in side view that is a front and a back foot. Note that his two stubby arms are not legs (they attach higher up, at mid-body, even when an arm rests on a surface), nor is a bump on his back or a shadow.",
      "- detail_cast_shadow_visible: in image 3, can you see a distinct shadow that Norm casts onto the surface he is on or beside (not just shading on his body)?"
    );
  }
  lines.push("- notes: one short sentence.");
  return lines.join("\n");
}

/** Extract the first JSON object from a model reply (tolerates code fences and prose). */
export function extractJsonObject(text: string): Record<string, unknown> {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  if (start < 0) throw new Error("no JSON object in judge reply");
  let depth = 0;
  let inString = false;
  for (let i = start; i < body.length; i++) {
    const ch = body[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return JSON.parse(body.slice(start, i + 1));
  }
  throw new Error("unterminated JSON object in judge reply");
}

function bool(v: unknown, key: string): boolean {
  if (typeof v === "boolean") return v;
  if (v === "true" || v === "yes") return true;
  if (v === "false" || v === "no") return false;
  throw new Error(`judge reply: ${key} must be boolean`);
}

/** Missing/unknown gate answers default to the failing value, so a terse judge can't wave an image through. */
function optBool(v: unknown, fallback: boolean): boolean {
  if (typeof v === "boolean") return v;
  if (v === "true" || v === "yes") return true;
  if (v === "false" || v === "no") return false;
  return fallback;
}

function optInt(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.round(n)) : null;
}

export function parseBox(v: unknown): Box | null {
  if (!Array.isArray(v) || v.length !== 4 || !v.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const [x0, y0, x1, y1] = (v as number[]).map((n) => Math.min(1000, Math.max(0, n)) / 1000);
  if (x1 - x0 <= 0 || y1 - y0 <= 0) return null;
  return { x0, y0, x1, y1 };
}

export function parseJudgeReply(text: string): JudgeVerdict {
  const o = extractJsonObject(text);
  const bbox = parseBox(o.bbox);
  const normFound = bool(o.norm_found, "norm_found") && bbox !== null;
  return {
    normFound,
    bbox: normFound ? bbox : null,
    facingCamera: bool(o.facing_camera, "facing_camera"),
    interacting: bool(o.interacting, "interacting"),
    lightMatch: bool(o.light_match, "light_match"),
    blocksKeyObject: bool(o.blocks_key_object, "blocks_key_object"),
    flat2dStyle: bool(o.flat_2d_style, "flat_2d_style"),
    lightLowOrDirectional: optBool(o.light_low_or_directional, false),
    castShadowVisible: optBool(o.cast_shadow_visible, false),
    onPlannedObject: optBool(o.on_planned_object, false),
    sceneMatchesBrief: optBool(o.scene_matches_brief, false),
    anatomyIntact: optBool(o.anatomy_intact, false),
    nearestToCamera: optBool(o.nearest_to_camera, true),
    legCount: optInt(o.leg_count),
    coherenceNotes: typeof o.coherence_notes === "string" ? o.coherence_notes : undefined,
    normCount: typeof o.norm_count === "number" && Number.isFinite(o.norm_count) ? Math.max(0, Math.round(o.norm_count)) : normFound ? 1 : 0,
    notes: typeof o.notes === "string" ? o.notes : undefined
  };
}

export function parseSubtractionReply(text: string): SubtractionVerdict {
  const o = extractJsonObject(text);
  const out: SubtractionVerdict = {
    sceneCarriesPoem: bool(o.scene_carries_poem, "scene_carries_poem"),
    normAddsSomething: bool(o.norm_adds_something, "norm_adds_something"),
    notes: typeof o.notes === "string" ? o.notes : undefined
  };
  if ("detail_anatomy_intact" in o) out.detailAnatomyIntact = optBool(o.detail_anatomy_intact, false);
  if ("detail_leg_count" in o) out.detailLegCount = optInt(o.detail_leg_count);
  if ("detail_cast_shadow_visible" in o) out.detailCastShadowVisible = optBool(o.detail_cast_shadow_visible, false);
  return out;
}
