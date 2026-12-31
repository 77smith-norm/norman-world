/**
 * Scene-first portrait planning.
 *
 * The poem is the subject and Norm is a witness. The daily agent writes a
 * SceneBrief describing the shot *without* Norm (subject, moment, feeling,
 * setting, light, focal point, key object). `planPortrait` then adds Norm:
 * a camera shot, a rule-of-thirds position, a role, a facing and an
 * expression matched to the mood. Shot, position, role and facing rotate
 * deterministically by date and avoid values used on recent days so the
 * portraits don't all start to look alike.
 */

export const MOODS = ["quiet", "wistful", "watchful", "tender", "hopeful", "solemn", "awed", "playful"] as const;
export type Mood = (typeof MOODS)[number];

export interface SceneBrief {
  date: string;
  /** The day's poem / sentiment sentence. */
  sentiment: string;
  /** What the poem is about, as a concrete visual subject. */
  subject: string;
  /** The moment in time the picture captures. */
  moment: string;
  /** The feeling the picture should leave. */
  feeling: string;
  mood: Mood;
  /** The setting described with no Norm in it. */
  setting: string;
  /** Light source, direction and colour (e.g. "low sun behind the tug, warm gold from the left"). */
  light: string;
  /** Where the eye should land. */
  focalPoint: string;
  /** The poem's key object, which Norm must never cover (e.g. "the towline"). */
  keyObject: string;
  /**
   * Where Norm physically is, on the key object or a named part of the setting:
   * "sits on the bow railing of the towed hull". Written as a verb phrase that
   * follows "Norm". Required: it goes into the prompt verbatim and the judge's
   * coherence gate checks it.
   */
  normPlacement: string;
  /** Optional: what Norm is doing, tied to the scene. Defaults to the role's action. */
  normAction?: string;
}

export interface Option {
  id: string;
  prompt: string;
}

export interface ShotOption extends Option {
  /** The shot deliberately puts Norm in the foreground as a witness (waives the depth gate). */
  foregroundWitness?: boolean;
}

export interface PositionOption extends Option {
  /** Target centre of Norm in normalized frame coordinates. */
  x: number;
  y: number;
}

export interface RoleOption extends Option {
  /** Default action; `{key}` is replaced with the brief's key object. */
  action: string;
}

export const SHOT_TYPES: readonly ShotOption[] = [
  { id: "wide-establishing", prompt: "Wide establishing shot: the setting fills the frame and the story reads at a distance." },
  { id: "low-angle", prompt: "Low camera close to the ground or water line, looking up toward the focal point." },
  { id: "high-overhead", prompt: "High view looking down on the scene, so shapes and lines carry the story." },
  {
    id: "from-behind",
    prompt: "Over-the-shoulder witness shot: the camera sits just behind Norm, who is small at the frame's lower edge, looking past him toward the focal point.",
    foregroundWitness: true
  },
  { id: "side-on", prompt: "Side-on view across the scene, layered in depth like a stage seen from the wings." },
  { id: "into-the-light", prompt: "Long view into the light source, forms backlit with warm rim light and long shadows." },
  { id: "framed-through", prompt: "Shot through a natural frame in the scene (a doorway, window, branches or rigging) toward the focal point." }
];

export const NORM_POSITIONS: readonly PositionOption[] = [
  { id: "lower-left-third", prompt: "on the lower-left rule-of-thirds point", x: 1 / 3, y: 2 / 3 },
  { id: "lower-right-third", prompt: "on the lower-right rule-of-thirds point", x: 2 / 3, y: 2 / 3 },
  { id: "upper-left-third", prompt: "on the upper-left rule-of-thirds point", x: 1 / 3, y: 1 / 3 },
  { id: "upper-right-third", prompt: "on the upper-right rule-of-thirds point", x: 2 / 3, y: 1 / 3 },
  { id: "left-third-line", prompt: "on the left vertical thirds line, at mid height", x: 1 / 3, y: 1 / 2 },
  { id: "right-third-line", prompt: "on the right vertical thirds line, at mid height", x: 2 / 3, y: 1 / 2 }
];

export const NORM_ROLES: readonly RoleOption[] = [
  { id: "witness", prompt: "a quiet witness to the moment", action: "watching {key} from a vantage point of his own" },
  { id: "helper", prompt: "a small helper inside the story", action: "lending a small hand to the work around {key}" },
  { id: "passenger", prompt: "a passenger riding along with the story", action: "settled into the scene, riding along and looking toward {key}" },
  { id: "stowaway", prompt: "a half-hidden stowaway the viewer discovers second", action: "tucked into a corner of the scene, peeking out at {key}" }
];

export const NORM_FACINGS: readonly Option[] = [
  { id: "from-behind", prompt: "seen from behind, the back of his round body toward the camera" },
  { id: "three-quarter-back", prompt: "seen from a three-quarter back angle, turned away from the camera" },
  { id: "profile", prompt: "seen in side profile, looking across the frame, not at the camera" }
];

