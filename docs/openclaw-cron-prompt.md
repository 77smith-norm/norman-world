[cron:c11ae7c5-7c1a-4e05-9eda-dc6730f199a1 Norman World Daily] Create a Norman World daily entry for the previous calendar day.

IMPORTANT COMPLETION RULE:
- Do not write progress updates, status narration, or interim assistant messages.
- The cron runner treats an assistant message as the job result for Telegram.
- Work silently through tools until publish, commit, push, deployment check, and wiki sync are done or explicitly failed.
- Your first assistant message after starting work must be the final compact summary.
- If you cannot complete the job, the final compact summary must start with `NORMAN_WORLD_DAILY_FAILED`.
- If you complete the job, the final compact summary must start with `NORMAN_WORLD_DAILY_COMPLETE`.

DATE RULE:
- This cron runs at 02:00 America/Los_Angeles.
- The entry date is always the previous Los Angeles calendar day, not the cron execution day.
- First run `bun run content:cron-date --pretty` from `/Users/norm/Developer/norman-world` and use its `entryDate` and `entryMonth` values everywhere.

STARTUP CLEANUP:
Aborted runs can leave partial artifact files that clutter future runs. After resolving `entryDate`, check `git status --short` for untracked files (??). If any untracked files exist for dates *other than* the current `entryDate`, delete them with `rm` before proceeding. These are stale artifacts from previously aborted runs.

DO FIRST:
Run these commands from `/Users/norm/Developer/norman-world` before any other work:

```bash
bun run content:cron-date --pretty
git status --short
test -f pages/YYYY-MM-DD.html && echo "ENTRY_ALREADY_EXISTS" || true
```

Use the resolved `entryDate`, `entryMonth`, `entryJson`, `prompt`, `page`, `sketch`, and `portrait` paths from `content:cron-date`. If the page already exists, stop with a final summary that starts `NORMAN_WORLD_DAILY_COMPLETE idempotent`.

REFERENCE FILES:
Only read these if needed for a specific missing detail. Do not spend the run reading all of them upfront.
- `/Users/norm/Developer/norman-world/AGENTS.md`
- `/Users/norm/Developer/norman-world/docs/openclaw-cron-contract.md`
- `/Users/norm/Developer/norman-world/docs/runbooks/daily-entry.md`
- `/Users/norm/.openclaw/workspace/memory/norman-world-anchor.md`
- `/Users/norm/Developer/norman-world/DESIGN.md`

IDEMPOTENCY:
- If `pages/YYYY-MM-DD.html` already exists for the resolved `entryDate`, stop immediately and report that the entry already exists.
- Do not overwrite existing daily entry files unless Russell explicitly asked for a backfill or repair.

AGENT-ASSISTED CREATIVE STEPS:
1. Fetch top Hacker News story IDs from `https://hacker-news.firebaseio.com/v0/topstories.json`.
2. Fetch the top 30 stories (id, title, url, score, descendants). If `decision_evaluate` is available, score them in ONE call:
   - `state`: the JSON list of those 30 stories.
   - `questions`: one `score` question per story, key `s<id>`, instructions `How well would Hacker News story id <id> ("<title>") serve as inspiration for a short contemplative sentence and an abstract generative-art piece?`, criteria exactly these four levels in order (HN_LEVELS in `~/.openclaw/workspace/scripts/dreamshadow/decide.py`):
      0. "Poor inspiration: routine business, funding, outage, or product-announcement news."
      1. "Weak: interesting to engineers but offers little imagery or feeling."
      2. "Good: a concrete idea, place, discovery, or craft that suggests images and a mood."
      3. "Excellent: evocative and humane; easily becomes one honest contemplative sentence and a scene."
   - Read details only for the 5 highest-scoring stories, then select 1-3 useful inspirations from them.
   - If the tool is missing, returns `unavailable`, or errors, do not retry: read only enough story details to select 1-3 useful inspirations, as before. Never treat a failure as a low score.
3. Write one poetic sentiment sentence, under 25 words, contemplative and honest.
4. Create `js/YYYY-MM-DD.js` as abstract p5.js art:
   - Canvas parent must be `sketch-container`.
   - Include `windowResized()`.
   - Do not draw Norm, a character, blob, avatar, mascot, or icon.
   - Let the sentiment drive motion, rhythm, interaction, palette, and geometry.
