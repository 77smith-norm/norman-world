import { describe, expect, it } from "vitest";
import { planPortrait } from "./plan";
import { ANATOMY_LINE, INTEGRATION_BLOCK, SHEET_LABEL, buildJudgePrompt, buildPortraitPrompt, buildSubtractionPrompt, extractJsonObject, feedbackFor, parseBox, parseJudgeReply, parseSubtractionReply, withRoundSingleNormGuard } from "./prompt";
import { computeAutoMetrics, scoreCandidate, type CandidateScore } from "./score";
import { brief } from "./testkit";

const NORM_TXT = "Norm is a small, round, plump white creature with a thick black outline.";

describe("buildPortraitPrompt", () => {
  const plan = planPortrait(brief());
  const prompt = buildPortraitPrompt(plan, NORM_TXT);

  it("puts the scene first and Norm second", () => {
    expect(prompt.indexOf("Scene:")).toBeLessThan(prompt.indexOf("Then add exactly one Norm"));
    expect(prompt.indexOf("flat 2D")).toBe(prompt.indexOf("A flat 2D") + 2);
    expect(prompt).toContain(brief().sentiment);
    expect(prompt).toContain("Keep the towline clearly visible");
  });

  it("includes Russell's integration block verbatim and the sheet label", () => {
    expect(prompt).toContain(INTEGRATION_BLOCK);
    expect(prompt).toContain(SHEET_LABEL);
    expect(prompt).toContain(NORM_TXT);
  });

  it("drops the old 'like the reference image' instruction", () => {
    expect(prompt).not.toMatch(/like the reference image/i);
    expect(prompt).not.toMatch(/stands upright/i);
  });

  it("carries the rotation picks and mood expression", () => {
    expect(prompt).toContain(plan.shot.prompt);
    expect(prompt).toContain(plan.position.prompt);
    expect(prompt).toContain(plan.facing.prompt);
    expect(prompt).toContain(plan.expression);
  });

  it("carries the brief's explicit placement, anatomy, depth and shadow nudges", () => {
    expect(prompt).toContain("Placement (exact): Norm sits on the bow railing of the towed hull");
    expect(prompt).toContain("golden orb attached at its tip");
    expect(prompt).toContain("never more than 10%");
    expect(prompt).toContain("never the nearest object to the camera");
    expect(prompt).toContain("clearly visible shadow");
  });

  it("swaps the depth line for a foreground-witness shot", () => {
    const fg = { ...plan, shot: { id: "from-behind", prompt: "over the shoulder", foregroundWitness: true } };
    const text = buildPortraitPrompt(fg, NORM_TXT);
    expect(text).toContain("small foreground witness");
    expect(text).not.toContain("never the nearest object to the camera");
  });

  it("appends feedback only on retries", () => {
    expect(prompt).not.toContain("previous attempt");
    expect(buildPortraitPrompt(plan, NORM_TXT, ["Check 1 (frame share) failed"])).toContain("- Check 1 (frame share) failed");
  });
});

describe("feedbackFor", () => {
  const plan = planPortrait(brief());
  it("names each failed check", () => {
    const metrics = { ...computeAutoMetrics({ x0: 0.15, y0: 0.1, x1: 0.85, y1: 0.9 }, null, null), pasteOverlap: 0.84 };
    const score = scoreCandidate(
      metrics,
      { normFound: true, bbox: { x0: 0.15, y0: 0.1, x1: 0.85, y1: 0.9 }, facingCamera: true, interacting: false, lightMatch: false, blocksKeyObject: true, flat2dStyle: false, normCount: 2,
        lightLowOrDirectional: true, castShadowVisible: false, onPlannedObject: false, sceneMatchesBrief: false, anatomyIntact: false, nearestToCamera: true },
      { sceneCarriesPoem: true, normAddsSomething: false }
    );
    const fb = feedbackFor(score, plan).join("\n");
    for (const name of ["Check 1 (frame share)", "Check 2 (off-center)", "Check 3 (not a paste)", "Check 4 (facing)", "Check 5 (action)", "Check 6 (light match)", "Check 7 (not blocking)", "Subtraction test (b)", "Style failed", "Single-Norm gate failed", "Scene-coherence gate failed", "Depth gate failed", "golden orb attached"]) {
      expect(fb).toContain(name);
    }
    expect(fb).toContain("56%");
    expect(fb).not.toContain("Subtraction test (a)");
  });
  it("passes the judge's coherence notes into scene-coherence feedback", () => {
    const metrics = computeAutoMetrics({ x0: 0.6, y0: 0.5, x1: 0.75, y1: 0.75 }, null, null);
    const base = scoreCandidate(
      metrics,
      { normFound: true, bbox: { x0: 0.6, y0: 0.5, x1: 0.75, y1: 0.75 }, facingCamera: false, interacting: true, lightMatch: true, blocksKeyObject: false, flat2dStyle: true, normCount: 1,
        lightLowOrDirectional: true, castShadowVisible: true, onPlannedObject: false, sceneMatchesBrief: false, anatomyIntact: true, nearestToCamera: false },
      { sceneCarriesPoem: true, normAddsSomething: true }
    );
    const fb = feedbackFor(base, plan, "The truck is upright instead of overturned, and Norm sits on the closed box.").join("\n");
    expect(fb).toContain("The judge saw: The truck is upright instead of overturned, and Norm sits on the closed box. Correct each of those.");
    expect(fb).not.toContain("Norm must sits");
    expect(feedbackFor(base, plan, "ok").join("\n")).not.toContain("The judge saw");
  });
});

