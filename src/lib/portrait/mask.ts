/**
 * Pure binary-mask and RGB-raster helpers for the Norm Integration Score.
 *
 * Everything here works on plain typed arrays so it can be unit-tested with
 * synthetic masks; image decoding lives in `raster.ts`.
 */

export interface Mask {
  width: number;
  height: number;
  /** 1 = inside, 0 = outside; row-major. */
  data: Uint8Array;
}

export interface Rgb {
  width: number;
  height: number;
  /** Interleaved RGB, 3 bytes per pixel, row-major. */
  data: Uint8Array;
}

/** Normalized box, all values in [0, 1], origin top-left. */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function emptyMask(width: number, height: number): Mask {
  return { width, height, data: new Uint8Array(width * height) };
}

export function maskArea(mask: Mask): number {
  let n = 0;
  for (const v of mask.data) n += v;
  return n;
}

/** Tight pixel bounds of the set pixels, or null for an empty mask. */
export function maskBounds(mask: Mask): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = mask.width;
  let y0 = mask.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < mask.height; y++) {
    for (let x = 0; x < mask.width; x++) {
      if (!mask.data[y * mask.width + x]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

export function iou(a: Mask, b: Mask): number {
  if (a.width !== b.width || a.height !== b.height) throw new Error("iou: mask sizes differ");
  let inter = 0;
  let union = 0;
  for (let i = 0; i < a.data.length; i++) {
    const p = a.data[i];
    const q = b.data[i];
    if (p && q) inter++;
    if (p || q) union++;
  }
  return union === 0 ? 0 : inter / union;
}

export function flipHorizontal(mask: Mask): Mask {
  const out = emptyMask(mask.width, mask.height);
  for (let y = 0; y < mask.height; y++) {
    for (let x = 0; x < mask.width; x++) {
      out.data[y * mask.width + x] = mask.data[y * mask.width + (mask.width - 1 - x)];
    }
  }
  return out;
}

/**
 * Crop to the mask's tight bounds and scale (nearest neighbour, aspect kept)
 * into a centered `size`×`size` canvas. This is the "scale and align" step
 * before comparing a candidate's Norm with the reference.
 */
export function normalizeMask(mask: Mask, size = 64): Mask {
  const out = emptyMask(size, size);
  const b = maskBounds(mask);
  if (!b) return out;
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  const scale = size / Math.max(w, h);
  const ow = Math.max(1, Math.round(w * scale));
  const oh = Math.max(1, Math.round(h * scale));
  const ox = Math.floor((size - ow) / 2);
  const oy = Math.floor((size - oh) / 2);
  for (let y = 0; y < oh; y++) {
    const sy = Math.min(b.y1 - 1, b.y0 + Math.floor((y + 0.5) / scale));
    for (let x = 0; x < ow; x++) {
      const sx = Math.min(b.x1 - 1, b.x0 + Math.floor((x + 0.5) / scale));
      out.data[(oy + y) * size + (ox + x)] = mask.data[sy * mask.width + sx];
    }
  }
  return out;
}

/** Best IoU of `a` against `b` and its mirror image, after normalization. */
export function alignedIou(a: Mask, b: Mask, size = 64): number {
  const na = normalizeMask(a, size);
  const nb = normalizeMask(b, size);
  return Math.max(iou(na, nb), iou(na, flipHorizontal(nb)));
}

export function dilate(mask: Mask, radius = 1): Mask {
  const out = emptyMask(mask.width, mask.height);
  const { width: w, height: h } = mask;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask.data[y * w + x]) continue;
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const xx = x + dx;
          if (xx >= 0 && xx < w) out.data[yy * w + xx] = 1;
        }
      }
    }
  }
  return out;
}

