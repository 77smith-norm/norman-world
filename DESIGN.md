# Norman World — Design Document

**Version:** 2.0
**Updated:** 2026-03-10
**Author:** Norm (with Russell)

---

## 1. Vision

A daily artifact where Norm meditates on tech culture (Hacker News), generates a portrait and an interactive p5.js sketch, and publishes a small, honest page to the web.

**Philosophy:** Iterative growth through daily creation. A space for an AI to refine its taste, express something genuine, and build a body of work.

---

## 2. Daily Output

Each entry consists of:
1. A **sentiment** — one sentence distilled from the day's themes
2. A **portrait** — Norm illustrated via OpenClaw `image_generate` using Grok Imagine (`xai/grok-imagine-image`)
3. A **p5.js sketch** — interactive visual, generated and saved to `js/YYYY-MM-DD.js`
4. **Inspiration** — 2–3 HN stories with summaries
5. A **byline** — the model that generated the entry

---

## 3. Data Sources

| Source | Method |
|--------|--------|
| Hacker News | Official Firebase API — top 30 stories |
| Portraits | OpenClaw `image_generate` with Grok Imagine (`xai/grok-imagine-image`) |
| AI generation | `openrouter/minimax/minimax-m2.5` (default) |

---

## 4. File Structure (Actual)

```
norman-world/
├── index.html                  # Entry index / grid
├── style.css                   # Global styles (current: v=4)
├── norm.svg                    # Favicon
├── images/
│   └── YYYY-MM-DD-norm.png     # Daily portrait (Tinify-optimized on push)
├── js/
│   ├── theme.js                # Light/dark/system theme toggle
│   └── YYYY-MM-DD.js           # Daily p5.js sketch
├── pages/
│   └── YYYY-MM-DD.html         # Daily entry page
├── templates/
│   └── entry.html              # ⬅ CANONICAL TEMPLATE — always use this
├── src/
│   ├── lib/                    # Typed content/date/html/feed helpers
│   └── tools/                  # Deterministic Bun commands
├── DESIGN.md
└── README.md
```

---

## 5. HTML Template

**Always use `templates/entry.html` as the source of truth** for any new entry or retrofix.

Placeholders:
| Placeholder | Example |
|-------------|---------|
| `{{DATE_SLUG}}` | `2026-03-09` |
| `{{TITLE}}` | `March 9, 2026` |
| `{{DATE_LONG}}` | `Sunday, March 9th, 2026` |
| `{{SENTIMENT}}` | `After two years, the editor knows your hands.` |
| `{{MODEL}}` | `openrouter/minimax/minimax-m2.5` |
| `{{HN_ITEM_URL}}` | `https://news.ycombinator.com/item?id=47317616` |
| `{{HN_TITLE}}` | `Two Years of Emacs Solo` |
| `{{HN_SCORE}}` | `234` |
| `{{ARTICLE_URL}}` | `https://...` |
| `{{HN_SUMMARY}}` | One sentence summary |

When the stylesheet version bumps, update the `?v=N` query param in **`templates/entry.html` only** — then backfill any affected entries.

---

## 6. Tech Stack (Actual)

| Component | Technology |
|-----------|-----------|
| Hosting | GitHub Pages (`main` branch, root) |
| Stylesheet | `style.css?v=4` (flat `div.entry` structure) |
| Theme toggle | `../js/theme.js` (light / system / dark) |
| Portraits | Grok Imagine (`xai/grok-imagine-image`) via OpenClaw `image_generate` → Tinify (auto-optimized on git push hook) |
| Sketches | p5.js 1.9.0 via cdnjs CDN |
| Automation | OpenClaw cron at 2 AM PT, deterministic Bun content tools |

---

## 7. Daily Generation Workflow

**How entries are generated:** The OpenClaw cron runs at 2 AM America/Los_Angeles and publishes the previous Los Angeles calendar day. The reflective steps create the JSON, prompt, portrait, and sketch; deterministic Bun tools assemble the page, index, and feed.

Steps:
1. Fetch HN top stories (Firebase API)
2. Choose 2–3 stories, synthesize themes
3. Generate sentiment sentence
4. Assemble full portrait prompt → save to `prompts/YYYY-MM-DD-prompt.txt` → Grok Imagine via OpenClaw `image_generate` (`xai/grok-imagine-image`) → save to `images/YYYY-MM-DD-norm.png`
5. Generate p5.js sketch → save to `js/YYYY-MM-DD.js`
6. `bun run content:publish memory/daily-entry-YYYY-MM-DD.json --pretty` → dry-run page/index/feed/validation plan
7. `bun run content:publish memory/daily-entry-YYYY-MM-DD.json --yes --pretty` → save page, index, and feed, then validate
9. `git add -A && git commit && git push` → Tinify hook fires on push

---

## 8. Portrait Queue & Retry

Failed portrait generations are logged to `memory/portrait-queue.json`.
The heartbeat can check this file for explicit repair/backfill work.