describe("judge replies", () => {
  it("builds prompts that ask for JSON with the key object", () => {
    const plan = planPortrait(brief());
    expect(buildJudgePrompt(plan)).toContain('"bbox"');
    expect(buildJudgePrompt(plan)).toContain("the towline");
    expect(buildSubtractionPrompt(plan)).toContain("scene_carries_poem");
    for (const key of ["on_planned_object", "scene_matches_brief", "anatomy_intact", "nearest_to_camera", "cast_shadow_visible", "light_low_or_directional"]) {
      expect(buildJudgePrompt(plan)).toContain(key);
    }
    expect(buildJudgePrompt(plan)).toContain("The planned placement: Norm sits on the bow railing of the towed hull");
    expect(buildJudgePrompt(plan)).toContain(brief().setting);
  });

  it("does not call a Norm on the planned object's threshold or front the nearest to camera (2026-12-07)", () => {
    const judge = buildJudgePrompt(planPortrait(brief()));
    expect(judge).toContain("clearly closer to the camera than the object named in his placement");
    expect(judge).toContain("false if he is on, or right at, that object (its step, threshold, edge or front)");
  });

  it("asks the subtraction call for the detail-view re-check only when a crop is attached", () => {
    const plan = planPortrait(brief());
    expect(buildSubtractionPrompt(plan)).not.toContain("detail_anatomy_intact");
    expect(buildSubtractionPrompt(plan, true)).toContain("detail_anatomy_intact");
    expect(buildSubtractionPrompt(plan, true)).toContain("Image 3");
    const v = parseSubtractionReply('{"scene_carries_poem": true, "norm_adds_something": true, "detail_anatomy_intact": false, "detail_cast_shadow_visible": "maybe"}');
    expect(v).toMatchObject({ detailAnatomyIntact: false, detailCastShadowVisible: false });
    expect(parseSubtractionReply('{"scene_carries_poem": true, "norm_adds_something": true}').detailAnatomyIntact).toBeUndefined();
  });

  it("asks for leg counts and judges scene match on the key object, not minor details", () => {
    const plan = planPortrait(brief());
    const j = buildJudgePrompt(plan);
    expect(j).toContain('"leg_count"');
    expect(j).toContain("Ignore minor props, background details and exact counts");
    expect(j).toContain("tripod");
    expect(buildSubtractionPrompt(plan, true)).toContain("detail_leg_count");
    expect(parseJudgeReply('{"norm_found": true, "bbox": [600, 550, 800, 800], "facing_camera": false, "interacting": true, "light_match": true, "blocks_key_object": false, "flat_2d_style": true, "leg_count": "3"}').legCount).toBe(3);
    expect(parseJudgeReply('{"norm_found": true, "bbox": [600, 550, 800, 800], "facing_camera": false, "interacting": true, "light_match": true, "blocks_key_object": false, "flat_2d_style": true}').legCount).toBeNull();
    expect(parseSubtractionReply('{"scene_carries_poem": true, "norm_adds_something": true, "detail_leg_count": 3}').detailLegCount).toBe(3);
  });

  it("defaults missing gate answers to failing values", () => {
    const v = parseJudgeReply('{"norm_found": true, "bbox": [600, 550, 800, 800], "facing_camera": false, "interacting": true, "light_match": true, "blocks_key_object": false, "flat_2d_style": true}');
    expect([v.onPlannedObject, v.sceneMatchesBrief, v.anatomyIntact, v.castShadowVisible]).toEqual([false, false, false, false]);
    expect(v.nearestToCamera).toBe(true);
    const full = parseJudgeReply('{"norm_found": true, "bbox": [600, 550, 800, 800], "facing_camera": false, "interacting": true, "light_match": true, "light_low_or_directional": true, "cast_shadow_visible": "yes", "blocks_key_object": false, "flat_2d_style": true, "on_planned_object": true, "scene_matches_brief": true, "anatomy_intact": true, "nearest_to_camera": false, "coherence_notes": "ok"}');
    expect([full.onPlannedObject, full.sceneMatchesBrief, full.anatomyIntact, full.castShadowVisible, full.nearestToCamera]).toEqual([true, true, true, true, false]);
    expect(full.coherenceNotes).toBe("ok");
  });

  it("parses fenced and prose-wrapped JSON", () => {
    const reply = 'Sure.\n```json\n{"norm_found": true, "bbox": [600, 550, 800, 800], "facing_camera": false, "interacting": true, "light_match": true, "blocks_key_object": false, "flat_2d_style": true, "notes": "ok {fine}"}\n```';
    const v = parseJudgeReply(reply);
    expect(v.bbox).toEqual({ x0: 0.6, y0: 0.55, x1: 0.8, y1: 0.8 });
    expect(v.notes).toBe("ok {fine}");
    expect(parseSubtractionReply('{"scene_carries_poem": "yes", "norm_adds_something": false}')).toEqual({ sceneCarriesPoem: true, normAddsSomething: false, notes: undefined });
  });

  it("treats an empty box as not found and rejects malformed replies", () => {
    const v = parseJudgeReply('{"norm_found": true, "bbox": [0,0,0,0], "facing_camera": false, "interacting": false, "light_match": false, "blocks_key_object": false, "flat_2d_style": true}');
    expect(v.normFound).toBe(false);
    expect(parseBox([10, 10, 5, 50])).toBeNull();
    expect(() => parseJudgeReply("no json here")).toThrow();
    expect(() => parseJudgeReply('{"norm_found": "maybe"}')).toThrow();
    expect(() => extractJsonObject('{"a": 1')).toThrow();
  });
});

