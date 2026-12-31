# Daily Portrait Runbook

Norm is **in the scene, not on it**. The poem is the subject; Norm is a witness: small, off-center, doing something, never the reference pose, and lit by the scene's light (Russell, 2026-11-30).

## Why this exists

On 2026-11-29 the portrait was `norm.png` pasted front-and-centre at about half the frame: same pose, same :3 face, facing the viewer, flat white, covering the towline. Root cause: the cron sent the single front-facing `avatars/norm.png` to Grok Imagine in edit mode with a prompt that put Norm first ("Cohesively integrate Norm … standing upright … like the reference image") and set no size, position, facing or light rules. An edit-mode model keeps the input's subject and composition, so it repainted the background around an unchanged Norm.

## Command

```bash
bun run content:portrait memory/portrait-brief-YYYY-MM-DD.json --plan-only --pretty   # rotation picks + full prompt, no model calls
bun run content:portrait memory/portrait-brief-YYYY-MM-DD.json --pretty               # dry run: generate + score into .portrait-work/YYYY-MM-DD/
bun run content:portrait memory/portrait-brief-YYYY-MM-DD.json --yes --pretty         # install images/, prompts/, memory/portrait-YYYY-MM-DD.json
```

Options: `--out-dir DIR` (work directory, default `.portrait-work/YYYY-MM-DD/`, git-ignored), `--norm-txt FILE` (default `~/.openclaw/workspace/avatars/norm.txt`). `--yes` refuses to overwrite an existing `images/YYYY-MM-DD-norm.png` (exit 3). Exit 0 whenever a portrait was chosen, including a flagged one; exit 1 when nothing could be generated.

## Flow

