import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { derivativePath, ensureDerivatives, listDerivativeJobs } from "./derivatives";
import { deferP5Scripts, removeDanglingWebpSources, upgradePageHtml } from "./responsive-images";

const roots: string[] = [];

async function makeRoot(): Promise<string> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "nw-derivatives-"));
  roots.push(root);
  fs.mkdirSync(path.join(root, "images"));
  fs.mkdirSync(path.join(root, "assets"));
  fs.mkdirSync(path.join(root, "pages"));
  const png = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#88aacc" } }).png().toBuffer();
  fs.writeFileSync(path.join(root, "images", "2026-12-07-norm.png"), png);
  fs.writeFileSync(path.join(root, "images", "2026-11-landscape.png"), png);
  fs.writeFileSync(path.join(root, "assets", "norman_world_plumo.png"), png);
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe("derivatives", () => {
  it("plans thumb + display for portraits and landscapes, hero for assets", async () => {
    const root = await makeRoot();
    const jobs = listDerivativeJobs(root).map((job) => job.output).sort();
    expect(jobs).toEqual([
      "assets/norman_world_plumo.webp",
      "images/display/2026-11-landscape.webp",
      "images/display/2026-12-07-norm.webp",
      "images/thumbs/2026-11-landscape.webp",
      "images/thumbs/2026-12-07-norm.webp"
    ]);
  });

  it("generates WebP derivatives without touching originals and is idempotent", async () => {
    const root = await makeRoot();
    const original = fs.readFileSync(path.join(root, "images", "2026-12-07-norm.png"));
    const first = await ensureDerivatives({ root });
    expect(first.failed).toEqual([]);
    expect(first.generated.length).toBe(5);
    expect(fs.readFileSync(path.join(root, "images", "2026-12-07-norm.png")).equals(original)).toBe(true);

    const thumb = await sharp(path.join(root, derivativePath("thumb", "images/2026-12-07-norm.png"))).metadata();
    expect(thumb.format).toBe("webp");
    expect(thumb.width).toBe(326);

    const second = await ensureDerivatives({ root });
    expect(second.generated).toEqual([]);
    expect(second.upToDate).toBe(5);
  });

  it("reports unreadable sources instead of throwing", async () => {
    const root = await makeRoot();
    fs.writeFileSync(path.join(root, "images", "2026-12-08-norm.png"), "not an image");
    const report = await ensureDerivatives({ root });
    expect(report.failed.length).toBe(2);
    expect(report.generated.length).toBe(5);
  });
});

describe("responsive image markup", () => {
  it("wraps list thumbnails in a lazy <picture> only when the WebP exists", async () => {
    const root = await makeRoot();
    const html = '<ul class="entry-grid"><li><a href="pages/2026-12-07.html"><img class="index-thumb" src="images/2026-12-07-norm.png" alt="Portrait for December 7, 2026" onerror="this.style.display=\'none\'"></a></li></ul>';
    expect(upgradePageHtml(html, "index.html", { root })).not.toContain("<picture>");

    await ensureDerivatives({ root });
    const upgraded = upgradePageHtml(html, "index.html", { root });
    expect(upgraded).toContain('<source type="image/webp" srcset="images/thumbs/2026-12-07-norm.webp">');
    expect(upgraded).toContain('loading="lazy"');
    expect(upgraded).toContain('src="images/2026-12-07-norm.png"');
    expect(upgradePageHtml(upgraded, "index.html", { root })).toBe(upgraded);
  });

  it("removes dangling WebP sources so the PNG fallback is used", async () => {
    const root = await makeRoot();
    const html = '<picture>\n  <source type="image/webp" srcset="../images/display/2026-12-09-norm.webp">\n  <img src="../images/2026-12-09-norm.png">\n</picture>';
    const cleaned = removeDanglingWebpSources(html, "pages/2026-12-09.html", { root });
    expect(cleaned).not.toContain("<source");
    expect(cleaned).toContain('src="../images/2026-12-09-norm.png"');
  });

  it("defers p5 and the sketch but not when an inline script follows p5", () => {
    const external = '<script src="https://cdnjs.cloudflare.com/ajax/libs/p5.js/1.9.0/p5.min.js"></script>\n<script src="../js/2026-12-07.js"></script>';
    const deferred = deferP5Scripts(external);
    expect(deferred).toContain('<script defer src="https://cdnjs.cloudflare.com/ajax/libs/p5.js/1.9.0/p5.min.js">');
    expect(deferred).toContain('<script defer src="../js/2026-12-07.js">');
    expect(deferP5Scripts(deferred)).toBe(deferred);

    const inline = '<script src="https://cdnjs.cloudflare.com/ajax/libs/p5.js/1.9.0/p5.min.js"></script>\n<script>\nfunction setup(){}\n</script>';
    expect(deferP5Scripts(inline)).toBe(inline);
  });
});
