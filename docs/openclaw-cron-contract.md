# OpenClaw Cron Contract

Norman World is updated by an OpenClaw cron job at 2 AM America/Los_Angeles. The entry published by that run is a reflection on the previous calendar day.

The versioned prompt for the live OpenClaw cron job is `docs/openclaw-cron-prompt.md`.

The live OpenClaw job should keep that prompt copied verbatim into
`/Users/norm/.openclaw/cron/jobs.json`. If those drift, the scheduled agent
may follow obsolete instructions even though the repo docs are correct.

Example:

```text
Cron time: 2026-05-03 02:00 America/Los_Angeles
Entry slug: 2026-05-02
Page: pages/2026-05-02.html
Sketch: js/2026-05-02.js
Portrait: images/2026-05-02-norm.png
Prompt: prompts/2026-05-02-prompt.txt
Entry JSON: memory/daily-entry-2026-05-02.json
Portrait brief: memory/portrait-brief-2026-05-02.json
Portrait record: memory/portrait-2026-05-02.json
```

## Deterministic Tail

For the full step-by-step operational procedure, use `docs/runbooks/daily-entry.md`.

After the reflective/agent-assisted generation steps produce the structured entry JSON, portrait, and sketch, the cron should finish with deterministic commands:

```bash
cd /Users/norm/Developer/norman-world

bun run content:cron-date --pretty
bun run content:portrait memory/portrait-brief-YYYY-MM-DD.json --yes --pretty
bun run content:publish memory/daily-entry-YYYY-MM-DD.json --pretty
bun run content:publish memory/daily-entry-YYYY-MM-DD.json --yes --pretty
```

`content:publish` writes the daily page, rebuilds the current-month index, regenerates the feed, and runs content validation. The lower-level `content:entry`, `content:index`, `content:feed`, and `content:validate` commands remain available for focused repair/debugging.

If the run is the first run after a completed month and the month landscape already exists:

```bash
bun run content:rollover OUTGOING-YYYY-MM INCOMING-YYYY-MM --dry-run --pretty
bun run content:rollover OUTGOING-YYYY-MM INCOMING-YYYY-MM --yes --pretty
bun run content:validate --pretty
```

## Structured Entry JSON

The daily entry assembler expects JSON shaped like (validated by `validateDailyEntryInput` in `src/lib/entry.ts`; `models.image` must be in `IMAGE_MODEL_ALLOWLIST`):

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

- `title`: defaults to the formatted date.
- `dateLong`: defaults to the formatted date.
- `portraitAlt`: defaults to `Norm portrait for {title}`.

## Portrait Prompt

Portraits are generated scene first, Norm second, by `bun run content:portrait` (full procedure: `docs/runbooks/portrait.md`). The poem is the subject; Norm is a small witness inside the scene, never pasted in front of it.

The agent writes only the scene brief `memory/portrait-brief-YYYY-MM-DD.json` (subject, moment, feeling, mood, setting without Norm, light, focal point, key object, required `normPlacement` — where Norm physically is, on the key object or a named part of the setting — and optional Norm action). `setting` should give each key object's kind, condition and count; the scorer's coherence gate checks the generated scene against it. The tool rotates the camera shot, Norm's rule-of-thirds position, his role and his facing by date, assembles the full prompt (canonical description from `~/.openclaw/workspace/avatars/norm.txt`, Russell's integration block, the mood-matched expression), and saves the exact prompt of the chosen candidate to `prompts/YYYY-MM-DD-prompt.txt`, so retries and debugging stay deterministic.

For the live OpenClaw cron, generation goes through `openclaw infer image edit` with Grok Imagine (`xai/grok-imagine-image`), using the character sheet `portrait/norm-character-sheet.png` (identity only, not pose) as the reference. Do not use `avatars/norm.png` as the generation reference: a single front-facing reference is what made the model paste Norm's exact pose front-and-centre (2026-11-29). Do not use OpenAI, Google Gemini image generation, Nano Banana, or OpenRouter for routine daily portraits unless Russell explicitly asks for a repair/backfill with those providers. Every generation call pins aspect ratio `1:1` and resolution `1K`; unpinned calls drifted into wide, flattened portraits in November 2026. The committed output path remains `images/YYYY-MM-DD-norm.png`, and the score record is `memory/portrait-YYYY-MM-DD.json`.

## Agent Rules

- The date slug is the previous day, not the cron execution day.
- Do not send progress narration. The OpenClaw cron runner delivers the first assistant response as the Telegram result, so the first assistant response must be the final compact summary.
- Use `bun run content:cron-date --pretty` to resolve the intended entry slug.
- Use the `entryJson`, `prompt`, `page`, `sketch`, and `portrait` paths printed by `content:cron-date`.
- Use `--dry-run --pretty` before write commands when integrating or debugging the cron.
- Prefer `bun run content:publish ... --yes --pretty` for the deterministic tail.
- Do not hand-write daily HTML; use `bun run content:entry`.
- Do not manually edit `feed.xml`; use `bun run content:feed`.
- Do not manually prepend index entries; use `bun run content:index`.

## Missing Days (Backfill Policy)

Gaps are accepted and recorded; they are not backfilled. The archive is a
record of the days the ritual ran, and a retroactive entry would be a
reflection written without the day it claims to reflect.

- The daily cron never creates entries for dates other than the resolved
  `entryDate`. The idempotency rule ("do not overwrite existing daily entry
  files unless Russell explicitly asked for a backfill or repair") stands.
- `bun run audit:cron` reports missing entry days in the trailing 30-day
  window so gaps stay visible instead of silent.
- A deliberate backfill is a manual, explicitly requested operation, not a
  cron behavior. It requires Russell's (or Norm's) explicit ask naming the
  date(s).
