// 2026-12-15 — "Some doors open only by closing: the practiced fall, the
// shuttered hospital, the teacher's own phone laid down first."
//
// A quiet wall of small doors. One by one they dim and shut, and the instant
// each one closes, a doorway of light opens in the dark above it and stays.
// Move the pointer to warm the nearest slot; click to close the rest yourself
// and watch the colonnade come up.

const COUNT = 13;
const CLOSE_MS = 1700;
const STAGGER_MS = 760;
const FIRST_DELAY = 1200;
const RING_MS = 3000;
const DOOR_RISE_MS = 900;

const BG = [11, 13, 18];
const SLATE = [60, 66, 80];
const WARM = [232, 187, 130];
const PALE = [242, 228, 203];

let cubbies = [];
let clicks = [];
let motes = [];
let t0 = 0;
let pointerX = -9999;
let pointerActive = false;
let span = 0;
let baseBottom = 0;

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "manipulation");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));

  // the one who goes first, then the room outward from it
  const mid = (COUNT - 1) / 2;
  const order = [];
  for (let i = 0; i < COUNT; i++) order.push(i);
  order.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b);

  const rng = mulberry32(20261215);
  cubbies = [];
  for (let i = 0; i < COUNT; i++) {
    const k = order.indexOf(i);
    cubbies.push({
      i,
      x: 0,
      top: 0,
      w: 10,
      h: 10,
      closeStart: FIRST_DELAY + k * STAGGER_MS,
      phase: rng() * Math.PI * 2,
      glint: 0.82 + rng() * 0.18,
    });
  }

  motes = [];
  for (let i = 0; i < 70; i++) {
    motes.push({
      x: rng(),
      y: rng(),
      speed: 0.004 + rng() * 0.009,
      sway: rng() * Math.PI * 2,
      size: 1 + rng() * 2.2,
      alpha: 12 + rng() * 26,
    });
  }

  t0 = millis();
  layout();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layout();
  pointerX = constrain(pointerX, 0, width);
}

function layout() {
  span = width * 0.84;
  const x0 = (width - span) / 2;
  const spacing = COUNT > 1 ? span / (COUNT - 1) : 0;
  const cw = max(10, min(spacing * 0.52, height * 0.062));
  const ch = cw * 1.62;
  baseBottom = height * 0.8;
  for (const c of cubbies) {
    c.x = x0 + c.i * spacing;
    c.w = cw;
    c.h = ch;
    c.top = baseBottom - ch;
  }
}

function draw() {
  background(BG[0], BG[1], BG[2]);
  const el = millis() - t0;

  drawAmbient();
  drawCubbies(el);
  drawRings(el);
  drawDoors(el);
  drawMotes(el);
  drawVignette();
}

function drawAmbient() {
  noStroke();
  for (let i = 6; i >= 1; i--) {
    const p = i / 6;
    fill(30 + 8 * (1 - p), 34 + 6 * (1 - p), 44 + 4 * (1 - p), 5 + 5 * (1 - p));
    ellipse(width / 2, baseBottom, width * (0.4 + 0.5 * p), height * (0.18 + 0.24 * p));
  }
}

function warmthAt(c) {
  if (!pointerActive) return 0;
  const spacing = COUNT > 1 ? span / (COUNT - 1) : span;
  const d = abs(pointerX - c.x);
  const w = max(0, 1 - d / (spacing * 1.25));
  return w * w;
}

function drawCubbies(el) {
  for (const c of cubbies) {
    const raw = constrain((el - c.closeStart) / CLOSE_MS, 0, 1);
    const p = easeInOut(raw);
    const warm = warmthAt(c);

    const breath = 0.86 + 0.14 * sin(el * 0.0011 + c.phase);
    const lit = (0.7 + 0.3 * warm) * breath * c.glint;

    // the open interior: a dim slate room holding a little light
    const ir = 34 + 40 * lit + 46 * warm;
    const ig = 38 + 34 * lit + 30 * warm;
    const ib = 48 + 18 * lit + 12 * warm;

    noStroke();
    fill(ir, ig, ib);
    rect(c.x - c.w / 2, c.top, c.w, c.h, 3);

    // soft light pooling at the bottom of an open slot
    if (raw < 1) {
      fill(PALE[0], PALE[1], PALE[2], 16 * lit + 30 * warm);
      ellipse(c.x, c.top + c.h * 0.82, c.w * 0.82, c.h * 0.5);
    }

    // a shutter coming down from the top edge
    if (raw > 0) {
      const seal = c.top + c.h * p;
      noStroke();
      fill(15, 17, 23, 255 * min(1, raw * 1.35));
      rect(c.x - c.w / 2, c.top, c.w, max(0, seal - c.top), 3);

      if (raw < 1) {
        stroke(PALE[0], PALE[1], PALE[2], 130 * (1 - raw * 0.45));
        strokeWeight(1.3);
        line(c.x - c.w / 2 + 3, seal, c.x + c.w / 2 - 3, seal);
      }
    }

    // the seam flashes as it meets the sill
    const age = el - (c.closeStart + CLOSE_MS);
    if (age >= 0 && age < 460) {
      const f = 1 - age / 460;
      noStroke();
      fill(WARM[0], WARM[1], WARM[2], 90 * f * f);
      ellipse(c.x, c.top + c.h, c.w * 1.15, c.h * 0.36);
    }

    // outline
    noFill();
    stroke(86 + 18 * lit + 30 * warm, 92 + 16 * lit + 26 * warm, 106 + 12 * lit + 20 * warm, 60 + 70 * lit + 50 * warm);
    strokeWeight(1);
    rect(c.x - c.w / 2, c.top, c.w, c.h, 3);
  }
}

