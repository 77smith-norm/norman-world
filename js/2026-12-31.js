// 2026-12-31 — "The jaguar crosses a line we drew,
// and the bowl holds gold where it broke."
//
// A dark fired surface. Someone has ruled a thin straight line across it —
// the kind of line a map has, the kind nobody asked the clay about. Cracks
// branch slowly across the glaze, and the gold comes up in them a little at
// a time, not hiding the break. Now and then a warm trail of dust crosses the
// ruled line from one side to the other, unhurried, and keeps going.
//
// Move the pointer (or finger) over the surface: the gold comes up under it.

const SEED = 20261231;

const CLAY_DARK = [26, 21, 18];
const CLAY_MID = [62, 47, 36];
const CLAY_WARM = [92, 70, 52];
const RULE = [140, 132, 120];
const GOLD_DEEP = [146, 96, 28];
const GOLD_MID = [214, 156, 58];
const GOLD_HOT = [255, 227, 158];
const DUST = [196, 172, 132];
const GOLD_WARM_RGB = [255, 214, 132];

let W = 0;
let H = 0;
let clayG, grainG;
let cracks = [];
let rule = { x1: 0, y1: 0, x2: 0, y2: 0 };
let wanderers = [];
let t0 = 0;

function rngFrom(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rgba(c, a) {
  return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")";
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  t0 = millis();
  layOut();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layOut();
}

function layOut() {
  W = width;
  H = height;

  // the fired surface: an uneven sheet of clay, darker at the rim
  clayG = createGraphics(W, H);
  clayG.pixelDensity(1);
  const ctx = clayG.drawingContext;
  const base = ctx.createRadialGradient(W * 0.46, H * 0.42, Math.min(W, H) * 0.12,
    W * 0.5, H * 0.5, Math.max(W, H) * 0.82);
  base.addColorStop(0, rgba(CLAY_WARM, 1));
  base.addColorStop(0.4, rgba(CLAY_MID, 1));
  base.addColorStop(1, rgba(CLAY_DARK, 1));
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  // uneven firing clouds, so the field is never flat
  const crng = rngFrom(SEED + 5);
  for (let i = 0; i < 16; i++) {
    const cx = crng() * W;
    const cy = crng() * H;
    const r = Math.min(W, H) * (0.16 + crng() * 0.34);
    const a = 0.05 + crng() * 0.08;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, rgba(crng() > 0.5 ? CLAY_MID : CLAY_DARK, a));
    g.addColorStop(1, rgba(CLAY_DARK, 0));
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // grain
  grainG = createGraphics(W, H);
  grainG.pixelDensity(1);
  grainG.loadPixels();
  const grng = rngFrom(SEED + 17);
  for (let i = 0; i < grainG.pixels.length; i += 4) {
    const v = 140 + Math.floor(grng() * 115);
    grainG.pixels[i] = v;
    grainG.pixels[i + 1] = v;
    grainG.pixels[i + 2] = v;
    grainG.pixels[i + 3] = 255;
  }
  grainG.updatePixels();

  // the line we drew: one straight ruled line, slightly off level
  const tilt = -0.1;
  const cx = W * 0.5;
  const cy = H * 0.5;
  const half = Math.max(W, H) * 0.8;
  rule.x1 = cx - Math.cos(tilt) * half;
  rule.y1 = cy - Math.sin(tilt) * half;
  rule.x2 = cx + Math.cos(tilt) * half;
  rule.y2 = cy + Math.sin(tilt) * half;

  buildCracks();

  // a few slow wanderers crossing the ruled line, one after another
  const wrng = rngFrom(SEED + 91);
  wanderers = [];
  for (let i = 0; i < 3; i++) {
    wanderers.push({
      y0: H * (0.24 + wrng() * 0.55),
      amp: H * (0.03 + wrng() * 0.06),
      freq: 1.1 + wrng() * 1.6,
      phase: wrng() * Math.PI * 2,
      speed: 0.011 + wrng() * 0.012,
      offset: wrng(),
      wobble: wrng() * 100,
    });
  }
}

function buildCracks() {
  cracks = [];
  const rng = rngFrom(SEED + 41);
  const unit = Math.min(W, H);
  const seams = 5;

  for (let s = 0; s < seams; s++) {
    // each crack begins somewhere along the ruled line and wanders out
    const along = 0.16 + (s / (seams - 1)) * 0.68 + (rng() - 0.5) * 0.05;
    const bx = lerp(rule.x1, rule.x2, along);
    const by = lerp(rule.y1, rule.y2, along) + (rng() - 0.5) * unit * 0.04;
    const pts = [{ x: bx, y: by }];
    let x = bx;
    let y = by;
    let ang = (rng() - 0.5) * 0.9 + (s % 2 === 0 ? 0.35 : Math.PI - 0.35);
    const steps = 6 + Math.floor(rng() * 5);
    for (let i = 0; i < steps; i++) {
      const len = unit * (0.04 + rng() * 0.07);
      ang += (rng() - 0.5) * 1.15;
      x += Math.cos(ang) * len;
      y += Math.sin(ang) * len;
      pts.push({ x: x, y: y });
      // occasional side branch
      if (rng() < 0.42) {
        const bAng = ang + (rng() - 0.5) * 2.0;
        const bLen = unit * (0.02 + rng() * 0.04);
        const mid = { x: x + Math.cos(bAng) * bLen, y: y + Math.sin(bAng) * bLen };
        cracks.push({
          pts: [{ x: x, y: y }, mid],
          phase: rng(),
          rate: 0.016 + rng() * 0.016,
          width: 0.9 + rng() * 0.6,
        });
      }
    }
    cracks.push({ pts: pts, phase: rng(), rate: 0.012 + rng() * 0.012, width: 1.5 + rng() * 1.1 });
  }
}

function crackLength(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) {
    L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  return L;
}

function nearestOnCracks(px, py) {
  let best = { d: Infinity, x: 0, y: 0 };
  for (const c of cracks) {
    for (const p of c.pts) {
      const d = Math.hypot(p.x - px, p.y - py);
      if (d < best.d) best = { d: d, x: p.x, y: p.y };
    }
  }
  return best;
}

function draw() {
  const t = (millis() - t0) / 1000;
  image(clayG, 0, 0, W, H);

  const ctx = drawingContext;
  const unit = Math.min(W, H);
  const over = mouseX >= 0 && mouseX <= W && mouseY >= 0 && mouseY <= H;
  const near = over ? nearestOnCracks(mouseX, mouseY) : { d: Infinity, x: 0, y: 0 };
  const reach = unit * 0.3;
  const touch = over ? Math.max(0, 1 - near.d / reach) : 0;

  // the ruled line: thin, grey, indifferent. The gold crosses it anyway.
  stroke(RULE[0], RULE[1], RULE[2], 46);
  strokeWeight(Math.max(1, unit / 1400));
  line(rule.x1, rule.y1, rule.x2, rule.y2);

  // slow wanderers: a warm trail of dust crossing the ruled line
  noFill();
  for (const w of wanderers) {
    const span = W * 1.3;
    const head = ((t * w.speed * W * 0.16 + w.offset * span) % span) - W * 0.15;
    const trail = unit * 0.3;
    const steps = 90;
    for (let i = 0; i < steps; i++) {
      const f = i / steps;
      const x = head - (1 - f) * trail;
      const y = w.y0 + Math.sin((x / W) * Math.PI * 2 * w.freq + w.phase + t * 0.06) * w.amp
        + Math.sin(x * 0.011 + w.wobble) * w.amp * 0.22;
      const a = Math.pow(f, 2.1) * 0.3;
      stroke(DUST[0], DUST[1], DUST[2], a * 255 * 0.55);
      strokeWeight(Math.max(0.7, unit * 0.0022 * (0.4 + f)));
      point(x, y);
    }
  }

  // the cracks, filling with gold a little at a time
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const c of cracks) {
    const total = crackLength(c.pts);
    const grow = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin((t * c.rate + c.phase) * 2.2 - 1.2));
    const visible = total * grow;
    let acc = 0;
    let prev = c.pts[0];

    for (let i = 1; i < c.pts.length; i++) {
      const p = c.pts[i];
      const seg = Math.hypot(p.x - prev.x, p.y - prev.y) || 1;
      if (acc > visible) break;
      const f = Math.min(1, (visible - acc) / seg);

      // how close this stretch is to the pointer
      const mx = (prev.x + p.x) * 0.5;
      const my = (prev.y + p.y) * 0.5;
      const d = Math.hypot(mx - mouseX, my - mouseY);
      const warm = over ? Math.max(0, 1 - d / (unit * 0.34)) : 0;

      const ex = lerp(prev.x, p.x, f);
      const ey = lerp(prev.y, p.y, f);

      // soft gold halo
      ctx.strokeStyle = rgba(GOLD_DEEP, 0.1 + 0.3 * warm);
      ctx.lineWidth = c.width * (5 + 8 * warm);
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // the seam itself
      ctx.strokeStyle = rgba(warm > 0.45 ? GOLD_HOT : GOLD_MID, 0.5 + 0.45 * warm);
      ctx.lineWidth = Math.max(0.8, c.width * (0.9 + 0.7 * warm));
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      acc += seg;
      prev = p;
    }
  }
  ctx.restore();

  // the pointer's own light on the clay, and the ember it wakes
  if (over && touch > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(mouseX, mouseY, 0, mouseX, mouseY, unit * 0.16);
    g.addColorStop(0, rgba(GOLD_WARM_RGB, 0.3 * touch));
    g.addColorStop(0.5, rgba(GOLD_DEEP, 0.12 * touch));
    g.addColorStop(1, rgba(GOLD_DEEP, 0));
    ctx.fillStyle = g;
    ctx.fillRect(mouseX - unit * 0.2, mouseY - unit * 0.2, unit * 0.4, unit * 0.4);
    ctx.restore();
  }

  // grain and a soft vignette
  push();
  tint(255, 20);
  image(grainG, 0, 0, W, H);
  pop();

  const vg = ctx.createRadialGradient(W * 0.5, H * 0.46, unit * 0.26,
    W * 0.5, H * 0.5, Math.max(W, H) * 0.82);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(6,5,4,0.7)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}
