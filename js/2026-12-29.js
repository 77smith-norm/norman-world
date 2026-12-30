// 2026-12-29 — "The five days that belong to no month are where the year rests;
// even a letter can hold a lighthouse."
//
// Sixteen columns, five rows: sixteen diffusion steps, five unnamed days.
// Each cell begins as a single printed letter, then loosens column by column
// into warm light, the way a typeface here is asked to draw what it never
// meant to. The lighthouse itself stays off-frame to the right — only its
// beam crosses the field, sweeping slowly, and every letter it finds is lit
// from within until the grid is nearly all light and almost no ink.
//
// Move the pointer to aim the beam. Tap to begin the sixteen steps again.

const TAU = Math.PI * 2;

const COLS = 16;            // one column per diffusion step
const ROWS = 5;             // the five days that belong to no month
const BASE_SEED = 20261229;

const RES_SECONDS = 28;     // the slow resolve, a step and a half of breath
const HOLD_SECONDS = 7;     // time to look at what is left
const AUTO_SPEED = 0.0052;  // beam sweep when nobody is steering
const BEAM_HALF = 0.34;     // soft half-angle of the sweep, radians
const POOL = "AEHILMNOPRSTVWXZ";

const BG_TOP = [8, 11, 24];
const BG_BOT = [19, 24, 44];
const INK = [146, 162, 198];
const WARM = [255, 208, 138];
const BEAM = [255, 236, 198];

let bgG, grainG;

let W = 0;
let H = 0;
let cell = 0;
let gridX = 0;
let gridY = 0;
let gridW = 0;
let gridH = 0;

let cycle = 0;
let cycleStart = 0;
let progress = 0;
let letters = [];
let marks = [];

