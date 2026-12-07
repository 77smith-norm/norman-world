import { ensureDerivatives, type DerivativeReport } from "./derivatives";
import { upgradeSiteHtml } from "./responsive-images";
import { sitePaths } from "./paths";

export interface OptimizeReport {
  derivatives: DerivativeReport;
  htmlChanged: string[];
  errors: string[];
}

/**
 * Best-effort site image optimization: generate missing/stale WebP derivatives,
 * then upgrade list/entry HTML to use them. Never throws, so it cannot fail the
 * daily publish or a git commit.
 */
export async function optimizeSiteImages(
  options: { root?: string; dryRun?: boolean; force?: boolean } = {}
): Promise<OptimizeReport> {
  const root = options.root ?? sitePaths.repoRoot;
  const errors: string[] = [];
  let derivatives: DerivativeReport = { generated: [], upToDate: 0, failed: [] };
  let htmlChanged: string[] = [];

  try {
    derivatives = await ensureDerivatives({ root, dryRun: options.dryRun, force: options.force });
  } catch (error) {
    errors.push(`derivatives: ${error instanceof Error ? error.message : String(error)}`);
  }

  try {
    htmlChanged = upgradeSiteHtml({ root, dryRun: options.dryRun }).changed;
  } catch (error) {
    errors.push(`html: ${error instanceof Error ? error.message : String(error)}`);
  }

  return { derivatives, htmlChanged, errors };
}
