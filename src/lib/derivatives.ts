import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { sitePaths } from "./paths";

/**
 * WebP derivatives for page display. The original images/*.png|jpg are never
 * modified; they remain the social-preview (og:image) and <img> fallback.
 *
 *   images/thumbs/<name>.webp   list-page thumbnails (homepage, month/year archives)
 *   images/display/<name>.webp  entry-page portrait / month-archive landscape hero
 *   assets/<name>.webp          homepage hero variants
 *
 * Every step is best-effort: failures are collected and reported, never thrown,
 * so a derivative problem cannot fail the daily publish or a commit.
 */

export const THUMB_WIDTH = 326; // 2x the ~163 CSS px thumbnail
export const DISPLAY_MAX_SIDE = 1360; // 2x the 680 CSS px entry column
export const LANDSCAPE_DISPLAY_WIDTH = 700; // 2x the 350 CSS px month-archive hero
export const HERO_WIDTH = 700; // 2x the 350 CSS px homepage hero
const WEBP_QUALITY = 80;

export type DerivativeKind = "thumb" | "display" | "hero";

export interface DerivativeJob {
  kind: DerivativeKind;
  source: string; // repo-relative
  output: string; // repo-relative
}

export interface DerivativeReport {
  generated: string[];
  upToDate: number;
  failed: { source: string; error: string }[];
}

const PORTRAIT_RE = /^(\d{4}-\d{2}-\d{2}-norm)\.(png|jpe?g)$/;
const LANDSCAPE_RE = /^(\d{4}-\d{2}-landscape)\.png$/;
const HERO_RE = /^norman_world[a-z0-9_]*\.png$/;

export function derivativePath(kind: DerivativeKind, sourceRel: string): string {
  const ext = path.extname(sourceRel);
  const base = path.basename(sourceRel, ext);
  if (kind === "hero") return `assets/${base}.webp`;
  return `images/${kind === "thumb" ? "thumbs" : "display"}/${base}.webp`;
}

export function listDerivativeJobs(root: string = sitePaths.repoRoot): DerivativeJob[] {
  const jobs: DerivativeJob[] = [];
  const imagesDir = path.join(root, "images");
  const portraits = new Map<string, string>();

  for (const file of fs.existsSync(imagesDir) ? fs.readdirSync(imagesDir).sort() : []) {
    const portrait = file.match(PORTRAIT_RE);
    if (portrait) {
      // Prefer the PNG when both a PNG and a JPG exist for the same day.
      const existing = portraits.get(portrait[1]);
      if (!existing || file.endsWith(".png")) portraits.set(portrait[1], file);
      continue;
    }
    if (LANDSCAPE_RE.test(file)) {
      const source = `images/${file}`;
      jobs.push({ kind: "thumb", source, output: derivativePath("thumb", source) });
      jobs.push({ kind: "display", source, output: derivativePath("display", source) });
    }
  }

  for (const file of portraits.values()) {
    const source = `images/${file}`;
    jobs.push({ kind: "thumb", source, output: derivativePath("thumb", source) });
    jobs.push({ kind: "display", source, output: derivativePath("display", source) });
  }

  const assetsDir = path.join(root, "assets");
  for (const file of fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir).sort() : []) {
    if (HERO_RE.test(file)) {
      const source = `assets/${file}`;
      jobs.push({ kind: "hero", source, output: derivativePath("hero", source) });
    }
  }

  return jobs;
}

function isUpToDate(root: string, job: DerivativeJob): boolean {
  const out = path.join(root, job.output);
  if (!fs.existsSync(out)) return false;
  return fs.statSync(out).mtimeMs >= fs.statSync(path.join(root, job.source)).mtimeMs;
}

async function renderDerivative(root: string, job: DerivativeJob): Promise<void> {
  const input = path.join(root, job.source);
  const output = path.join(root, job.output);
  fs.mkdirSync(path.dirname(output), { recursive: true });

  let pipeline = sharp(input).rotate();
  if (job.kind === "thumb") {
    pipeline = pipeline.resize({ width: THUMB_WIDTH, withoutEnlargement: true });
  } else if (job.kind === "hero") {
    pipeline = pipeline.resize({ width: HERO_WIDTH, withoutEnlargement: true });
  } else if (LANDSCAPE_RE.test(path.basename(job.source))) {
    pipeline = pipeline.resize({ width: LANDSCAPE_DISPLAY_WIDTH, withoutEnlargement: true });
  } else {
    pipeline = pipeline.resize({
      width: DISPLAY_MAX_SIDE,
      height: DISPLAY_MAX_SIDE,
      fit: "inside",
      withoutEnlargement: true
    });
  }

  const tmp = `${output}.tmp-${process.pid}`;
  await pipeline.webp({ quality: WEBP_QUALITY, effort: 5 }).toFile(tmp);
  fs.renameSync(tmp, output);
}

export async function ensureDerivatives(
  options: { root?: string; force?: boolean; dryRun?: boolean } = {}
): Promise<DerivativeReport> {
  const root = options.root ?? sitePaths.repoRoot;
  const report: DerivativeReport = { generated: [], upToDate: 0, failed: [] };

  for (const job of listDerivativeJobs(root)) {
    try {
      if (!options.force && isUpToDate(root, job)) {
        report.upToDate += 1;
        continue;
      }
      if (!options.dryRun) {
        await renderDerivative(root, job);
      }
      report.generated.push(job.output);
    } catch (error) {
      report.failed.push({
        source: job.source,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  return report;
}

/** True when the WebP derivative for a repo-relative source exists. */
export function hasDerivative(kind: DerivativeKind, sourceRel: string, root: string = sitePaths.repoRoot): boolean {
  return fs.existsSync(path.join(root, derivativePath(kind, sourceRel)));
}

const dimensionCache = new Map<string, { width: number; height: number } | null>();

/** Intrinsic pixel size from the PNG/JPEG/WebP header (sync, cached). */
export function imageDimensions(relPath: string, root: string = sitePaths.repoRoot): { width: number; height: number } | null {
  const key = path.join(root, relPath);
  if (dimensionCache.has(key)) return dimensionCache.get(key) ?? null;

  let result: { width: number; height: number } | null = null;
  try {
    const fd = fs.openSync(key, "r");
    const buf = Buffer.alloc(65536);
    const bytes = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    result = readDimensions(buf.subarray(0, bytes));
  } catch {
    result = null;
  }

  dimensionCache.set(key, result);
  return result;
}

function readDimensions(b: Buffer): { width: number; height: number } | null {
  if (b.length >= 24 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  }

  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < b.length) {
      if (b[offset] !== 0xff) return null;
      const marker = b[offset + 1];
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: b.readUInt16BE(offset + 5), width: b.readUInt16BE(offset + 7) };
      }
      offset += 2 + b.readUInt16BE(offset + 2);
    }
  }

  if (b.length >= 30 && b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") {
    const chunk = b.subarray(12, 16).toString("latin1");
    if (chunk === "VP8X") {
      return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    }
    if (chunk === "VP8 ") {
      return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === "VP8L") {
      const bits = b.readUInt32LE(21);
      return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
    }
  }

  return null;
}
