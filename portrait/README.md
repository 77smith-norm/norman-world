# portrait/

Inputs for `bun run content:portrait` (see `docs/runbooks/portrait.md`).

- `norm-character-sheet.png` — **identity only, not pose.** The generation reference: Norm from the front, three-quarter, side, back, from above and tiny in the distance. Never send the single front-facing `norm.png` as the reference.
- `norm-reference.png` — copy of `~/.openclaw/workspace/avatars/norm.png`; used only to detect pasted copies (check 3).
- `fixtures/` — regression fixtures for the scorer.
