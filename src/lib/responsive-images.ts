import fs from "node:fs";
import path from "node:path";
import { derivativePath, hasDerivative, imageDimensions } from "./derivatives";
import { sitePaths } from "./paths";

/**
 * Idempotent HTML upgrades that point list thumbnails and entry portraits at
 * WebP derivatives through <picture>, keeping the original file as the <img>
 * fallback. A WebP <source> is only written when the derivative exists on disk,
 * because browsers do not fall back to the <img> when a chosen <source> 404s.
 */

export interface MarkupOptions {
  root?: string;
}

const IMG_RE = /<img\b[^>]*>/g;

function attr(tag: string, name: string): string | null {
  const match = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return match ? match[1] : null;
}

function hasAttr(tag: string, name: string): boolean {
  return new RegExp(`\\s${name}(=|\\s|>)`).test(tag);
}

function setAttr(tag: string, name: string, value: string): string {
  if (hasAttr(tag, name)) return tag;
  return tag.replace(/\s*\/?>$/, (end) => ` ${name}="${value}"${end}`);
}

/** Repo-relative path for an image src as written in a page at `pageRel`. */
function resolveFromPage(pageRel: string, src: string): string {
  const clean = src.split(/[?#]/)[0];
  return path.posix.normalize(path.posix.join(path.posix.dirname(pageRel), clean));
}

function prefixOf(src: string): string {
  const match = src.match(/^((?:\.\.\/)*)/);
  return match ? match[1] : "";
}

function insidePicture(html: string, imgStart: number): boolean {
  const before = html.slice(Math.max(0, imgStart - 400), imgStart);
  const open = before.lastIndexOf("<picture");
  const close = before.lastIndexOf("</picture>");
  return open !== -1 && open > close;
}

function dimensionAttrs(tag: string, sourceRel: string, root: string): string {
  if (hasAttr(tag, "width") && hasAttr(tag, "height")) return tag;
  const dims = imageDimensions(sourceRel, root);
  if (!dims) return tag;
  return setAttr(setAttr(tag, "width", String(dims.width)), "height", String(dims.height));
}

function wrapInPicture(imgTag: string, webpSrc: string, indent: string): string {
  return `<picture>\n${indent}    <source type="image/webp" srcset="${webpSrc}">\n${indent}    ${imgTag}\n${indent}</picture>`;
}

function lineIndent(html: string, index: number): string {
  const lineStart = html.lastIndexOf("\n", index - 1) + 1;
  const match = html.slice(lineStart, index).match(/^[ \t]*/);
  return match ? match[0] : "";
}

const PORTRAIT_SRC_RE = /(?:^|\/)images\/\d{4}-\d{2}-\d{2}-norm\.(?:png|jpe?g)$/;
const THUMB_SRC_RE = /(?:^|\/)images\/(?:\d{4}-\d{2}-\d{2}-norm\.(?:png|jpe?g)|\d{4}-\d{2}-landscape\.png)$/;
const LANDSCAPE_SRC_RE = /(?:^|\/)images\/\d{4}-\d{2}-landscape\.png$/;

/** List-page thumbnails: <picture> with a thumbs WebP, lazy-loaded. */
export function upgradeThumbnails(html: string, pageRel: string, options: MarkupOptions = {}): string {
  const root = options.root ?? sitePaths.repoRoot;
  return html.replace(IMG_RE, (tag, offset: number) => {
    if (attr(tag, "class") !== "index-thumb") return tag;
    const src = attr(tag, "src");
    if (!src || !THUMB_SRC_RE.test(src)) return tag;

    let next = setAttr(tag, "loading", "lazy");
    next = dimensionAttrs(next, resolveFromPage(pageRel, src), root);

    if (insidePicture(html, offset)) return next;
    const sourceRel = resolveFromPage(pageRel, src);
    if (!hasDerivative("thumb", sourceRel, root)) return next;
    return wrapInPicture(next, `${prefixOf(src)}${derivativePath("thumb", sourceRel)}`, lineIndent(html, offset));
  });
}

/** Entry-page portrait: <picture> with a display-size WebP, eager + high priority (LCP). */
export function upgradeEntryPortrait(html: string, pageRel: string, options: MarkupOptions = {}): string {
  const root = options.root ?? sitePaths.repoRoot;
  const section = html.match(/<section class="portrait">[\s\S]*?<\/section>/);
  if (!section) return html;

  const upgraded = section[0].replace(IMG_RE, (tag, offset: number) => {
    const src = attr(tag, "src");
    if (!src || !PORTRAIT_SRC_RE.test(src)) return tag;

    let next = setAttr(tag, "fetchpriority", "high");
    next = dimensionAttrs(next, resolveFromPage(pageRel, src), root);

    if (insidePicture(section[0], offset)) return next;
    const sourceRel = resolveFromPage(pageRel, src);
    if (!hasDerivative("display", sourceRel, root)) return next;
    const sectionStart = html.indexOf(section[0]);
    return wrapInPicture(next, `${prefixOf(src)}${derivativePath("display", sourceRel)}`, lineIndent(html, sectionStart + offset));
  });

  return html.replace(section[0], upgraded);
}

/** Month-archive landscape hero: <picture> with a 700 px WebP, high priority. */
export function upgradeMonthLandscapeHero(html: string, pageRel: string, options: MarkupOptions = {}): string {
  const root = options.root ?? sitePaths.repoRoot;
  const hero = html.match(/<div class="hero">\s*<img\b[^>]*>/);
  if (!hero) return html;

  const upgraded = hero[0].replace(IMG_RE, (tag, offset: number) => {
    const src = attr(tag, "src");
    if (!src || !LANDSCAPE_SRC_RE.test(src)) return tag;
    let next = setAttr(tag, "fetchpriority", "high");
    next = dimensionAttrs(next, resolveFromPage(pageRel, src), root);
    if (insidePicture(hero[0], offset)) return next;
    const sourceRel = resolveFromPage(pageRel, src);
    if (!hasDerivative("display", sourceRel, root)) return next;
    const heroStart = html.indexOf(hero[0]);
    return wrapInPicture(next, `${prefixOf(src)}${derivativePath("display", sourceRel)}`, lineIndent(html, heroStart + offset));
  });

  return html.replace(hero[0], upgraded);
}

/**
 * Load p5.js (and the daily sketch that follows it) with defer. Skipped when an
 * inline <script> follows p5.js, because inline scripts cannot be deferred and
 * would run before p5.
 */
export function deferP5Scripts(html: string): string {
  const p5Re = /<script\b[^>]*\bsrc="https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/p5\.js\/[^"]+"[^>]*><\/script>/;
  const p5 = html.match(p5Re);
  if (!p5 || p5.index === undefined) return html;

  const after = html.slice(p5.index + p5[0].length);
  const sketchRe = /<script\b[^>]*\bsrc="[^"]*js\/\d{4}-\d{2}-\d{2}\.js(?:\?[^"]*)?"[^>]*><\/script>/;
  const sketch = after.match(sketchRe);
  if (!sketch || sketch.index === undefined) return html;

  // An inline <script> between p5 and the sketch (or anywhere after p5) cannot be
  // deferred, so it would run before a deferred p5. Leave those pages alone.
  const inlineScripts = [...after.matchAll(/<script\b([^>]*)>/g)].filter((m) => !/\bsrc=/.test(m[1]));
  if (inlineScripts.length > 0) return html;

  const deferTag = (tag: string) => (/\sdefer(\s|>)/.test(tag) ? tag : tag.replace(/<script\b/, "<script defer"));
  const sketchStart = p5.index + p5[0].length + sketch.index;

  return (
    html.slice(0, p5.index) +
    deferTag(p5[0]) +
    html.slice(p5.index + p5[0].length, sketchStart) +
    deferTag(sketch[0]) +
    html.slice(sketchStart + sketch[0].length)
  );
}

export function upgradePageHtml(html: string, pageRel: string, options: MarkupOptions = {}): string {
  let next = html;
  if (/^pages\/\d{4}-\d{2}-\d{2}(-OLD)?\.html$/.test(pageRel)) {
    next = upgradeEntryPortrait(next, pageRel, options);
    next = deferP5Scripts(next);
  } else {
    next = upgradeThumbnails(next, pageRel, options);
    if (/^\d{4}-\d{2}\.html$/.test(pageRel)) {
      next = upgradeMonthLandscapeHero(next, pageRel, options);
    }
  }
  return removeDanglingWebpSources(next, pageRel, options);
}

export function listSiteHtmlPages(root: string = sitePaths.repoRoot): string[] {
  const pages: string[] = [];
  for (const file of fs.readdirSync(root)) {
    if (/^(index|\d{4}(-\d{2})?)\.html$/.test(file)) pages.push(file);
  }
  const pagesDir = path.join(root, "pages");
  if (fs.existsSync(pagesDir)) {
    for (const file of fs.readdirSync(pagesDir)) {
      if (/^\d{4}-\d{2}-\d{2}(-OLD)?\.html$/.test(file)) pages.push(`pages/${file}`);
    }
  }
  return pages.sort();
}

export function upgradeSiteHtml(options: MarkupOptions & { dryRun?: boolean } = {}): { changed: string[] } {
  const root = options.root ?? sitePaths.repoRoot;
  const changed: string[] = [];
  for (const pageRel of listSiteHtmlPages(root)) {
    const file = path.join(root, pageRel);
    const html = fs.readFileSync(file, "utf8");
    const next = upgradePageHtml(html, pageRel, { root });
    if (next !== html) {
      changed.push(pageRel);
      if (!options.dryRun) fs.writeFileSync(file, next);
    }
  }
  return { changed };
}

/**
 * Remove <source type="image/webp"> elements whose file does not exist. Browsers
 * do not fall back to the <img> when the chosen <source> 404s, so a dangling
 * WebP reference would show a broken image.
 */
export function removeDanglingWebpSources(html: string, pageRel: string, options: MarkupOptions = {}): string {
  const root = options.root ?? sitePaths.repoRoot;
  return html.replace(/[ \t]*<source\b[^>]*\btype="image\/webp"[^>]*\bsrcset="([^"]+)"[^>]*>\n?/g, (tag, srcset: string) => {
    const first = srcset.split(",")[0].trim().split(/\s+/)[0];
    const rel = resolveFromPage(pageRel, first);
    return fs.existsSync(path.join(root, rel)) ? tag : "";
  });
}