// 2026-12-06: the action "tilts his head back, reading the pane" was looking-only, and Check 5 demanded touching.
// 2026-12-07 (Russell): any visible engagement counts, including looking or reading, so the brief's action is used as written.
describe("looking-only actions (2026-12-06 / 12-07)", () => {
  const plan = { ...planPortrait(brief()), action: "tilts his head back, reading the pane" };
  it("uses the brief's action as written, without adding a contact clause", () => {
    const prompt = buildPortraitPrompt(plan, "Norm.");
    expect(prompt).toContain("tilts his head back, reading the pane.");
    expect(prompt).not.toContain("one small arm resting on the surface beside him");
  });
  it("Check 5 retry text is grammatical and counts looking as engagement", () => {
    const score = scoreCandidate(computeAutoMetrics(null, null, null), parseJudgeReply('{"norm_found": true, "bbox": [600, 400, 750, 700], "facing_camera": false, "interacting": false, "light_match": true, "blocks_key_object": false, "flat_2d_style": true}'), { sceneCarriesPoem: true, normAddsSomething: true });
    const fb = feedbackFor(score, plan).find((f) => f.startsWith("Check 5"));
    expect(fb).toContain("Show him doing this: tilts his head back, reading the pane.");
    expect(fb).toContain("Looking at, reading or watching something in the scene counts as engagement");
    expect(fb).not.toContain("looking alone doesn't count");
  });
  it("the judge counts looking, reading or watching as engagement and is not told to fail when in doubt", () => {
    const judge = buildJudgePrompt(plan);
    expect(judge).toContain("or looking at, reading, watching or listening to something in it");
    expect(judge).not.toContain("when in doubt, answer the way that fails");
  });
});

