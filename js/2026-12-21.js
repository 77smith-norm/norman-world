// 2026-12-21 — "A mountain can be renamed with the stroke of a pen, but the
// people beneath it go on calling it the high one."
//
// One mountain in cold ink. A bright bureaucratic line is drawn along the
// crest from left to right, stamping clean survey-marks where a name should
// be. Underneath, the older warmer marks never quite leave: the stroke wakes
// them, and they glow in its wake. Let the pointer rest on the ridge to raise
// the old name there; tap to stamp your own mark on the slope.

const BG_TOP = [8, 11, 18];
const BG_BOT = [21, 28, 40];
const FAR = [27, 36, 51];
const MID = [19, 26, 39];
const NEAR = [10, 14, 22];
const RIM = [196, 208, 222];
const COLD = [214, 224, 236];
const WARM = [206, 164, 116];
const NIB = [255, 241, 206];

const OLD_N = 26;
const NEW_N = 22;
const SWEEP_PERIOD = 20000;
const SWEEP_DURATION = 9000;
const STAMP_FLASH = 2400;
const WAKE_DECAY = 2400;

const LAYERS = [
  { base: 0.80, amp: 0.20, amp2: 0.05, cx: 0.30, spread: 0.30, off: 120 },
  { base: 0.87, amp: 0.30, amp2: 0.06, cx: 0.68, spread: 0.26, off: 480 },
  { base: 0.98, amp: 0.46, amp2: 0.05, cx: 0.52, spread: 0.19, off: 900 },
];

let oldMarks = [];
let newMarks = [];
let tapMarks = [];
let stars = [];
let t0 = 0;
let pointerX = -9999;
let pointerY = -9999;
let pointerOn = false;

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mix(a, b, t) {
  t = constrain(t, 0, 1);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function ridgeY(l, x, now) {
  const nx = x / max(1, width);
  const peak = Math.exp(-Math.pow((nx - l.cx) / l.spread, 2));
  const n = noise(x * 0.0022 + l.off, l.off * 0.1 + now * 0.000012);
  const frac = l.base - l.amp * peak - l.amp2 * (n - 0.5) * 2;
  return frac * height;
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  noiseSeed(20261221);
  t0 = millis();
  buildMarks();
  buildStars();
}

function buildMarks() {
  const rng = mulberry32(20261221);
  oldMarks = [];
  for (let i = 0; i < OLD_N; i++) {
    const fx = 0.10 + (i / (OLD_N - 1)) * 0.80 + (rng() - 0.5) * 0.018;
    oldMarks.push({
      fx: fx,
      seed: rng() * 1000,
      strokes: 3 + Math.floor(rng() * 3),
      h: 11 + rng() * 15,
      wake: -99999,
    });
  }
  newMarks = [];
  for (let i = 0; i < NEW_N; i++) {
    const fx = 0.06 + (i / (NEW_N - 1)) * 0.88;
    newMarks.push({
      fx: fx,
      seed: rng() * 1000,
      size: 7 + rng() * 4,
      stamped: -99999,
      sweepId: -1,
    });
  }
  tapMarks = [];
}

function buildStars() {
  const rng = mulberry32(772026);
  stars = [];
  const n = Math.round((width * height) / 26000);
  for (let i = 0; i < n; i++) {
    stars.push({
      x: rng() * width,
      y: rng() * height * 0.55,
      r: 0.6 + rng() * 1.1,
      ph: rng() * Math.PI * 2,
      sp: 0.0004 + rng() * 0.0007,
    });
  }
}

function draw() {
  const now = millis() - t0;
  drawSky(now);
  drawStars(now);
  drawRidges(now);
  drawPenSweep(now);
  drawMarks(now);
  drawPointerNib(now);
}

function drawSky(now) {
  const bands = 44;
  noStroke();
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    const c = mix(BG_TOP, BG_BOT, t);
    fill(c[0], c[1], c[2]);
    rect(0, (i / bands) * height, width, height / bands + 1);
  }
  // faint haze behind the first crest
  const hy = height * 0.74;
  for (let k = 0; k < 4; k++) {
    const g = mix(BG_BOT, RIM, 0.06 + 0.02 * Math.sin(now * 0.0003 + k));
    fill(g[0], g[1], g[2], 26 - k * 5);
    ellipse(width * (0.36 + k * 0.14), hy, width * (0.55 + k * 0.12), height * 0.16);
  }
}