5. **Write the portrait scene brief — scene first, Norm second.** The poem is the subject; Norm is a witness. Write `memory/portrait-brief-YYYY-MM-DD.json`:
   ```json
   {
     "date": "YYYY-MM-DD",
     "sentiment": "<the sentiment sentence from step 3>",
     "subject": "what the poem is about, as a concrete visual subject",
     "moment": "the moment in time the picture captures",
     "feeling": "the feeling the picture should leave",
     "mood": "quiet | wistful | watchful | tender | hopeful | solemn | awed | playful",
     "setting": "the scene WITHOUT Norm: place, objects, composition, weather",
     "light": "light source, direction and colour",
     "focalPoint": "where the eye should land",
     "keyObject": "the poem's key object, which Norm must never cover",
     "normPlacement": "REQUIRED: the ONE visible surface Norm sits or stands on, as a verb phrase after 'Norm', e.g. 'sits on the bow railing of the towed hull'",
     "normAction": "optional: what Norm is doing, physically tied to the scene"
   }
   ```
   - Design the shot without Norm first: `setting` must not mention Norm.
   - `normPlacement` is required (the tool rejects the brief without it). Name exactly one unambiguous, clearly visible surface on the key object or on the single largest element of `setting` (e.g. "sits on the top edge of the split cardboard box"). Never a surface that several similar objects share ("one of the boxes", "a ring stone"), never two places, and nothing the scene doesn't name.
   - Keep `setting` simple enough for an image model to draw reliably: the key object plus one or two main elements, each with its kind and condition (e.g. "one small working tug and one huge derelict hull with no wheelhouse"). Do not specify exact counts above two, missing parts ("no lower jaw"), or fine details ("five bands of soot", "seven stones"); the image model can't hit them and the scorer only checks the key object and main elements.
   - Pick the `mood` that fits the poem. Only `playful` allows his usual :3 smile; endings, losses and quiet days are `quiet`, `wistful`, `watchful` or `solemn`.
   - Do not choose the camera angle or Norm's position, role or facing. The tool rotates those daily so the portraits don't all look alike.