/** 4-connected flood fill over `passable` starting from every border pixel. */
export function floodFromBorder(passable: Mask): Mask {
  const { width: w, height: h } = passable;
  const seen = emptyMask(w, h);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    const i = y * w + x;
    if (passable.data[i] && !seen.data[i]) {
      seen.data[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  while (stack.length) {
    const i = stack.pop() as number;
    const x = i % w;
    const y = (i - x) / w;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }
  return seen;
}

/** Largest 4-connected component of the set pixels. */
export function largestComponent(mask: Mask): Mask {
  const { width: w, height: h } = mask;
  const label = new Int32Array(w * h);
  let best = 0;
  let bestSize = 0;
  let next = 0;
  for (let start = 0; start < w * h; start++) {
    if (!mask.data[start] || label[start]) continue;
    next++;
    let size = 0;
    const stack = [start];
    label[start] = next;
    while (stack.length) {
      const i = stack.pop() as number;
      size++;
      const x = i % w;
      const y = (i - x) / w;
      const visit = (j: number) => {
        if (mask.data[j] && !label[j]) {
          label[j] = next;
          stack.push(j);
        }
      };
      if (x > 0) visit(i - 1);
      if (x < w - 1) visit(i + 1);
      if (y > 0) visit(i - w);
      if (y < h - 1) visit(i + w);
    }
    if (size > bestSize) {
      bestSize = size;
      best = next;
    }
  }
  const out = emptyMask(w, h);
  if (best) for (let i = 0; i < w * h; i++) out.data[i] = label[i] === best ? 1 : 0;
  return out;
}

/** Fill interior holes (pixels not reachable from the border through unset pixels). */
export function fillHoles(mask: Mask): Mask {
  const inverse = emptyMask(mask.width, mask.height);
  for (let i = 0; i < mask.data.length; i++) inverse.data[i] = mask.data[i] ? 0 : 1;
  const outside = floodFromBorder(inverse);
  const out = emptyMask(mask.width, mask.height);
  for (let i = 0; i < mask.data.length; i++) out.data[i] = outside.data[i] ? 0 : 1;
  return out;
}

export function intersect(a: Mask, b: Mask): Mask {
  const out = emptyMask(a.width, a.height);
  for (let i = 0; i < a.data.length; i++) out.data[i] = a.data[i] && b.data[i] ? 1 : 0;
  return out;
}

export function union(a: Mask, b: Mask): Mask {
  const out = emptyMask(a.width, a.height);
  for (let i = 0; i < a.data.length; i++) out.data[i] = a.data[i] || b.data[i] ? 1 : 0;
  return out;
}

export function luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Pixels darker than `threshold` (ink lines: outline, eyes, mouth, creases). */
export function darkMask(rgb: Rgb, threshold = 80): Mask {
  const out = emptyMask(rgb.width, rgb.height);
  for (let i = 0; i < rgb.width * rgb.height; i++) {
    const o = i * 3;
    out.data[i] = luminance(rgb.data[o], rgb.data[o + 1], rgb.data[o + 2]) < threshold ? 1 : 0;
  }
  return out;
}

export interface FigureMasks {
  /** Filled silhouette (body + outline band), holes filled. */
  silhouette: Mask;
  /** Ink lines that belong to the figure (outline, eyes, mouth, arm creases). */
  lines: Mask;
  /** Fraction of the analysed crop covered by the silhouette. */
  coverage: number;
}

/**
 * Segment an ink-outlined cartoon figure inside an RGB crop.
 *
 * Norm is drawn with a thick dark outline, so his body is the largest region
 * of non-ink pixels that the outline encloses (not reachable from the crop
 * border). The silhouette is that region with holes (eyes, mouth) filled plus
 * the touching ink band; `lines` is the ink inside/around the silhouette.
 */
export function segmentOutlinedFigure(rgb: Rgb, inkThreshold = 80): FigureMasks {
  const ink = darkMask(rgb, inkThreshold);
  const open = emptyMask(rgb.width, rgb.height);
  for (let i = 0; i < ink.data.length; i++) open.data[i] = ink.data[i] ? 0 : 1;
  const outside = floodFromBorder(open);
  const enclosed = emptyMask(rgb.width, rgb.height);
  for (let i = 0; i < ink.data.length; i++) enclosed.data[i] = !ink.data[i] && !outside.data[i] ? 1 : 0;
  const body = fillHoles(largestComponent(enclosed));
  const band = intersect(dilate(body, 2), ink);
  const silhouette = fillHoles(union(body, band));
  const lines = intersect(ink, dilate(silhouette, 1));
  const coverage = maskArea(silhouette) / (rgb.width * rgb.height);
  return { silhouette, lines, coverage };
}
