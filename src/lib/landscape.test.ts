import { describe, expect, it } from "vitest";
import { buildLandscapePrompt, landscapeProblems, parseLandscapeBrief, parseLandscapeVerdict } from "./landscape";

const brief = JSON.stringify({ month: "2026-10", theme: "small kept things", scene: "an orchard at dusk", norm: "far up the track, seen from behind" });

describe("landscape brief and prompt", () => {
  it("builds a Where's Waldo prompt from the brief", () => {
    const prompt = buildLandscapePrompt(parseLandscapeBrief(brief, "2026-10"));
    expect(prompt).toContain("an orchard at dusk");
    expect(prompt).toContain("Where's Waldo");
    expect(prompt).toContain("never in the center");
    expect(prompt).toContain("Do not include any text");
  });

  it("rejects a brief for another month or with missing fields", () => {
    expect(() => parseLandscapeBrief(brief, "2026-11")).toThrow();
    expect(() => parseLandscapeBrief(JSON.stringify({ theme: "x", scene: "y" }), "2026-10")).toThrow(/norm/);
  });
});

describe("landscape verdict", () => {
  const good = { normFound: true, normCount: 1, normWidthPercent: 2, normCenterX: 0.7, normCenterY: 0.6, inForeground: false, facingViewer: false, hasText: false, painterly: 8, mood: "calm" };

  it("accepts a small, off-center Norm", () => {
    expect(landscapeProblems(parseLandscapeVerdict("ok " + JSON.stringify(good)))).toEqual([]);
  });

  it("flags a big, centered or missing Norm and text", () => {
    expect(landscapeProblems({ ...good, normWidthPercent: 20 })).toEqual(["Norm too large (20% of width)"]);
    expect(landscapeProblems({ ...good, normCenterX: 0.5, normCenterY: 0.5 })).toEqual(["Norm is centered"]);
    expect(landscapeProblems({ ...good, normFound: false, normCount: 0 })).toContain("Norm not found");
    expect(landscapeProblems({ ...good, hasText: true })).toEqual(["text in image"]);
  });
});