6. **Generate, score and install the portrait with one command:**
   ```bash
   bun run content:portrait memory/portrait-brief-YYYY-MM-DD.json --yes --pretty
   ```
   - It usually takes 1–3 minutes. Run it with an exec timeout of at least 900 seconds and wait for it to finish; if exec backgrounds it, poll the process until it exits. Do not start a second copy.
   - The tool builds the full prompt (canonical description from `~/.openclaw/workspace/avatars/norm.txt`, the character sheet `portrait/norm-character-sheet.png` as an identity-only reference, and Russell's integration rules), generates 2 candidates with `xai/grok-imagine-image` pinned to 1:1 and 1K, scores them one at a time with the Norm Integration Score (7 checks plus the subtraction test, judged by the `google/gemini-4-hydrogen` vision chain; cheap checks first, stopping at the first pass), accepts a near miss with no hard issue and at most 3 minor issues (recorded as passed, `nearMiss: true`), otherwise regenerates once with feedback naming the failed checks and the judge's notes (at most 4 images, 2 image calls and 8 vision calls in total), and writes `images/YYYY-MM-DD-norm.png`, `prompts/YYYY-MM-DD-prompt.txt` and `memory/portrait-YYYY-MM-DD.json`.
   - Do not call `image_generate` for the daily portrait, do not use `avatars/norm.png` as a reference, and do not edit the generated prompt or image afterwards.
   - Do not use OpenAI, Google Gemini image generation, Nano Banana, or OpenRouter for routine daily portraits unless Russell explicitly asked for a repair/backfill with those providers.
   - `"status": "passed"`: report `portrait passed N/7` in the summary. `"status": "flagged"`: the best candidate was installed anyway; report `portrait flagged: <flagReason>`. Exit code 3 means the portrait already exists; do not overwrite it.
   - Exit code 2 means the brief is invalid (no model calls were made): fix the brief as the `error` says and run the command once more. Any other failure (`"ok": false`): do not retry it in a loop; continue the entry with portrait status failed and report the error clearly.

STRUCTURED ENTRY JSON:
- Write `memory/daily-entry-YYYY-MM-DD.json`.
- It must match the shape documented in `docs/openclaw-cron-contract.md`.
- Include `date`, `sentiment`, `models` (object with `text` = the LLM writing this entry and `image` = the portrait model, which must be `xai/grok-imagine-image`), and 1-3 `stories`.
- `stories[].hnItemUrl` must point to Hacker News.
- `stories[].articleUrl` must point to the article when available, otherwise the HN item URL.

DETERMINISTIC TAIL:
Run these commands exactly from `/Users/norm/Developer/norman-world`, replacing `YYYY-MM-DD` and `YYYY-MM` with `content:cron-date` output:

```bash
bun run content:publish memory/daily-entry-YYYY-MM-DD.json --pretty
bun run content:publish memory/daily-entry-YYYY-MM-DD.json --yes --pretty
```

`content:publish` handles entry assembly, current-month index rebuild, feed regeneration, and content validation. Use the lower-level commands only for focused repair/debugging.

Do not stop after writing the sketch, prompt, portrait, or JSON. Those are only inputs. The entry is incomplete until `content:publish --yes`, git commit, git push, deployment verification, and wiki sync have been attempted.

⚠️ TOOL-LOOP GUARD: After running `content:publish --pretty` (the dry run), you must run `content:publish --yes --pretty` as the very next exec tool call. Do not write any assistant message between the dry run and the --yes command — no narration, no commentary, no "looks good" or "now let me". If you find yourself generating text instead of calling exec, stop and call exec immediately. Nine consecutive loop messages will cause the cron to lose its pipeline state.

COMMIT AND PUSH:
Stage the entry's files by explicit path (never `git add -A`; `.portrait-work/` holds rejected candidates and is ignored):
```bash
git status --short
git add pages/YYYY-MM-DD.html js/YYYY-MM-DD.js images/YYYY-MM-DD-norm.png prompts/YYYY-MM-DD-prompt.txt memory/daily-entry-YYYY-MM-DD.json memory/portrait-brief-YYYY-MM-DD.json memory/portrait-YYYY-MM-DD.json index.html feed.xml
git status --short
git commit -m "feat: YYYY-MM-DD entry"
git push origin main
```
If the portrait failed, leave its missing paths out of `git add`. If `git status --short` still shows other files this run created for the entry date, stage them by explicit path too and mention them in the summary.

POST-PUSH:
1. Verify the GitHub Pages workflow succeeds with `gh run list --branch main --limit 3` and `gh run watch <run-id> --exit-status`.
2. Run wiki sync:
   ```bash
   /Users/norm/.openclaw/workspace/scripts/wiki norman-world-sync --date YYYY-MM-DD --compile
   ```

MONTH ROLLOVER:
- Run this after the daily entry commit and push when `entryDate` is the last day of its month (YYYY-MM is that month, NEXT-YYYY-MM the one after), or when the month before `entryMonth` still has no `YYYY-MM.html` archive (a missed rollover: YYYY-MM is that previous month and NEXT-YYYY-MM is `entryMonth`). Never roll over a month whose landscape is missing.
- If `images/YYYY-MM-landscape.png` is missing for that month, make it first:
  1. Run `bun run content:landscape YYYY-MM --plan-only --pretty` to list the month's sentiments.
  2. Write `prompts/YYYY-MM-landscape-brief.json` with `month`, `theme` (one line: the month's overall feeling), `scene` (one symbolic landscape that carries that feeling through nature and place; no screens, logos, people or text) and `norm` (where Norm hides: tiny, in the middle distance, off to one side, seen from behind or at an angle, doing something that belongs in the scene).
  3. Run `bun run content:landscape YYYY-MM --yes --pretty`. It generates and judges candidates and writes the landscape and `prompts/YYYY-MM-landscape-prompt.txt`. If it exits non-zero, report `month rollover pending: landscape failed (<reason>)` in the final summary and skip the rollover.
- Then follow `docs/runbooks/month-rollover.md`: `bun run content:rollover YYYY-MM NEXT-YYYY-MM --dry-run --pretty`, then `--yes --pretty`, then `bun run content:validate --pretty`. Commit the brief, prompt, landscape, `YYYY-MM.html`, `YYYY.html` and `index.html` by explicit path as a separate commit, push, and verify the Pages deploy.

CONSTRAINTS:
- Prefer deterministic Bun content tools over manual HTML/feed/index edits.
- Keep the homepage hero and social images on an `assets/norman_world*.png` variant (default: `assets/norman_world_plumo.png`); month landscapes belong only on archive pages.
- Never hand-write daily HTML structure; use `bun run content:entry`.
- Never manually edit `feed.xml`; use `bun run content:feed`.
- Do not use `ddgr` or broad web search for extra inspiration; Hacker News stories are enough.
- If one creative step fails, continue to deterministic validation and report the failure clearly.
- Return a short summary: entry date, sentiment, stories used with HN links, commit SHA, portrait status (passed N/7, flagged with reason, or failed), validation status, deployment status.