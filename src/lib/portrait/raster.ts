/**
 * Image decoding for the portrait scorer (sharp). Kept separate from the pure
 * mask math so unit tests can run on synthetic rasters.
 */
import sharp from "sharp";
import type { Box, Rgb } from "./mask";

export interface ImageSize {
  width: number;
  height: number;
}

export async function imageSize(file: string): Promise<ImageSize> {
  const meta = await sharp(file).metadata();
  if (!meta.width || !meta.height) throw new Error(`cannot read image size: ${file}`);
  return { width: meta.width, height: meta.height };
}

/** Clamp and pad a normalized box; `pad` is a fraction of the box size per side. */
export function padBox(box: Box, pad: number): Box {
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  return {
    x0: Math.max(0, box.x0 - w * pad),
    y0: Math.max(0, box.y0 - h * pad),
    x1: Math.min(1, box.x1 + w * pad),
    y1: Math.min(1, box.y1 + h * pad)
  };
}

/**
 * Decode `file`, flatten alpha onto white, crop to the normalized `box` (or
 * the whole frame) and downscale so the longer side is at most `maxSide`.
 */
export async function loadRgbCrop(file: string, box: Box | null, maxSide = 160): Promise<Rgb> {
  const size = await imageSize(file);
  let pipeline = sharp(file).flatten({ background: "#ffffff" }).removeAlpha();
  if (box) {
    const left = Math.max(0, Math.floor(box.x0 * size.width));
    const top = Math.max(0, Math.floor(box.y0 * size.height));
    const width = Math.max(1, Math.min(size.width - left, Math.ceil((box.x1 - box.x0) * size.width)));
    const height = Math.max(1, Math.min(size.height - top, Math.ceil((box.y1 - box.y0) * size.height)));
    pipeline = pipeline.extract({ left, top, width, height });
  }
  const { data, info } = await pipeline
    .resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: false, kernel: "lanczos3" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.channels !== 3) throw new Error(`expected 3 channels, got ${info.channels}`);
  return { width: info.width, height: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.length) };
}

/**
 * Write a copy of `file` with the normalized `box` roughly erased: the box is
 * refilled by blending its four border edges (a cheap Coons-style patch) and
 * softened, which is enough for the subtraction test's "erase Norm" view.
 */
export async function writeErased(file: string, box: Box, outFile: string): Promise<void> {
  const { data, info } = await sharp(file).flatten({ background: "#ffffff" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  const px = new Uint8Array(data.buffer, data.byteOffset, data.length);
  const x0 = Math.max(1, Math.floor(box.x0 * w));
  const x1 = Math.min(w - 2, Math.ceil(box.x1 * w));
  const y0 = Math.max(1, Math.floor(box.y0 * h));
  const y1 = Math.min(h - 2, Math.ceil(box.y1 * h));
  const at = (x: number, y: number, c: number) => px[(y * w + x) * 3 + c];
  const out = Uint8Array.from(px);
  for (let y = y0; y <= y1; y++) {
    const v = (y - y0) / Math.max(1, y1 - y0);
    for (let x = x0; x <= x1; x++) {
      const u = (x - x0) / Math.max(1, x1 - x0);
      for (let c = 0; c < 3; c++) {
        const horiz = (1 - u) * at(x0 - 1, y, c) + u * at(x1 + 1, y, c);
        const vert = (1 - v) * at(x, y0 - 1, c) + v * at(x, y1 + 1, c);
        out[(y * w + x) * 3 + c] = Math.round((horiz + vert) / 2);
      }
    }
  }
  await sharp(Buffer.from(out), { raw: { width: w, height: h, channels: 3 } }).png().toFile(outFile);
}

/** Re-encode any supported image as PNG (portraits are committed as .png). */
export async function writePng(file: string, outFile: string): Promise<void> {
  await sharp(file).png().toFile(outFile);
}

/**
 * The detail view for the judge: Norm's box widened 60% each side, 30% above
 * and 90% below (so the shadow under him is in frame), upscaled to `side`.
 */
export function detailBox(box: Box): Box {
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  return {
    x0: Math.max(0, box.x0 - w * 0.6),
    y0: Math.max(0, box.y0 - h * 0.3),
    x1: Math.min(1, box.x1 + w * 0.6),
    y1: Math.min(1, box.y1 + h * 0.9)
  };
}

export async function writeCrop(file: string, box: Box, outFile: string, side = 512): Promise<void> {
  const size = await imageSize(file);
  const left = Math.max(0, Math.floor(box.x0 * size.width));
  const top = Math.max(0, Math.floor(box.y0 * size.height));
  const width = Math.max(1, Math.min(size.width - left, Math.ceil((box.x1 - box.x0) * size.width)));
  const height = Math.max(1, Math.min(size.height - top, Math.ceil((box.y1 - box.y0) * size.height)));
  await sharp(file).extract({ left, top, width, height }).resize({ width: side, height: side, fit: "inside", kernel: "lanczos3" }).png().toFile(outFile);
}