function drawRings(el) {
  const maxR = max(width, height) * 0.6;
  drawingContext.save();
  drawingContext.beginPath();
  drawingContext.rect(0, 0, width, baseBottom - cubbies[0].h * 0.35);
  drawingContext.clip();

  for (const c of cubbies) {
    const age = el - (c.closeStart + CLOSE_MS);
    if (age < 0 || age > RING_MS) continue;
    const p = age / RING_MS;
    const rad = maxR * easeOutCubic(p) * 0.62;
    const a = (1 - p) * (1 - p) * 105;
    noFill();
    stroke(WARM[0], WARM[1], WARM[2], a);
    strokeWeight(1.2);
    circle(c.x, c.top + 4, rad * 2);
    noFill();
    stroke(PALE[0], PALE[1], PALE[2], a * 0.45);
    strokeWeight(0.8);
    circle(c.x, c.top + 4, rad * 1.55);
  }

  for (const r of clicks) {
    const age = el - r.born;
    if (age < 0 || age > RING_MS) continue;
    const p = age / RING_MS;
    const rad = maxR * easeOutCubic(p) * 0.5;
    noFill();
    stroke(PALE[0], PALE[1], PALE[2], (1 - p) * (1 - p) * 95);
    strokeWeight(1);
    circle(r.x, r.y, rad * 2);
  }

  drawingContext.restore();
}

function drawDoors(el) {
  for (const c of cubbies) {
    const age = el - (c.closeStart + CLOSE_MS);
    if (age < 0) continue;

    const warm = warmthAt(c);
    const rise = easeOutCubic(constrain(age / DOOR_RISE_MS, 0, 1));
    const breathe = 0.72 + 0.28 * sin(el * 0.0005 + c.phase);
    const settle = 0.62 + 0.38 * exp(-age / 7000);
    const a = rise * breathe * settle * (0.78 + warm * 0.55);

    const dw = c.w * 1.12;
    const dh = c.h * 1.72 * rise;
    const base = c.top - 2;

    noStroke();
    for (let g = 3; g >= 1; g--) {
      fill(WARM[0], WARM[1], WARM[2], (5 + 4 * g) * a);
      ellipse(c.x, base - dh * 0.5, dw * (1.3 + g * 0.9), dh * (0.9 + g * 0.32));
    }

    // the arched outer frame of light
    fill(PALE[0], PALE[1], PALE[2], 40 * a);
    rect(c.x - dw / 2, base - dh, dw, dh, dw * 0.5, dw * 0.5, 2, 2);

    // the brighter inner pane
    const iw = dw * 0.46;
    fill(PALE[0] + 6, PALE[1] + 8, PALE[2] + 6, 66 * a);
    rect(c.x - iw / 2, base - dh * 0.94, iw, dh * 0.94, iw * 0.5, iw * 0.5, 2, 2);

    noFill();
    stroke(WARM[0], WARM[1], WARM[2], 120 * a);
    strokeWeight(1);
    rect(c.x - dw / 2, base - dh, dw, dh, dw * 0.5, dw * 0.5, 2, 2);
  }
}

function drawMotes(el) {
  noStroke();
  for (const m of motes) {
    const y = (((m.y - el * 0.001 * m.speed) % 1) + 1) % 1;
    const x = m.x + sin(el * 0.0004 + m.sway) * 0.012;
    const px = x * width;
    const py = (0.16 + y * 0.63) * height;

    let boost = 0;
    for (const c of cubbies) {
      const age = el - (c.closeStart + CLOSE_MS);
      if (age < 0) continue;
      const d = abs(px - c.x);
      const reach = c.w * 1.5;
      if (d < reach) boost = max(boost, 1 - d / reach);
    }

    fill(PALE[0], PALE[1], PALE[2], m.alpha + boost * 74);
    circle(px, py, m.size);
  }
}

function drawVignette() {
  noStroke();
  const g = drawingContext.createRadialGradient(
    width / 2,
    baseBottom - height * 0.1,
    min(width, height) * 0.18,
    width / 2,
    height * 0.55,
    max(width, height) * 0.82
  );
  g.addColorStop(0, "rgba(8,10,14,0)");
  g.addColorStop(1, "rgba(4,6,9,0.9)");
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, 0, width, height);
}

function closeTheRest() {
  const el = millis() - t0;
  const open = cubbies.filter((c) => el < c.closeStart);
  open.sort((a, b) => abs(a.x - pointerX) - abs(b.x - pointerX));
  let k = 0;
  for (const c of open) {
    c.closeStart = el + 80 + k * 240;
    k++;
  }
  clicks.push({ x: pointerX, y: baseBottom - cubbies[0].h * 0.3, born: el });
  if (clicks.length > 10) clicks.shift();
}

function mouseMoved() {
  pointerActive = true;
  pointerX = mouseX;
}

function mouseDragged() {
  pointerActive = true;
  pointerX = mouseX;
}

function mousePressed() {
  pointerActive = true;
  pointerX = mouseX;
  closeTheRest();
}

function touchStarted() {
  pointerActive = true;
  pointerX = mouseX;
  closeTheRest();
}

function touchMoved() {
  pointerX = mouseX;
}

function mouseReleased() {}

function touchEnded() {}