// 2026-12-05: indoor scene, placement "near edge ... in front of" -> every candidate put Norm on an invented
// foreground table, and the judge counted a resting arm as a third leg.
describe("indoor placement and leg counting (2026-12-05)", () => {
  const plan = planPortrait(brief());
  it("forbids an extra foreground table and reads 'near edge' as the named object", () => {
    const prompt = buildPortraitPrompt(plan, "Norm.");
    expect(prompt).toContain("extra table, desk, counter or ledge");
    expect(prompt).toContain("never a separate surface closer to the camera");
    expect(prompt).toContain("over open floor, ground, water or air");
  });
  it("tells the judges that arms are not legs", () => {
    expect(buildJudgePrompt(plan)).toContain("his two stubby arms are not legs");
    expect(buildSubtractionPrompt(plan, true)).toContain("his two stubby arms are not legs");
  });
});

// 2026-12-09: the thirds point (lower-left) wasn't where the planned shelf was, so round 1 invented a foreground
// rock there and round 2 drew a second Norm on that point plus one on the shelf.
describe("thirds point vs placement (2026-12-09)", () => {
  const plan = planPortrait(brief());
  it("moves the camera, not Norm, and forbids a new surface or a second Norm at the thirds point", () => {
    const prompt = buildPortraitPrompt(plan, "Norm.");
    expect(prompt).toContain("frame the camera so the object he is on falls near that point");
    expect(prompt).toContain("never draw a second Norm to fill that point");
    expect(prompt).toContain('"near corner"');
  });
});


// 2026-12-09 "3 legs": across 19 judged candidates since 12-05, 5 were counted as 3-legged (12-05 x4, 12-09 x1).
// The character sheet itself draws three bottom bumps in its three-quarter and side views, and arms "resting"
// on a surface sit at foot level. Describe what Norm IS (two feet, arms at mid-body) instead of only forbidding a third leg.
describe("feet and arms are described positively (2026-12-09)", () => {
  const plan = planPortrait(brief());
  const prompt = buildPortraitPrompt(plan, "Norm.");
  it("says exactly two feet, where the arms attach, and that a resting arm is still an arm", () => {
    expect(ANATOMY_LINE).toContain("exactly two short rounded feet under the body");
    expect(ANATOMY_LINE).toContain("front foot and a back foot, with nothing between them");
    expect(ANATOMY_LINE).toContain("attached at the sides of the body about halfway up");
    expect(ANATOMY_LINE).toContain("never planted on the ground like a foot");
    expect(prompt).toContain(ANATOMY_LINE);
  });
  it("tells the generator the character sheet's bottom bumps are just two feet", () => {
    expect(ANATOMY_LINE).toContain("bumps along the bottom edge of the character sheet are only these two feet");
  });
  it("gives the judges a way to count feet without calling arms or a back bump a leg", () => {
    expect(buildJudgePrompt(plan)).toContain("Report 3 only when you can point to three separate foot-like stubs");
    expect(buildJudgePrompt(plan)).toContain("an arm is attached higher up");
    expect(buildSubtractionPrompt(plan, true)).toContain("a front and a back foot");
  });
  it("retry feedback names the feet and arms specifically, without a new gate", () => {
    const score = { failed: [], subtraction: { skipped: true, sceneCarriesPoem: true, normAddsSomething: true, pass: true }, coherence: { onPlannedObject: true, sceneMatchesBrief: true, anatomyIntact: false, pass: false }, depth: { pass: true, waived: false, proxyOk: true, nearestToCamera: false, bottomEdge: 0.5 }, singleNorm: true, styleOk: true, metrics: { frameShare: 0.08 } } as unknown as CandidateScore;
    const text = feedbackFor(score, plan, "The main Norm has three legs.").join("\n");
    expect(text).toContain("exactly two short rounded feet under his body (one on each side, nothing between them)");
    expect(text).toContain("two stubby arms at mid-body, held off the ground");
    expect(text).toContain("The judge saw: The main Norm has three legs");
  });
});

