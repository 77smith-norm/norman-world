/**
 * Month landscapes: the wide painted hero for a month archive and its card on
 * the year page. One symbolic scene that carries the month's overall feeling,
 * with Norm hidden in it as a tiny Where's Waldo figure (never a portrait).
 *
 * The month brief (prompts/YYYY-MM-landscape-brief.json) is written by the
 * agent from that month's entries; this module turns it into the prompt and
 * judges candidates. Generation and judging run through the OpenClaw CLI.
 */
export interface LandscapeBrief {
  month: string;
  /** One line: the month's feeling, for the record. */
  theme: string;
  /** The scene, as nature/place metaphors. No screens, logos or text. */
  scene: string;
  /** Where Norm hides and what he is doing there, e.g. "far up the track near the right third, seen from behind, ...". */
  norm: string;
}

export const LANDSCAPE_IMAGE_MODELS = ["google/gemini-nano-banana-2.1", "google/gemini-3-pro-image"] as const;

export const NORM_FORM =
  "Norm, a small round plump white creature with a thick black outline, tiny dark eyes and a thin curved antenna ending in a small golden orb. His whole body is one round ball with two stubby feet: no separate head or neck, no hat, no clothes, never tall or oval";

export function parseLandscapeBrief(raw: string, month: string): LandscapeBrief {
  const data = JSON.parse(raw) as Partial<LandscapeBrief>;
  for (const key of ["theme", "scene", "norm"] as const) {
    if (typeof data[key] !== "string" || !data[key]!.trim()) throw new Error("landscape brief is missing \"" + key + "\"");
  }
  if (data.month && data.month !== month) throw new Error("landscape brief is for " + data.month + ", not " + month);
  return { month, theme: data.theme!.trim(), scene: data.scene!.trim(), norm: data.norm!.trim() };
}

export function buildLandscapePrompt(brief: LandscapeBrief): string {
  return [
    "Wide 16:9 landscape painting. Soft, painterly digital illustration with vivid but harmonious colors and strong depth: a detailed foreground, a layered middle ground and distant atmospheric haze. The landscape itself is the subject.",
    "The scene: " + brief.scene,
    "Hidden somewhere in this scene, very small and easy to miss, like the tiny figure in a Where's Waldo picture: " + NORM_FORM + ". " + brief.norm,
    "Norm is tiny: about 2% of the image width, no bigger than a distant fence post. He sits in the middle distance off to one side on a rule-of-thirds line, never in the center and never in the foreground. He is seen at an angle or from behind (not posing for the viewer), does not glow, is lit by the scene's own light and casts a matching shadow, so a viewer finds him only on a second look. He is the only character.",
    "Do not include any text, letters, words, signatures or watermarks."
  ].join("\n\n");
}

export const LANDSCAPE_JUDGE_PROMPT = [
  "This wide painting is a month landscape that hides one tiny figure, Norm: " + NORM_FORM + ".",
  "Look carefully across the whole image, including small details. Reply with only one JSON object, no prose:",
  '{"normFound": boolean, "normCount": number, "normWidthPercent": number, "normCenterX": number, "normCenterY": number, "inForeground": boolean, "facingViewer": boolean, "hasText": boolean, "painterly": number, "mood": string}',
  "normWidthPercent is Norm's width as a percent of the image width. normCenterX and normCenterY are Norm's center from 0 to 1 (0,0 is top left). painterly is 1-10 for how well it works as a soft, atmospheric, painterly landscape. hasText is true if any letters, words or watermarks appear. mood is a few words for the feeling."
].join("\n");

export interface LandscapeVerdict {
  normFound: boolean;
  normCount: number;
  normWidthPercent: number;
  normCenterX: number;
  normCenterY: number;
  inForeground: boolean;
  facingViewer: boolean;
  hasText: boolean;
  painterly: number;
  mood: string;
}

export function parseLandscapeVerdict(text: string): LandscapeVerdict {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("judge returned no JSON");
  const v = JSON.parse(text.slice(start, end + 1));
  const num = (x: unknown, d: number) => (typeof x === "number" && Number.isFinite(x) ? x : d);
  return {
    normFound: v.normFound === true,
    normCount: num(v.normCount, v.normFound ? 1 : 0),
    normWidthPercent: num(v.normWidthPercent, 100),
    normCenterX: num(v.normCenterX, 0.5),
    normCenterY: num(v.normCenterY, 0.5),
    inForeground: v.inForeground === true,
    facingViewer: v.facingViewer === true,
    hasText: v.hasText === true,
    painterly: num(v.painterly, 0),
    mood: typeof v.mood === "string" ? v.mood : ""
  };
}

/**
 * Hard rules only: Norm present once, small, off-center, no text, and a decent
 * painting. Facing and foreground placement lower the score rather than fail,
 * so the judge does not cause needless retries.
 */
export function landscapeProblems(v: LandscapeVerdict): string[] {
  const problems: string[] = [];
  if (!v.normFound || v.normCount < 1) problems.push("Norm not found");
  if (v.normCount > 1) problems.push("more than one Norm");
  if (v.normWidthPercent > 6) problems.push("Norm too large (" + v.normWidthPercent + "% of width)");
  if (Math.abs(v.normCenterX - 0.5) < 0.1 && Math.abs(v.normCenterY - 0.5) < 0.15) problems.push("Norm is centered");
  if (v.hasText) problems.push("text in image");
  if (v.painterly < 6) problems.push("weak painting (" + v.painterly + "/10)");
  return problems;
}

export function landscapeScore(v: LandscapeVerdict): number {
  return v.painterly - (v.inForeground ? 1.5 : 0) - (v.facingViewer ? 1 : 0) - Math.max(0, v.normWidthPercent - 3) * 0.5;
}
