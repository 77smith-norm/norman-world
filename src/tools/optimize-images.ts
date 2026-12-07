import { spawnSync } from "node:child_process";
import { optimizeSiteImages } from "../lib/optimize-site";
import { parseCliArgs, printJson } from "../lib/cli";
import { sitePaths } from "../lib/paths";
import fs from "node:fs";
import path from "node:path";

function listHeroWebp(root: string): string[] {
  const dir = path.join(root, "assets");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((file) => /^norman_world[a-z0-9_]*\.webp$/.test(file)).map((file) => `assets/${file}`);
}

const options = parseCliArgs();
const stage = Bun.argv.includes("--stage");

const report = await optimizeSiteImages({ dryRun: options.dryRun });

let staged: string[] = [];
if (stage && !options.dryRun) {
  // Stage only derivative files and HTML this step may rewrite (explicit paths, never -A).
  const candidates = [
    "images/thumbs",
    "images/display",
    ...listHeroWebp(sitePaths.repoRoot),
    ...report.htmlChanged
  ];
  const result = spawnSync("git", ["add", "--", ...new Set(candidates)], {
    cwd: sitePaths.repoRoot,
    encoding: "utf8"
  });
  if (result.status === 0) staged = [...new Set(candidates)];
  else report.errors.push(`git add: ${result.stderr.trim()}`);
}

printJson({
  ok: report.errors.length === 0 && report.derivatives.failed.length === 0,
  generated: report.derivatives.generated.length,
  upToDate: report.derivatives.upToDate,
  failed: report.derivatives.failed,
  htmlChanged: report.htmlChanged,
  staged,
  errors: report.errors,
  dryRun: options.dryRun
}, options.pretty);

// Always succeed: a derivative problem must not block publishing or committing.
process.exit(0);