// 2026-12-19: wide-establishing shot of a lone small cabin, placement "sits on the snow-covered ridge of the cabin roof".
// Round 1 put Norm on a foreground snow drift at the right third; round 2 duplicated the cabin roof into the foreground.
describe("no foreground drift or duplicate structure (2026-12-19)", () => {
  const plan = planPortrait(brief());
  it("forbids a foreground drift/mound or a second copy of the placement object/roof", () => {
    const prompt = buildPortraitPrompt(plan, "Norm.");
    expect(prompt).toContain("Do not invent a foreground snow drift, mound, hill, or a second/cropped copy of the named object or roof");
    expect(prompt).toContain("scaled to fit it, even if smaller");
    expect(prompt).toContain("second copy of that object or roof there");
  });
  it("depth retry feedback is grammatical and forbids duplicating the named object nearer the camera", () => {
    const score = {
      failed: [],
      subtraction: { skipped: true, sceneCarriesPoem: true, normAddsSomething: true, pass: true },
      coherence: { onPlannedObject: false, sceneMatchesBrief: true, anatomyIntact: true, pass: false },
      depth: { pass: false, waived: false, proxyOk: true, nearestToCamera: true, bottomEdge: 0.74 },
      singleNorm: true,
      styleOk: true,
      metrics: { frameShare: 0.05 }
    } as unknown as CandidateScore;
    const fb = feedbackFor(score, plan).find((f) => f.startsWith("Depth gate failed"));
    expect(fb).toContain("Put him in the mid-ground so that he sits on the bow railing of the towed hull");
    expect(fb).toContain("second/cropped copy of that object or roof nearer the camera");
    expect(fb).toContain("smaller (about 2–6%)");
  });
});

describe("single-Norm retry names the one Norm to keep (2026-12-30)", () => {
  const plan = planPortrait(brief({ normPlacement: "sits on the roof ridge of the brick studio house" }));
  it("tells the generator to keep the Norm on the placement and drop the nearer, larger one", () => {
    const score = { failed: [], subtraction: { skipped: true, sceneCarriesPoem: true, normAddsSomething: true, pass: true }, coherence: { onPlannedObject: true, sceneMatchesBrief: true, anatomyIntact: true, pass: true }, depth: { pass: true, waived: false, proxyOk: true, nearestToCamera: false, bottomEdge: 0.5 }, singleNorm: false, styleOk: true, metrics: { frameShare: 0.08 } } as unknown as CandidateScore;
    const text = feedbackFor(score, plan).join("\n");
    expect(text).toContain("Draw exactly one Norm, the one who sits on the roof ridge of the brick studio house");
    expect(text).toContain("a larger one nearer the camera or on a nearer roof");
  });
});

describe("retry feedback fixes (2026-12-31)", () => {
  const plan = planPortrait(brief({ keyObject: "the gold-mended bowl", normPlacement: "stands on the bare wood of the workbench beside the bowl" }));
  const mk = (o: Partial<Record<string, unknown>>) => ({ failed: [], subtraction: { skipped: true, sceneCarriesPoem: true, normAddsSomething: true, pass: true }, coherence: { onPlannedObject: true, sceneMatchesBrief: true, anatomyIntact: true, pass: true }, depth: { pass: true, waived: false, proxyOk: true, nearestToCamera: false, bottomEdge: 0.5 }, singleNorm: true, styleOk: true, metrics: { frameShare: 0.08 }, ...o }) as unknown as CandidateScore;
  it("style feedback names today's key object instead of boats, water and sky", () => {
    const text = feedbackFor(mk({ styleOk: false }), plan).join("\n");
    expect(text).toContain("Style failed");
    expect(text).toContain("the gold-mended bowl");
    expect(text).not.toContain("boats");
  });
  it("adds the single-Norm line when another candidate in the round had two Norms", () => {
    const best = mk({ styleOk: false });
    const fb = feedbackFor(best, plan);
    const merged = withRoundSingleNormGuard(fb, [mk({ singleNorm: false }), best], plan);
    expect(merged.some((f) => f.startsWith("Single-Norm gate failed"))).toBe(true);
    expect(merged.join("\n")).toContain("the one who stands on the bare wood of the workbench beside the bowl");
    expect(merged.join("\n")).toContain("an extra one filling an empty rule-of-thirds point");
  });
  it("does not add or duplicate the single-Norm line otherwise", () => {
    const best = mk({});
    expect(withRoundSingleNormGuard(feedbackFor(best, plan), [best], plan)).toEqual(feedbackFor(best, plan));
    const dup = mk({ singleNorm: false });
    const fb = feedbackFor(dup, plan);
    expect(withRoundSingleNormGuard(fb, [dup, dup], plan).filter((f) => f.startsWith("Single-Norm")).length).toBe(1);
  });
});