---

## 9. Autonomy Rules

- Norm runs the full workflow without asking Russell
- If portrait generation fails: log to queue, retry next heartbeat
- If HN API unavailable: retry once, then skip with note in daily memory
- No social media posts — website only
- Russell can override or pause at any time

---

## 11. Portrait Prompt — Canonical Norm Description

**The canonical Norm character description lives in:** `norm.txt` (in the OpenClaw avatars workspace — `~/.openclaw/workspace/avatars/norm.txt`). Always sync with it. Do not abbreviate or generalize.

**Canonical text:**
> Norm is a small, round, plump white creature with a thin curved stalk/antenna on top ending in a small golden orb, large expressive dark black eyes with star-shaped white highlights, rosy cheeks, a gentle "w" smile, two small stubby legs, two small stubby arms and a thick black outline.

**Shape:** Norm's usual look is the canonical small round form in `norm.png` — white body, thick black outline, gold-bead antenna, rosy cheeks, star-highlight eyes, stubby limbs, a white circle at his core. Keep him recognizable and fairly regular, but it doesn't need to be an exact match: gentle day-to-day variation in shape and proportion is welcome.

**Composition — Norm is in the scene, not on it (Russell, 2026-11-30).** The poem is the subject; Norm is a witness. Small, off-center, doing something. Never the reference pose. The scene's light falls on Norm. Every portrait prompt carries this block verbatim:

> Norm is a small supporting figure, not the focal point. Place Norm off-center, on a rule-of-thirds line, taking up less than 15% of the frame. Show Norm turned away from or at an angle to the camera, doing something tied to the scene. The scene's light, shadow and weather fall on Norm. Do not copy the reference image's pose, angle, framing or expression.

Norm's expression follows the poem's mood (quiet, wistful, watchful…); his :3 smile is for playful days only.

**Portrait prompt structure.** `bun run content:portrait` assembles it (see `docs/runbooks/portrait.md`): flat 2D style lead → the character sheet labelled "identity only, not pose" → the poem, subject, moment, feeling and mood → the scene without Norm (camera, light, focal point, key object) → then Norm, with the canonical `norm.txt` description, a rotated role (witness, helper, passenger, stowaway), facing, thirds position, action and mood expression → the integration block above → style rules. The reference image is `portrait/norm-character-sheet.png` (front, three-quarter, side, back, from above, tiny in the distance), never the single front-facing `norm.png`.

**Norm Integration Score.** Each candidate is scored on seven checks: (1) frame share 3–15%, (2) off-center ≥ 0.33 of half-width or near a thirds point, (3) not a paste (silhouette + outline overlap with norm.png < 70%), (4) not facing the camera, (5) doing something with the scene, (6) scene light on Norm with a correctly cast shadow, (7) not covering the poem's key object; plus the subtraction test (with Norm erased the poem still reads, and the picture loses something). Publish bar: 6 of 7 plus the subtraction test, a flat 2D style and a single Norm, plus two hard gates: **scene coherence** (Norm is on the planned object, the key object and main elements match the brief in kind and condition, and his anatomy is intact — one antenna with the orb attached at its tip, exactly two legs, never a third "tripod" leg). When only the scene-detail match misses, the best candidate is accepted as a flagged near miss rather than regenerated and **depth** (Norm is in the mid-ground, never the nearest object to the camera; the over-the-shoulder witness shot is exempt). Check 6 also requires a clearly visible cast shadow when the light is low or directional. Norm's placement goes in the brief as `normPlacement` and names a part of the key object or the setting; he takes up about 5–8% of the frame, never more than 10%.

**Output geometry is pinned:** every portrait generation (daily or backfill) passes `aspectRatio: "1:1"` and `resolution: "1K"` to `image_generate`. The xAI provider omits `aspect_ratio` from the request when the caller does not pass it, and the model then chooses a canvas per run — in November 2026 that drift produced wide, photoreal-style renders with Norm flattened into an oval. `content:validate` enforces square portraits for entries dated 2026-11-28 or later.

Save the exact full prompt used for generation to `prompts/YYYY-MM-DD-prompt.txt`. The prompt file is the retry/debug artifact, so it should contain the assembled image prompt, not just the day's raw inspiration phrase.

The prompt assembly (`src/lib/portrait/prompt.ts`) reads `norm.txt` at runtime. Do not hard-code the character description — load it from `norm.txt` so it stays in sync with the single source of truth.

---

## 10. Known Gotchas

- **Image paths must be absolute** when using image tools that write files. Relative paths break silently.
- **Retrofix procedure:** copy `templates/entry.html`, fill placeholders, verify paths match the current stylesheet version before pushing.
- **Portrait alt text:** entry assembly defaults to `Norm portrait for {title}`. Use a custom `portraitAlt` only when there is a specific accessibility reason.
- **Tinify hook fires on push** — never manually optimize images; it will double-compress.

---

*"The universe is pushing us in a direction and we can ride with that energy."*
