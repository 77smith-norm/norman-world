/**
 * Scene-first Norm portrait: plan → generate 4 → score → keep the best.
 *
 *   bun run content:portrait memory/portrait-brief-YYYY-MM-DD.json --plan-only --pretty   # no model calls
 *   bun run content:portrait memory/portrait-brief-YYYY-MM-DD.json --pretty               # dry run: generate + score into .portrait-work/
 *   bun run content:portrait memory/portrait-brief-YYYY-MM-DD.json --yes --pretty         # install images/, prompts/, memory/portrait-*.json
 *
 * Options: --out-dir DIR (work dir), --norm-txt FILE (canonical description).
 */
import { printJson } from "../lib/cli";
import { repoRoot } from "../lib/paths";
import { runPortraitCommand } from "../lib/portrait/command";
import { geminiJudge, grokImagineGenerator } from "../lib/portrait/openclaw";

const argv = Bun.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith("--")));
const valueOf = (name: string) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const valueArgs = new Set(["--out-dir", "--norm-txt"].flatMap((n) => [n, valueOf(n)]).filter(Boolean) as string[]);
const positional = argv.filter((a) => !a.startsWith("--") && !valueArgs.has(a));
const pretty = flags.has("--pretty");

if (positional.length !== 1) {
  console.error(JSON.stringify({ ok: false, error: "Usage: bun run content:portrait BRIEF.json [--plan-only | --yes] [--out-dir DIR] [--norm-txt FILE] [--pretty]" }));
  process.exit(2);
}

const mode = flags.has("--plan-only") ? "plan-only" : flags.has("--yes") ? "yes" : "dry-run";
const result = await runPortraitCommand(
  {
    repoRoot,
    briefPath: positional[0],
    mode,
    outDir: valueOf("--out-dir"),
    normTxtPath: valueOf("--norm-txt"),
    log: (message) => console.error(`[portrait] ${message}`)
  },
  mode === "plan-only" ? null : { generator: grokImagineGenerator(), judge: geminiJudge() }
);
printJson(result.summary, pretty);
process.exit(result.exitCode);