function drawStars(now) {
  noStroke();
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    const a = 26 + 46 * (0.5 + 0.5 * Math.sin(now * s.sp + s.ph));
    fill(RIM[0], RIM[1], RIM[2], a);
    circle(s.x, s.y, s.r * 1.8);
  }
}

function drawRidges(now) {
  const step = 5;
  for (let li = 0; li < LAYERS.length; li++) {
    const l = LAYERS[li];
    const col = li === 0 ? FAR : li === 1 ? MID : NEAR;
    fill(col[0], col[1], col[2], 255);
    noStroke();
    beginShape();
    vertex(0, height);
    for (let x = 0; x <= width + step; x += step) {
      vertex(x, ridgeY(l, x, now));
    }
    vertex(width, height);
    endShape(CLOSE);

    if (li === LAYERS.length - 1) {
      // rim light along the crest of the near mountain
      noFill();
      stroke(RIM[0], RIM[1], RIM[2], 46);
      strokeWeight(1.2);
      beginShape();
      for (let x = 0; x <= width + step; x += step) {
        vertex(x, ridgeY(l, x, now) + 1);
      }
      endShape();
    }
  }
}

function drawMarks(now) {
  for (let i = 0; i < oldMarks.length; i++) drawOldMark(oldMarks[i], now);
  for (let i = 0; i < newMarks.length; i++) drawNewMark(newMarks[i], now);
  for (let i = 0; i < tapMarks.length; i++) {
    const tm = tapMarks[i];
    if (now - tm.stamped > 7000) continue;
    drawNewMark(tm, now);
  }
}

function drawOldMark(m, now) {
  const x = m.fx * width;
  const y = ridgeY(LAYERS[2], x, now);
  const wake = max(0, 1 - (now - m.wake) / WAKE_DECAY);
  const breath = 0.5 + 0.5 * Math.sin(now * 0.0005 + m.seed);
  const a = 38 + 26 * breath + 150 * wake;
  const c = mix(WARM, NIB, wake * 0.45);
  stroke(c[0], c[1], c[2], a);
  strokeWeight(1.0 + wake * 0.9);
  noFill();
  for (let k = 0; k < m.strokes; k++) {
    const ox = (k - (m.strokes - 1) / 2) * 4.2 + Math.sin(m.seed + k * 1.3) * 1.8;
    const len = m.h * (0.66 + 0.34 * Math.sin(m.seed * 1.7 + k * 2.1));
    line(x + ox, y + 3, x + ox + Math.sin(m.seed + k) * 2.4, y - len);
  }
}

function drawNewMark(m, now) {
  const x = m.fx * width;
  const y = ridgeY(LAYERS[2], x, now) + 3;
  const flash = max(0, 1 - (now - m.stamped) / STAMP_FLASH);
  const a = 66 + 24 * Math.sin(now * 0.0004 + m.seed) + 156 * flash;
  const s = m.size;
  stroke(COLD[0], COLD[1], COLD[2], a);
  strokeWeight(1.1 + flash * 0.9);
  line(x, y, x, y - s * 2.0);
  line(x - s * 0.62, y - s * 1.35, x + s * 0.62, y - s * 1.35);
  noStroke();
  fill(COLD[0], COLD[1], COLD[2], a);
  triangle(x - s * 0.44, y - s * 2.0, x + s * 0.44, y - s * 2.0, x, y - s * 2.95);
}