1. **Scene first.** The agent writes `memory/portrait-brief-YYYY-MM-DD.json`: `date`, `sentiment`, `subject`, `moment`, `feeling`, `mood` (quiet, wistful, watchful, tender, hopeful, solemn, awed, playful), `setting` (no Norm; the key object plus one or two main elements with kind and condition; no exact counts above two or fine details the image model can't hit), `light`, `focalPoint`, `keyObject`, required `normPlacement` (a verb phrase after "Norm" naming ONE unambiguous visible surface on the key object or the setting's largest element, never one of several similar objects), optional `normAction`. A brief without `normPlacement` is rejected (exit 2, no model calls).
2. **Norm second.** `src/lib/portrait/plan.ts` picks the camera shot, Norm's thirds position, role (witness, helper, passenger, stowaway) and facing (from behind, three-quarter back, profile), deterministically by date (FNV-1a), skipping values used in the last 3/2/2/1 days (read from earlier `memory/portrait-*.json`). The expression comes from the mood; only `playful` allows the :3 smile.
3. **Prompt.** `src/lib/portrait/prompt.ts`: flat 2D style lead → the character sheet labelled "identity only, not pose" → poem, subject, moment, feeling → scene, camera, light, focal point, key object → Norm (canonical `norm.txt` text, role, action, facing, position, expression) → Russell's integration block verbatim → light and style rules.
4. **Generate 2.** `openclaw infer image edit --model xai/grok-imagine-image --file portrait/norm-character-sheet.png --aspect-ratio 1:1 --resolution 1K --count 2`.
5. **Score one at a time, cheapest first** (`src/lib/portrait/score.ts`). Call 1 is the judge (bbox, checks 4–7, style, coherence, depth, leg count) plus the free automatic checks 1–3 and depth proxy. Call 2 (subtraction + detail crop) runs only if the candidate could still publish or be a near miss (`worthSecondCall`). Scoring stops at the first publishable candidate.

   | # | Check | How | Pass |
   |---|-------|-----|------|
   | 1 | Frame share | judge's bounding box area ÷ frame area | 1.5–15% (was 3–15% until 2026-12-07) |
   | 2 | Off-center | \|cx − 0.5\| ÷ 0.5, or distance to nearest thirds point | ≥ 0.33, or ≤ 0.08 from a thirds point |
   | 3 | Not a paste | outline segmentation inside the box, scaled/aligned (and mirrored) against `portrait/norm-reference.png`; mean of silhouette IoU and ink-outline IoU | < 70% |
   | 4 | Facing | vision judge | not looking straight at the camera |
   | 5 | Action | vision judge | any visible engagement: touching, holding, leaning, or looking at, reading or watching something in the scene (2026-12-07) |
   | 6 | Light match | vision judge | the scene's light falls on Norm (tint, shading or rim light); a missing cast shadow alone no longer fails it (2026-12-07) |
   | 7 | Not blocking | vision judge | key object not covered |

   Subtraction test: Norm's box is erased (border-blend fill) and the judge sees both images: (a) the scene alone still carries the poem, (b) the picture loses something without Norm. The same call also carries a zoomed detail crop of Norm (bbox widened, upscaled to 512) and re-checks his anatomy at that size — a clearly detached orb must fail in BOTH the full frame and the crop. Since 2026-12-07 the detail cast shadow no longer fails check 6.
   Extra gates from DESIGN.md: the whole image is flat 2D (not photoreal or 3D) and there is exactly one Norm.
   **Coherence gate (hard gate):** the judge answers `on_planned_object`, `scene_matches_brief` (the key object and one or two main elements present in kind and condition; minor props and exact counts are ignored since 2026-12-05) and `anatomy_intact` (one antenna, orb attached at its tip, body whole, legs: `leg_count` > 2 fails it only when the detail view agrees (`detail_leg_count` > 2) or the detail view was not run — one view counting 3 was usually a resting arm or the design's back bump, 2026-12-05/07) against the brief; all three must be true. A 7/7 image of the wrong scene is still wrong.
   **Depth gate (hard gate):** the judge must say Norm is not the nearest object to the camera, and the automatic proxy must hold (Norm's bbox bottom edge above the frame's bottom 12%). The `from-behind` over-the-shoulder witness shot is exempt.
   Check 6 passes when the judge's `light_match` is true (2026-12-07: the extra cast-shadow requirement was dropped).
   **Publish bar:** ≥ 6 of 7 checks + both subtraction parts + all gates.

   Check 3 uses the outline as well as the silhouette because a round body's silhouette matches norm.png from almost any angle (a back view scored ~0.75–0.80 on silhouette alone); the outline (eyes, mouth, arm creases) separates a copy (11/29: 0.84) from a new pose (~0.42–0.50). If no crisp reference-style outline can be segmented, the figure is not a paste of norm.png and check 3 passes.
6. **Keep the best.** Ranked by publishable, coherence gate, depth gate, checks passed, subtraction parts, style/single-Norm gates, frame share closest to 6.5%, lowest paste overlap — so a coherent 6/7 beats an incoherent 7/7. **Near miss (widened 2026-12-07):** if nothing publishes but the best candidate has **no hard issue** and **at most 3 minor issues**, it is accepted without another round and recorded as `status: "passed"`, `nearMiss: true` (`flagReason: near miss accepted: …`). Hard issues: Norm missing, Norm over 15%, centred, a paste of the reference pose, facing the camera, covering the key object, photoreal/3D style, more than one Norm, depth (Norm nearest the camera), or the subtraction test saying both that the scene without Norm loses the poem and that Norm adds nothing. Minor issues: Norm under 1.5%, action, light match, scene detail, placement, anatomy, "Norm adds nothing", and "scene alone loses the poem" when Norm adds something (a poem about the stranger reading needs Norm; 2026-12-07 dry run). A skipped subtraction call is not counted. Replay of 2026-11-29 → 12-06: 5 of 8 days would have been accepted after round 1; 11-29, 12-05 (depth) and 12-06 round 1 (centred / photoreal style) stay rejected. Otherwise regenerate 2 more with feedback naming the failed checks and quoting the judge's coherence notes, up to 2 rounds / 4 images. If still nothing passes, the best candidate is installed and the record is flagged (`status: "flagged"`, `flagReason`), so the daily entry never fails because of the critic.

The vision judge is the `agents.defaults.imageModel` chain: `google/gemini-helium` (since 2026-12-31; previously `google/gemini-4-hydrogen`), falling back to `google/gemini-3.1-pro-preview`, thinking high, via `openclaw infer model run --gateway`. No xAI in the judge chain.

## Cost per day

Since 2026-12-05 (caps in `DEFAULT_BUDGET`): at most 2 image calls (4 images) and 8 vision calls per run. Typical: 1 image call (2 images) + 2–4 vision calls (call 2 is skipped for hopeless candidates; scoring stops at the first pass or near miss). Before (2026-11-30 → 12-04) every run used 3 image calls (8 images) + 16 vision calls, because `scene_matches_brief` judged exact counts and fine details and never passed. Estimates, not invoices: Grok Imagine ≈ $0.02/image + $0.002/input image at xAI list price; a judge call with `--thinking high` ≈ $0.01–0.02. Each record's `calls.reportedCostUsd` now sums the cost the OpenClaw CLI reports per call (0 when a provider reports none). Wall time ≈ 1 minute for one round. No regeneration round starts after 5 minutes (`maxWallMs`), generation calls time out at 240 s and judge calls at 90 s per model, well under OpenClaw's 15-minute quiet-tool watchdog.

## Outputs

- `images/YYYY-MM-DD-norm.png` — the chosen candidate, re-encoded as PNG.
- `prompts/YYYY-MM-DD-prompt.txt` — the exact prompt of the chosen candidate's round.
- `memory/portrait-YYYY-MM-DD.json` — record `version: 3`: plan and rotation picks (including `placement` and `foregroundWitness`), budget, call counts (`visionCallsSkipped`, `reportedCostUsd`), `nearMiss`, `stopReason`, leg counts, every candidate's checks, metrics, judge notes, coherence/depth gate verdicts, and the chosen one.
- `.portrait-work/YYYY-MM-DD/` (ignored) — all candidates, erased copies, per-round prompts, `record.json`, `best.png`.

## Assets

- `portrait/norm-character-sheet.png` — Norm from the front, three-quarter, side, back, above and tiny in the distance; identity only, not pose. Round-2 sheet composited 2026-11-30 from per-view `xai/grok-imagine-image` generations from `avatars/norm.png` (backgrounds normalized to white, ink re-weighted to pure black at canonical weight). Scored under the strict sheet judge prompt: 7/10 by `google/gemini-4-hydrogen`, 6/10 by `google/gemini-3.1-pro-preview`, `top_down_correct: true` from both (top of the head, antenna, no face — the round-1 sheet's top-down view showed the face on the underside). Known minor drift: the three-quarter view's far foot can read as a third bump; cooler grey shading in the side, back and top views. Regenerate only with Russell's OK.
- `portrait/norm-reference.png` — a copy of `~/.openclaw/workspace/avatars/norm.png`, used only by check 3.
- `portrait/fixtures/2026-11-29-redo-v1.png` — the round-1 dry-run redo of the 11/29 poem, used by the regression tests. It passes checks 1–3 but fails the round-2 coherence and depth gates (Norm on an unplanned third boat, nearest to the camera, orb detached at full-frame size) — the live regression test (`PORTRAIT_LIVE_JUDGE=1`) asserts the real judge fails it.
- `portrait/fixtures/2026-11-29-brief.json` — the 11/29 brief with `normPlacement`, used for smoke dry runs.

**Landmine:** the OpenClaw CLI prints nothing when `VITEST*` or `NODE_ENV=test` is in its environment. The pipeline strips those variables before spawning it (`childEnv()` in `src/lib/portrait/openclaw.ts`); if you call the CLI from a test shell and get empty output, that is why.

## Tests

`bun run check` covers planning and rotation, the scoring math on synthetic masks, the publish bar, regeneration feedback, the pipeline end to end with mocked models (`src/lib/portrait/pipeline.test.ts`), and the regression that the published 11/29 portrait fails checks 1–3 with the real scorer while the redo passes (`src/lib/portrait/regression.test.ts`).
