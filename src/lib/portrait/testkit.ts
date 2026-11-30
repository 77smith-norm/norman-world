/** Synthetic rasters and briefs shared by the portrait tests. */
import type { Mask, Rgb } from "./mask";
import { emptyMask } from "./mask";
import type { SceneBrief } from "./plan";

export function brief(overrides: Partial<SceneBrief> = {}): SceneBrief {
  return {
    date: "2026-11-29",
    sentiment: "The old hull is towed to the boneyard by an old tug; even the last crossing is made together, slowly.",
    subject: "an old tug towing a retired rusted hull to the boneyard",
    moment: "the last crossing, at dusk",
    feeling: "quiet companionship at an ending",
    mood: "quiet",
    setting: "Calm water at dusk; a small tug on the left tows a huge rusted hull riding low on the right; a sagging towline joins them; two wakes merge behind.",
    light: "low sun setting behind the tug, warm gold light from the left, long shadows to the right",
    focalPoint: "the sagging towline between the two boats",
    keyObject: "the towline",
    normPlacement: "sits on the bow railing of the towed hull, looking up the towline toward the tug",
    ...overrides
  };
}

/** Filled ellipse mask centred at (cx, cy) with radii (rx, ry), in pixels. */
export function ellipseMask(width: number, height: number, cx: number, cy: number, rx: number, ry: number): Mask {
  const m = emptyMask(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) m.data[y * width + x] = 1;
    }
  }
  return m;
}

export function rectMask(width: number, height: number, x0: number, y0: number, x1: number, y1: number): Mask {
  const m = emptyMask(width, height);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m.data[y * width + x] = 1;
  return m;
}

/**
 * RGB raster of an ink-outlined white blob (Norm-like) with two eye dots on
 * a coloured background. `eyes: false` draws the back view (no face).
 */
export function outlinedBlob(
  size: number,
  opts: { cx: number; cy: number; r: number; ry?: number; bg?: [number, number, number]; eyes?: boolean; eyeShift?: number }
): Rgb {
  const bg = opts.bg ?? [90, 140, 200];
  const data = new Uint8Array(size * size * 3);
  const line = Math.max(2, Math.round(opts.r * 0.08));
  const eyeR = Math.max(2, Math.round(opts.r * 0.13));
  const shift = opts.eyeShift ?? 0;
  const eyes = opts.eyes === false ? [] : [
    { x: opts.cx - opts.r * 0.35 + shift, y: opts.cy },
    { x: opts.cx + opts.r * 0.35 + shift, y: opts.cy }
  ];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const ry = opts.ry ?? opts.r;
      const d = Math.hypot(x - opts.cx, (y - opts.cy) * (opts.r / ry));
      let c = bg;
      if (d <= opts.r - line) c = [250, 248, 244];
      else if (d <= opts.r) c = [20, 20, 20];
      for (const e of eyes) if (Math.hypot(x - e.x, y - e.y) <= eyeR) c = [25, 20, 20];
      const o = (y * size + x) * 3;
      data[o] = c[0];
      data[o + 1] = c[1];
      data[o + 2] = c[2];
    }
  }
  return { width: size, height: size, data };
}