function penState(now) {
  const cycle = now % SWEEP_PERIOD;
  const sweepId = Math.floor(now / SWEEP_PERIOD);
  if (cycle < SWEEP_DURATION) {
    const p = cycle / SWEEP_DURATION;
    return { x: -0.04 * width + p * 1.08 * width, a: 1, sweepId: sweepId };
  }
  if (cycle < SWEEP_DURATION + 1400) {
    return {
      x: 1.04 * width,
      a: 1 - (cycle - SWEEP_DURATION) / 1400,
      sweepId: sweepId,
    };
  }
  return { x: -9999, a: 0, sweepId: sweepId };
}

function drawPenSweep(now) {
  const pen = penState(now);
  if (pen.a <= 0.01) return;

  // the stroke follows the crest, a bright line laid over the older outline
  const trail = 300;
  const from = max(0, pen.x - trail);
  noFill();
  for (let x = from; x < min(pen.x, width); x += 6) {
    const d = (pen.x - x) / trail;
    const fade = Math.pow(1 - d, 1.6) * pen.a;
    const y = ridgeY(LAYERS[2], x, now) + 1;
    stroke(NIB[0], NIB[1], NIB[2], 210 * fade);
    strokeWeight(1.5 + 1.2 * (1 - d));
    const x2 = min(x + 6, pen.x);
    line(x, y, x2, ridgeY(LAYERS[2], x2, now) + 1);
  }

  if (pen.x > -60 && pen.x < width + 60) {
    const y = ridgeY(LAYERS[2], pen.x, now) + 1;
    noStroke();
    fill(NIB[0], NIB[1], NIB[2], 40 * pen.a);
    circle(pen.x, y, 26);
    fill(NIB[0], NIB[1], NIB[2], 230 * pen.a);
    circle(pen.x, y, 5);
    stroke(NIB[0], NIB[1], NIB[2], 150 * pen.a);
    strokeWeight(1.3);
    line(pen.x, y, pen.x, y + 18);
  }

  if (pen.a < 0.6) return;

  // the stroke names what it crosses, and wakes the older name nearby
  for (let i = 0; i < newMarks.length; i++) {
    const m = newMarks[i];
    const mx = m.fx * width;
    if (pen.x >= mx && m.sweepId !== pen.sweepId) {
      m.sweepId = pen.sweepId;
      m.stamped = now;
    }
  }
  for (let i = 0; i < oldMarks.length; i++) {
    const m = oldMarks[i];
    const mx = m.fx * width;
    if (pen.x > mx - 30 && pen.x < mx + 240) {
      m.wake = now;
    }
  }
}

function drawPointerNib(now) {
  if (!pointerOn) return;
  const r = 150;
  for (let i = 0; i < oldMarks.length; i++) {
    const m = oldMarks[i];
    const mx = m.fx * width;
    if (abs(mx - pointerX) < r && pointerY > height * 0.35) {
      m.wake = now;
    }
  }
  noFill();
  stroke(NIB[0], NIB[1], NIB[2], 40);
  strokeWeight(1);
  circle(pointerX, pointerY, 26);
  noStroke();
  fill(NIB[0], NIB[1], NIB[2], 120);
  circle(pointerX, pointerY, 3.5);
}

function stampAt(x) {
  const now = millis() - t0;
  tapMarks.push({
    fx: constrain(x / width, 0.02, 0.98),
    seed: Math.random() * 1000,
    size: 8 + Math.random() * 3,
    stamped: now,
    sweepId: -2,
  });
  if (tapMarks.length > 14) tapMarks.shift();
}

function mouseMoved() {
  pointerX = mouseX;
  pointerY = mouseY;
  pointerOn = true;
}

function mouseDragged() {
  pointerX = mouseX;
  pointerY = mouseY;
  pointerOn = true;
}

function mousePressed() {
  pointerX = mouseX;
  pointerY = mouseY;
  pointerOn = true;
  stampAt(mouseX);
}

function touchStarted() {
  pointerX = mouseX;
  pointerY = mouseY;
  pointerOn = true;
  stampAt(mouseX);
}

function touchMoved() {
  pointerX = mouseX;
  pointerY = mouseY;
  pointerOn = true;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  buildStars();
}
