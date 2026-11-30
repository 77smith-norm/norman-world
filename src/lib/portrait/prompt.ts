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
    `Then add exactly one Norm, in the scene, not on it: tiny, about 5–8% of the frame. Identity: ${normDescription.trim()}`,
    `Today Norm is ${plan.role.prompt}: ${plan.action}. He is physically part of the scene, sitting, standing or leaning on something solid that belongs to it, never floating in front of it. He is ${plan.facing.prompt}, placed ${plan.position.prompt}. Expression: ${plan.expression} (this overrides his default smile).`,
    INTEGRATION_BLOCK,
    "His white body takes on the colour of the scene's light, with a warm rim where the light is behind him and a shadow cast away from the light source.",
    STYLE_CLOSE
  ];
  if (feedback.length > 0) {
    lines.push("", "The previous attempt failed these checks; fix them:", ...feedback.map((f) => `- ${f}`));
  }
  return lines.join("\n");
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** One instruction per failed check, naming the check (used for regeneration). */
export function feedbackFor(score: CandidateScore, plan: PortraitPlan): string[] {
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
    action: `Check 5 (action) failed: Norm wasn't doing anything. Have him ${plan.action}, physically touching part of the scene.`,
    lightMatch: `Check 6 (light match) failed: Norm looked flat and pure white. Tint him with the scene light (${b.light}), add rim light, and cast his shadow away from the light.`,
    notBlocking: `Check 7 (not blocking) failed: Norm covered ${b.keyObject}. Keep ${b.keyObject} fully visible and move Norm aside.`
  };
  for (const id of score.failed) out.push(messages[id]);
  if (!score.subtraction.sceneCarriesPoem) {
    out.push(`Subtraction test (a) failed: without Norm the scene didn't carry the poem. Make ${b.subject} and ${b.keyObject} the clear subject.`);
  }
  if (!score.subtraction.normAddsSomething) {
    out.push(`Subtraction test (b) failed: the picture lost nothing without Norm. Give him a real part in the story: ${plan.action}.`);
  }
  if (!score.singleNorm) out.push("Single-Norm gate failed: the picture showed more than one Norm. Draw exactly one Norm.");
  if (!score.styleOk) out.push("Style failed: the scene drifted toward photoreal or 3D painting. Draw everything, boats, water and sky included, as a flat 2D storybook illustration with clean outlines and flat colour fills.");
  return out;
}

export function buildJudgePrompt(plan: PortraitPlan): string {
  const b = plan.brief;
  return [
    "You are a strict art critic scoring how well a small cartoon character, Norm, is integrated into an illustration.",
    "Norm: a small round white creature with a thick black outline, a thin curved antenna ending in a golden orb, dark eyes, stubby arms and legs.",
    `The picture illustrates this poem: "${b.sentiment}". The poem's key object is: ${b.keyObject}.`,
    "Answer only about what is actually visible. Reply with ONLY one JSON object, no prose, with exactly these keys:",
    '{"norm_found": boolean, "bbox": [x0, y0, x1, y1], "facing_camera": boolean, "interacting": boolean, "light_match": boolean, "blocks_key_object": boolean, "flat_2d_style": boolean, "norm_count": integer, "notes": string}',
    "- bbox: Norm's tight bounding box including his antenna, integers 0-1000, origin top-left; [0,0,0,0] if not found.",
    "- facing_camera: true if Norm's face looks straight at the viewer.",
    "- norm_count: how many Norm figures appear in the image (0, 1, 2, ...).",
    "- interacting: true if Norm touches, holds, sits on, leans on or clearly does something with part of the scene (merely standing and posing is false).",
    "- light_match: true only if Norm's whites are tinted by the scene's light colour AND his shadow falls in the direction the scene's light implies.",
    "- blocks_key_object: true if Norm covers or hides a meaningful part of the key object.",
    "- flat_2d_style: true only if the WHOLE image, background included, is a flat 2D illustration with outlines and flat fills; false if the scene is photorealistic, photographic or 3D-rendered, even when Norm himself is drawn flat.",
    "- notes: one short sentence."
  ].join("\n");
}

export function buildSubtractionPrompt(plan: PortraitPlan): string {
  const b = plan.brief;
  return [
    "Two images are attached. Image 1 is an illustration. Image 2 is the same illustration with the small white character (Norm) roughly erased.",
    `The illustration is meant to carry this poem: "${b.sentiment}" (key object: ${b.keyObject}).`,
    "Reply with ONLY one JSON object, no prose:",
    '{"scene_carries_poem": boolean, "norm_adds_something": boolean, "notes": string}',
    "- scene_carries_poem: in image 2 (Norm erased), does the scene alone still clearly convey the poem?",
    "- norm_adds_something: comparing image 1 with image 2, does image 1 gain something real from Norm (story, emotion, scale, a point of view)? false if Norm is a distraction or the poem reads better without him.",
    "- notes: one short sentence."
  ].join("\n");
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
    normCount: typeof o.norm_count === "number" && Number.isFinite(o.norm_count) ? Math.max(0, Math.round(o.norm_count)) : normFound ? 1 : 0,
    notes: typeof o.notes === "string" ? o.notes : undefined
  };
}

export function parseSubtractionReply(text: string): SubtractionVerdict {
  const o = extractJsonObject(text);
  return {
    sceneCarriesPoem: bool(o.scene_carries_poem, "scene_carries_poem"),
    normAddsSomething: bool(o.norm_adds_something, "norm_adds_something"),
    notes: typeof o.notes === "string" ? o.notes : undefined
  };
}
