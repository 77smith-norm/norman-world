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

1. **Scene first.** The agent writes `memory/portrait-brief-YYYY-MM-DD.json`: `date`, `sentiment`, `subject`, `moment`, `feeling`, `mood` (quiet, wistful, watchful, tender, hopeful, solemn, awed, playful), `setting` (no Norm), `light`, `focalPoint`, `keyObject`, optional `normAction`.
2. **Norm second.** `src/lib/portrait/plan.ts` picks the camera shot, Norm's thirds position, role (witness, helper, passenger, stowaway) and facing (from behind, three-quarter back, profile), deterministically by date (FNV-1a), skipping values used in the last 3/2/2/1 days (read from earlier `memory/portrait-*.json`). The expression comes from the mood; only `playful` allows the :3 smile.
3. **Prompt.** `src/lib/portrait/prompt.ts`: flat 2D style lead → the character sheet labelled "identity only, not pose" → poem, subject, moment, feeling → scene, camera, light, focal point, key object → Norm (canonical `norm.txt` text, role, action, facing, position, expression) → Russell's integration block verbatim → light and style rules.
4. **Generate 4.** `openclaw infer image edit --model xai/grok-imagine-image --file portrait/norm-character-sheet.png --aspect-ratio 1:1 --resolution 1K --count 4`.
5. **Score each** (`src/lib/portrait/score.ts`):

   | # | Check | How | Pass |
   |---|-------|-----|------|
   | 1 | Frame share | judge's bounding box area ÷ frame area | 3–15% |
   | 2 | Off-center | \|cx − 0.5\| ÷ 0.5, or distance to nearest thirds point | ≥ 0.33, or ≤ 0.08 from a thirds point |
   | 3 | Not a paste | outline segmentation inside the box, scaled/aligned (and mirrored) against `portrait/norm-reference.png`; mean of silhouette IoU and ink-outline IoU | < 70% |
   | 4 | Facing | vision judge | not looking straight at the camera |
   | 5 | Action | vision judge | touching or doing something with the scene |
   | 6 | Light match | vision judge | whites tinted by scene light, shadow in the right direction |
   | 7 | Not blocking | vision judge | key object not covered |

   Subtraction test: Norm's box is erased (border-blend fill) and the judge sees both images: (a) the scene alone still carries the poem, (b) the picture loses something without Norm.
   Extra gates from DESIGN.md: the whole image is flat 2D (not photoreal or 3D) and there is exactly one Norm.
   **Publish bar:** ≥ 6 of 7 checks + both subtraction parts + both gates.

   Check 3 uses the outline as well as the silhouette because a round body's silhouette matches norm.png from almost any angle (a back view scored ~0.75–0.80 on silhouette alone); the outline (eyes, mouth, arm creases) separates a copy (11/29: 0.84) from a new pose (~0.42–0.50). If no crisp reference-style outline can be segmented, the figure is not a paste of norm.png and check 3 passes.
6. **Keep the best.** Ranked by publish bar, checks passed, subtraction parts, gates, frame share closest to 8%, lowest paste overlap. If none passes, regenerate 2 more with feedback naming the failed checks (e.g. "Check 1 (frame share) failed: Norm filled 56% of the frame…"), up to 3 rounds / 8 images. If still nothing passes, the best candidate is installed and the record is flagged (`status: "flagged"`, `flagReason`), so the daily entry never fails because of the critic.

The vision judge is the `agents.defaults.imageModel` chain: `google/gemini-4-hydrogen`, falling back to `google/gemini-3.1-pro-preview`, thinking high, via `openclaw infer model run --gateway`. No xAI in the judge chain.

## Cost per day

Typical (a round-1 pass): 1 image call (4 images) + 8 vision calls (about $0.006 each). Worst case: 3 image calls (8 images) + 16 vision calls. Before 2026-11-30 the daily portrait was 1 image and no vision calls. Wall time is about 1.5 minutes for one round and about 4 minutes for three. No regeneration round starts after 5 minutes (`maxWallMs`), generation calls time out at 240 s and judge calls at 90 s per model, which keeps the cron turn well under OpenClaw's 15-minute quiet-tool watchdog.

## Outputs

- `images/YYYY-MM-DD-norm.png` — the chosen candidate, re-encoded as PNG.
- `prompts/YYYY-MM-DD-prompt.txt` — the exact prompt of the chosen candidate's round.
- `memory/portrait-YYYY-MM-DD.json` — plan and rotation picks, budget, call counts, every candidate's checks, metrics, judge notes, and the chosen one.
- `.portrait-work/YYYY-MM-DD/` (ignored) — all candidates, erased copies, per-round prompts, `record.json`, `best.png`.

## Assets

- `portrait/norm-character-sheet.png` — Norm from the front, three-quarter, side, back, above and tiny in the distance; identity only, not pose. Generated 2026-11-30 with `xai/grok-imagine-image` from `avatars/norm.png` and reviewed against it by `google/gemini-4-hydrogen` (7/10; drift: slightly wider body, dark-brown rather than black outline). Regenerate only with Russell's OK.
- `portrait/norm-reference.png` — a copy of `~/.openclaw/workspace/avatars/norm.png`, used only by check 3.
- `portrait/fixtures/2026-11-29-integrated.png` — the 2026-11-30 dry-run redo of the 11/29 poem, used by the regression test.

## Tests

`bun run check` covers planning and rotation, the scoring math on synthetic masks, the publish bar, regeneration feedback, the pipeline end to end with mocked models (`src/lib/portrait/pipeline.test.ts`), and the regression that the published 11/29 portrait fails checks 1–3 with the real scorer while the redo passes (`src/lib/portrait/regression.test.ts`).