let beamAng = -Math.PI * 0.62;
let lastMoveAt = -99999;

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smooth(x) {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

function beamX() {
  return W - Math.max(16, W * 0.035);
}

function beamY() {
  return H * 0.5;
}

function resetCycle() {
  cycle += 1;
  const rng = mulberry32(BASE_SEED + cycle * 7717);
  letters = [];
  marks = [];
  for (let i = 0; i < COLS * ROWS; i++) {
    letters.push({
      ch: POOL[Math.floor(rng() * POOL.length)],
      dx: (rng() - 0.5) * 0.09,
      dy: (rng() - 0.5) * 0.09,
      rot: (rng() - 0.5) * 0.12,
      halo: 0.85 + rng() * 0.35,
    });
    marks.push(rng());
  }
}

function paintBackground() {
  bgG = createGraphics(W, H);
  const g = bgG.drawingContext;
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, `rgb(${BG_TOP[0]},${BG_TOP[1]},${BG_TOP[2]})`);
  grad.addColorStop(1, `rgb(${BG_BOT[0]},${BG_BOT[1]},${BG_BOT[2]})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  // a few cold specks of starlight, held still
  const rng = mulberry32(2026122901);
  bgG.noStroke();
  for (let i = 0; i < 110; i++) {
    const x = rng() * W;
    const y = rng() * H;
    bgG.fill(210, 224, 255, 10 + rng() * 26);
    bgG.circle(x, y, 1 + rng() * 1.3);
  }
}

function paintGrain() {
  grainG = createGraphics(W, H);
  grainG.noStroke();
  const rng = mulberry32(2026122902);
  const n = Math.round(W * H * 0.004);
  for (let i = 0; i < n; i++) {
    grainG.fill(220, 232, 255, 4 + rng() * 12);
    grainG.rect(Math.floor(rng() * W), Math.floor(rng() * H), 1, 1);
  }
}

function layOut() {
  W = width;
  H = height;

  cell = Math.min((W * 0.74) / COLS, (H * 0.46) / ROWS, 96);
  gridW = cell * COLS;
  gridH = cell * ROWS;
  gridX = (W - gridW) * 0.5;
  gridY = (H - gridH) * 0.5;

  paintBackground();
  paintGrain();
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));

  resetCycle();
  cycleStart = millis();
  layOut();
  textFont("Helvetica Neue, Helvetica, Arial, sans-serif");
  textAlign(CENTER, CENTER);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layOut();
}

function notePointer() {
  lastMoveAt = millis();
}

function mouseMoved() {
  notePointer();
}

function mouseDragged() {
  notePointer();
}

function touchMoved() {
  notePointer();
}

function mousePressed() {
  cycleStart = millis();
  progress = 0;
  resetCycle();
  notePointer();
}

function touchStarted() {
  cycleStart = millis();
  progress = 0;
  resetCycle();
  notePointer();
}

function glow(x, y, r, rgb, a) {
  if (a <= 0.004 || r <= 0.5) return;
  const ctx = drawingContext;
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`);
  grad.addColorStop(0.45, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a * 0.36})`);
  grad.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function drawBeam(bx, by) {
  const ctx = drawingContext;
  const reach = Math.hypot(W, H) * 0.98;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let k = 0; k < 3; k++) {
    const half = BEAM_HALF * (1 - k * 0.42);
    const a1 = beamAng - half;
    const a2 = beamAng + half;
    const al = 0.085 * (1 - k * 0.34);
    const grad = ctx.createRadialGradient(bx, by, 0, bx, by, reach);
    grad.addColorStop(0, `rgba(${BEAM[0]},${BEAM[1]},${BEAM[2]},${al})`);
    grad.addColorStop(0.32, `rgba(${BEAM[0]},${BEAM[1]},${BEAM[2]},${al * 0.52})`);
    grad.addColorStop(1, `rgba(${BEAM[0]},${BEAM[1]},${BEAM[2]},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.arc(bx, by, reach, a1, a2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function draw() {
  const now = millis();
  const cycleMs = (RES_SECONDS + HOLD_SECONDS) * 1000;
  let elapsed = now - cycleStart;
  if (elapsed > cycleMs) {
    cycleStart = now;
    elapsed = 0;
    resetCycle();
  }
  progress = Math.max(0, Math.min(1, elapsed / 1000 / RES_SECONDS));

  const bx = beamX();
  const by = beamY();
  if (now - lastMoveAt < 4200 && typeof mouseX === "number") {
    const target = Math.atan2(mouseY - by, mouseX - bx);
    let d = target - beamAng;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    beamAng += d * 0.07;
  } else {
    beamAng += AUTO_SPEED;
  }

  image(bgG, 0, 0, W, H);
  drawBeam(bx, by);

  const step = progress * (COLS + 1);
  const ctx = drawingContext;

  // the resolution of each column: ink giving way to light
  for (let c = 0; c < COLS; c++) {
    const r = smooth((step - c) / 1.5);
    for (let j = 0; j < ROWS; j++) {
      const i = j * COLS + c;
      const m = letters[i];
      const cx = gridX + (c + 0.5) * cell;
      const cy = gridY + (j + 0.5) * cell;

      const ang = Math.atan2(cy - by, cx - bx);
      let d = ang - beamAng;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const focus = Math.exp(-(d * d) / (BEAM_HALF * BEAM_HALF * 0.9));
      const dist = Math.hypot(cx - bx, cy - by);
      const fall = 1 / (1 + dist / (W * 0.72));
      const illum = focus * fall;

      if (r > 0.01) {
        const a = r * (0.16 + 0.72 * illum) * m.halo * 0.9;
        const radius = cell * (0.42 + 0.36 * r + 0.22 * illum * r);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        glow(cx + m.dx * cell * 0.4, cy + m.dy * cell * 0.4, radius,
          illum > 0.35 ? BEAM : WARM, a);
        ctx.restore();
      }

      // the letter itself, never quite gone
      const inkA = (1 - 0.93 * r) * (0.82 + 0.18 * marks[i]);
      const warm = r * illum * 0.85;
      const lr = Math.round(INK[0] + (BEAM[0] - INK[0]) * warm);
      const lg = Math.round(INK[1] + (BEAM[1] - INK[1]) * warm);
      const lb = Math.round(INK[2] + (BEAM[2] - INK[2]) * warm);
      push();
      translate(cx + m.dx * cell, cy + m.dy * cell);
      rotate(m.rot);
      noStroke();
      fill(lr, lg, lb, 255 * inkA);
      textSize(cell * 0.44);
      text(m.ch, 0, 0);
      pop();
    }
  }

  // sixteen step ticks above the field, five silent marks at its left
  noStroke();
  for (let c = 0; c < COLS; c++) {
    const on = smooth((step - c) / 1.4);
    fill(255, 226, 176, 26 + 148 * on);
    rect(gridX + c * cell + cell * 0.36, gridY - cell * 0.30,
      cell * 0.26, 2 + 3 * on, 2);
  }
  for (let j = 0; j < ROWS; j++) {
    const on = smooth((progress * 5 - j) / 1.2);
    fill(255, 226, 176, 22 + 120 * on);
    rect(gridX - cell * 0.34, gridY + j * cell + cell * 0.42,
      3 + 4 * on, cell * 0.16, 2);
  }

  image(grainG, 0, 0, W, H);

  // vignette
  const vg = drawingContext.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.32,
    W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(2,3,8,0.62)");
  drawingContext.fillStyle = vg;
  drawingContext.fillRect(0, 0, W, H);
}
