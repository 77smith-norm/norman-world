# Daily Entry Runbook

Use this when the OpenClaw cron, Norm, or another agent needs to publish a daily entry deterministically after the reflective generation step.

The live OpenClaw cron prompt should match `docs/openclaw-cron-prompt.md`.

## Rule

The cron runs at 2 AM America/Los_Angeles and publishes the previous calendar day.

Example:

```text
Cron time: 2026-05-03 02:00 America/Los_Angeles
Entry slug: 2026-05-02
```

## Inputs

Required files before the deterministic tail runs:

- `memory/daily-entry-YYYY-MM-DD.json`
- `memory/portrait-brief-YYYY-MM-DD.json` and `memory/portrait-YYYY-MM-DD.json`
- `prompts/YYYY-MM-DD-prompt.txt`
- `js/YYYY-MM-DD.js`
- `images/YYYY-MM-DD-norm.png` or an accepted fallback portrait path

The JSON must contain:

```json
{
  "date": "YYYY-MM-DD",
  "sentiment": "One poetic sentence.",
  "models": {
    "text": "xai/grok-4.3",
    "image": "xai/grok-imagine-image"
  },
  "stories": [
    {
      "hnItemUrl": "https://news.ycombinator.com/item?id=...",
      "title": "HN title",
      "score": 123,
      "articleUrl": "https://example.com/article",
      "summary": "Short reflection on why this story matters."
    }
  ]
}
```

Optional fields:

- `title`
- `dateLong`
- `portraitAlt`

## Portrait Contract

The portrait is produced by `bun run content:portrait memory/portrait-brief-YYYY-MM-DD.json --yes --pretty` from a scene brief the agent writes first (see `docs/runbooks/portrait.md`). The tool writes `images/YYYY-MM-DD-norm.png`, the exact prompt of the chosen candidate to `prompts/YYYY-MM-DD-prompt.txt`, and the Norm Integration Score record to `memory/portrait-YYYY-MM-DD.json`.

Generation uses Grok Imagine (`xai/grok-imagine-image`) through `openclaw infer image edit`, with the character sheet `portrait/norm-character-sheet.png` (identity only, not pose) as the reference, pinned to aspect ratio `1:1` and resolution `1K`. Do not use OpenAI, Google Gemini image generation, Nano Banana, or OpenRouter for routine daily portraits unless Russell explicitly asks for a repair/backfill with those providers. Never use `avatars/norm.png` as the generation reference; it makes the model paste Norm front-and-centre.

## Steps

1. Resolve the intended entry date.

   ```bash
   bun run content:cron-date --pretty
   ```

2. Confirm the generated assets exist.

   ```bash
   ls prompts/YYYY-MM-DD-prompt.txt
   ls js/YYYY-MM-DD.js
   ls images/YYYY-MM-DD-norm.png
   ```

3. Dry-run publishing.

   ```bash
   bun run content:publish memory/daily-entry-YYYY-MM-DD.json --pretty
   ```

4. Publish the deterministic outputs.

   ```bash
   bun run content:publish memory/daily-entry-YYYY-MM-DD.json --yes --pretty
   ```

   This writes the daily page, rebuilds `index.html`, regenerates `feed.xml`, and runs content validation.

5. Run the TypeScript/test suite if tooling changed.

   ```bash
   bun run check
   ```

## Expected Outputs

- `pages/YYYY-MM-DD.html`
- Updated `index.html`
- Updated `feed.xml`

## Failure Handling

- If `content:cron-date` returns the wrong slug, stop and inspect the machine timezone or supplied timestamp.
- If `content:portrait` returns `"status": "flagged"`, the best candidate was installed even though it missed the publish bar; report the `flagReason` and keep going.
- If portrait generation failed, continue only if the entry is intentionally using a known fallback and queue the portrait retry in `memory/portrait-queue.json` when available.
- If `content:validate` fails, fix the missing page, sketch, portrait, or reference before committing.

## Missing Days

Do not backfill missed dates as part of the routine. Gaps are accepted and
recorded per the backfill policy in `docs/openclaw-cron-contract.md`. A
backfill happens only on an explicit request naming the date(s).

## Month Rollover Catch-Up

Month archives and landscapes currently exist only through 2026-05; the
rollover gate depended on a landscape artifact that stopped being produced.
The cron prompt now generates the landscape on month-end before rolling
over. The missing 2026-06 through 2026-09 archives remain a one-time manual
catch-up (generate each month's landscape, then `bun run content:rollover
YYYY-MM --dry-run` / `--yes`), not a cron behavior.