export const EXPRESSIONS: Readonly<Record<Mood, string>> = {
  quiet: "a quiet, soft expression with lowered eyes, no big smile",
  wistful: "a wistful expression, gaze far away, mouth small and still",
  watchful: "a watchful, attentive expression, eyes on the focal point",
  tender: "a tender, gentle expression with a small soft smile",
  hopeful: "a softly hopeful expression, chin lifted a little",
  solemn: "a solemn, still expression with no smile",
  awed: "a quietly awed expression, eyes wide",
  playful: "a playful expression; his usual :3 smile fits today"
};

/** How many previous days each axis avoids repeating. */
export const ROTATION_WINDOW = { shot: 3, position: 2, role: 2, facing: 1 } as const;
export type RotationAxis = keyof typeof ROTATION_WINDOW;

export interface PortraitPlan {
  date: string;
  brief: SceneBrief;
  shot: ShotOption;
  position: PositionOption;
  role: RoleOption;
  facing: Option;
  expression: string;
  action: string;
  /** Verbatim from the brief: "sits on the bow railing of the towed hull". */
  placement: string;
}

/** The rotation picks of a past day, as stored in `memory/portrait-YYYY-MM-DD.json`. */
export interface RotationPicks {
  date: string;
  shot: string;
  position: string;
  role: string;
  facing: string;
}

/** FNV-1a 32-bit hash: stable across runtimes, so rotation is reproducible. */
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Pick one option for `axis` on `date`, skipping ids used within the axis's
 * window of recent days. Falls back to the full list if everything is excluded.
 */
export function rotatePick<T extends Option>(axis: RotationAxis, options: readonly T[], date: string, recent: readonly RotationPicks[]): T {
  const window = recent
    .filter((r) => r.date < date)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, ROTATION_WINDOW[axis]);
  const used = new Set(window.map((r) => r[axis]));
  const pool = options.filter((o) => !used.has(o.id));
  const candidates = pool.length > 0 ? pool : options;
  return candidates[fnv1a(`${date}:${axis}`) % candidates.length];
}

export function validateSceneBrief(input: unknown): string[] {
  const errors: string[] = [];
  if (!input || typeof input !== "object") return ["brief must be a JSON object"];
  const brief = input as Record<string, unknown>;
  for (const key of ["date", "sentiment", "subject", "moment", "feeling", "setting", "light", "focalPoint", "keyObject", "normPlacement"]) {
    if (typeof brief[key] !== "string" || !(brief[key] as string).trim()) errors.push(`${key} must be a non-empty string`);
  }
  if (typeof brief.date === "string" && !/^\d{4}-\d{2}-\d{2}$/.test(brief.date)) errors.push("date must be YYYY-MM-DD");
  if (!MOODS.includes(brief.mood as Mood)) errors.push(`mood must be one of ${MOODS.join(", ")}`);
  if (brief.normAction !== undefined && typeof brief.normAction !== "string") errors.push("normAction must be a string when present");
  if (typeof brief.setting === "string" && /\bnorm\b/i.test(brief.setting)) {
    errors.push("setting must describe the scene without Norm (Norm is added second)");
  }
  return errors;
}

/** "Norm sits on the railing." → "sits on the railing" (the prompt supplies "Norm"). */
export function normalizePlacement(text: string): string {
  return text.trim().replace(/^norm\s+/i, "").replace(/[.\s]+$/, "");
}

/**
 * Placements high on a structure (a roof ridge, chimney, tower...) sit high in the
 * frame. Pairing them with a lower thirds point made the generator invent a nearer
 * roof at that point and draw a second, larger Norm on it (2026-12-19, 2026-12-30),
 * so those placements only rotate through the upper and mid-height positions.
 */
export const ELEVATED_PLACEMENT = /\b(roofs?|rooftops?|ridge|chimneys?|gables?|eaves|steeples?|spires?|towers?|belfry|weathervane)\b/i;

export function positionOptionsFor(placement: string): readonly PositionOption[] {
  if (!ELEVATED_PLACEMENT.test(placement)) return NORM_POSITIONS;
  return NORM_POSITIONS.filter((p) => p.y < 2 / 3);
}

export function planPortrait(brief: SceneBrief, recent: readonly RotationPicks[] = []): PortraitPlan {
  const date = brief.date;
  const shot = rotatePick("shot", SHOT_TYPES, date, recent);
  const position = rotatePick("position", positionOptionsFor(brief.normPlacement), date, recent);
  const role = rotatePick("role", NORM_ROLES, date, recent);
  const facing = rotatePick("facing", NORM_FACINGS, date, recent);
  const action = brief.normAction?.trim() || role.action.replaceAll("{key}", brief.keyObject);
  return { date, brief, shot, position, role, facing, expression: EXPRESSIONS[brief.mood], action, placement: normalizePlacement(brief.normPlacement) };
}

export function rotationPicks(plan: PortraitPlan): RotationPicks {
  return { date: plan.date, shot: plan.shot.id, position: plan.position.id, role: plan.role.id, facing: plan.facing.id };
}
