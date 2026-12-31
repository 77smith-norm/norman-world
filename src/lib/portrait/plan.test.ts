import { describe, expect, it } from "vitest";
import { EXPRESSIONS, MOODS, NORM_FACINGS, NORM_POSITIONS, NORM_ROLES, ROTATION_WINDOW, SHOT_TYPES, fnv1a, planPortrait, rotatePick, rotationPicks, validateSceneBrief, normalizePlacement, positionOptionsFor, type RotationPicks } from "./plan";
import { brief } from "./testkit";

describe("validateSceneBrief", () => {
  it("accepts a complete brief", () => {
    expect(validateSceneBrief(brief())).toEqual([]);
  });

  it("rejects missing fields, bad mood and a Norm-bearing setting", () => {
    const errors = validateSceneBrief({ ...brief(), subject: "", mood: "cheerful", setting: "Norm stands on the deck" });
    expect(errors).toContain("subject must be a non-empty string");
    expect(errors.some((e) => e.startsWith("mood must be one of"))).toBe(true);
    expect(errors).toContain("setting must describe the scene without Norm (Norm is added second)");
  });

  it("rejects non-objects and bad dates", () => {
    expect(validateSceneBrief(null)).toEqual(["brief must be a JSON object"]);
    expect(validateSceneBrief({ ...brief(), date: "11/29/2026" })).toContain("date must be YYYY-MM-DD");
  });
});

describe("normPlacement", () => {
  it("is required and lands verbatim (minus a leading 'Norm') in the plan", () => {
    const { normPlacement: _omit, ...rest } = brief();
    expect(validateSceneBrief(rest)).toContain("normPlacement must be a non-empty string");
    expect(normalizePlacement("Norm sits on the bow railing of the towed hull.")).toBe("sits on the bow railing of the towed hull");
    expect(planPortrait(brief()).placement).toBe("sits on the bow railing of the towed hull, looking up the towline toward the tug");
  });

  it("marks only deliberate foreground-witness shots", () => {
    expect(SHOT_TYPES.filter((s) => s.foregroundWitness).map((s) => s.id)).toEqual(["from-behind"]);
  });
});

describe("rotation", () => {
  it("is deterministic for a date", () => {
    expect(rotationPicks(planPortrait(brief()))).toEqual(rotationPicks(planPortrait(brief())));
    expect(fnv1a("2026-11-29:shot")).toBe(fnv1a("2026-11-29:shot"));
  });

  it("varies across dates", () => {
    const shots = new Set<string>();
    for (let d = 1; d <= 28; d++) shots.add(planPortrait(brief({ date: `2026-12-${String(d).padStart(2, "0")}` })).shot.id);
    expect(shots.size).toBeGreaterThanOrEqual(4);
  });

  it("never repeats a value used inside the axis window", () => {
    let history: RotationPicks[] = [];
    for (let d = 1; d <= 60; d++) {
      const date = new Date(Date.UTC(2027, 0, d)).toISOString().slice(0, 10);
      const picks = rotationPicks(planPortrait(brief({ date }), history));
      for (const axis of Object.keys(ROTATION_WINDOW) as (keyof typeof ROTATION_WINDOW)[]) {
        const recent = history.slice(-ROTATION_WINDOW[axis]).map((h) => h[axis]);
        expect(recent).not.toContain(picks[axis]);
      }
      history = [...history, picks];
    }
  });

  it("ignores records from the same or later dates", () => {
    const future: RotationPicks[] = [{ date: "2026-11-30", shot: "x", position: "x", role: "x", facing: "x" }];
    expect(rotatePick("shot", SHOT_TYPES, "2026-11-29", future)).toEqual(rotatePick("shot", SHOT_TYPES, "2026-11-29", []));
  });

  it("falls back to the full list when every option is excluded", () => {
    const opts = [{ id: "only", prompt: "only" }];
    const recent: RotationPicks[] = [{ date: "2026-11-28", shot: "only", position: "", role: "", facing: "" }];
    expect(rotatePick("shot", opts, "2026-11-29", recent).id).toBe("only");
  });
});

describe("planPortrait", () => {
  it("picks from the lists and keeps positions off-centre on thirds", () => {
    const plan = planPortrait(brief());
    expect(SHOT_TYPES).toContain(plan.shot);
    expect(NORM_ROLES).toContain(plan.role);
    expect(NORM_FACINGS).toContain(plan.facing);
    for (const p of NORM_POSITIONS) {
      expect(Math.abs(p.x - 0.5) / 0.5).toBeGreaterThanOrEqual(0.33);
    }
  });

  it("matches the expression to the mood and keeps :3 for playful days only", () => {
    for (const mood of MOODS) {
      const plan = planPortrait(brief({ mood }));
      expect(plan.expression).toBe(EXPRESSIONS[mood]);
      expect(plan.expression.includes(":3")).toBe(mood === "playful");
    }
  });

  it("uses the brief's action or the role's default tied to the key object", () => {
    expect(planPortrait(brief({ normAction: "sitting on the bow railing" })).action).toBe("sitting on the bow railing");
    expect(planPortrait(brief()).action).toContain("the towline");
  });
});

// 2026-12-30: "into-the-light" long view, position lower-left-third, placement "sits on the roof ridge of the brick studio house".
// All 4 candidates drew Norm on the distant roof plus a second, larger Norm on an invented foreground roof at the lower-left point.
describe("elevated placements skip the lower thirds points (2026-12-30)", () => {
  it("never pairs a roof/ridge/chimney placement with a lower position", () => {
    const placement = "sits on the roof ridge of the brick studio house, just above the lit window";
    for (let d = 1; d <= 28; d++) {
      const date = `2027-01-${String(d).padStart(2, "0")}`;
      const plan = planPortrait(brief({ date, normPlacement: placement }), [{ date: "2026-12-31", shot: "into-the-light", position: "upper-left-third", role: "witness", facing: "profile" }]);
      expect(plan.position.y).toBeLessThan(2 / 3);
    }
    expect(positionOptionsFor("sits beside the chimney on the slate roof").every((p) => p.y < 2 / 3)).toBe(true);
  });
  it("keeps every position for ground-level placements", () => {
    expect(positionOptionsFor("sits on the bow railing of the tug")).toBe(NORM_POSITIONS);
  });
});
