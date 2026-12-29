// 2026-12-28 — "Declared too dangerous to keep, it was lost; for thirty-eight
// years we knew it only by its shadow."
//
// A fanfold listing lies in a dark archive: thirty-eight rows, one for every
// lost year. They return slowly, row by row, left to right, like an eye
// travelling back over a page it has never been allowed to read. A lamp
// wanders the shelf and develops whatever it touches into warm amber ink.
// Behind the page, a soft shadow of the whole sheet hangs on the wall — the
// only copy anyone had for thirty-eight years, and it never quite goes away.
//
// Move the pointer to steer the lamp. Tap to turn it up.

const TAU = Math.PI * 2;

const ROWS = 38;              // one row per lost year
const SEED = 20261228;
const REVEAL_SECONDS = 50;    // a slow return: a little over a second a year
const HOLD_SECONDS = 9;

const BG_TOP = [13, 15, 21];
const BG_BOT = [26, 27, 35];
const GLYPH = [255, 232, 190];
const SHADOW_RGB = '4,5,10';

let bgG, vignetteG, shadowG, sheetG, revealG, glowG;

let W = 0;
let H = 0;
let t0 = 0;

let sheet = { x: 0, y: 0, w: 0, h: 0, rot: 0 };
let sheetMarginY = 0;
let rowH = 10;

let cycle = 0;
let cycleStartTs = 0;
let doneAt = 0;
let seedNow = SEED;

let progress = 0;             // 0..1 across the rows
let rowLag = [];

let lampX = 0;
let lampY = 0;
let lampBoost = 0;
let pointerOn = false;
let lastPointerAt = -999;

let motes = [];

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

function layOut() {
  W = width;
  H = height;

  sheet.w = Math.min(W * 0.62, H * 0.58, 620);
  sheet.h = sheet.w * 1.3;
  if (sheet.h > H * 0.84) {
    sheet.h = H * 0.84;
    sheet.w = sheet.h / 1.3;
  }
  sheet.x = W * 0.5 - sheet.w * 0.5;
  sheet.y = H * 0.5 - sheet.h * 0.5;
  sheet.rot = -0.028;

  buildBackground();
  buildVignette();
  buildGlow();
  buildShadow();
  buildSheet(seedNow);
  buildRevealBuffer();

  if (!motes.length) {
    const rng = mulberry32(SEED ^ 0x77);
    for (let i = 0; i < 70; i++) {
      motes.push({
        x: rng() * W,
        y: rng() * H,
        vx: (rng() - 0.5) * 8,
        vy: -(4 + rng() * 7),
        r: 1 + rng() * 1.8,
        a: 0.10 + rng() * 0.28,
        ph: rng() * TAU,
      });
    }
  }

  if (!lampX) {
    lampX = W * 0.5;
    lampY = H * 0.44;
  }
}

function buildBackground() {
  bgG = createGraphics(W, H);
  const g = bgG.drawingContext;
  const lin = g.createLinearGradient(0, 0, 0, H);
  lin.addColorStop(0, `rgb(${BG_TOP[0]},${BG_TOP[1]},${BG_TOP[2]})`);
  lin.addColorStop(1, `rgb(${BG_BOT[0]},${BG_BOT[1]},${BG_BOT[2]})`);
  g.fillStyle = lin;
  g.fillRect(0, 0, W, H);

  // wall grain
  const rng = mulberry32(SEED ^ 0x51ed);
  bgG.noStroke();
  for (let i = 0; i < 2400; i++) {
    bgG.fill(250, 244, 232, 3 + rng() * 6);
    bgG.circle(rng() * W, rng() * H, 1 + rng() * 2);
  }

  // a faint shelf line behind the page
  g.strokeStyle = 'rgba(0,0,0,0.20)';
  g.lineWidth = Math.max(2, H * 0.004);
  g.beginPath();
  g.moveTo(0, sheet.y + sheet.h * 1.06);
  g.lineTo(W, sheet.y + sheet.h * 1.06);
  g.stroke();
}

function buildVignette() {
  vignetteG = createGraphics(W, H);
  const g = vignetteG.drawingContext;
  const cx = W / 2;
  const cy = H / 2;
  const rg = g.createRadialGradient(cx, cy, Math.min(W, H) * 0.28, cx, cy, Math.max(W, H) * 0.8);
  rg.addColorStop(0, 'rgba(0,0,0,0)');
  rg.addColorStop(0.68, 'rgba(0,0,0,0.26)');
  rg.addColorStop(1, 'rgba(0,0,0,0.74)');
  g.fillStyle = rg;
  g.fillRect(0, 0, W, H);
}

function buildGlow() {
  glowG = createGraphics(256, 256);
  const g = glowG.drawingContext;
  const rg = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  rg.addColorStop(0, 'rgba(255,224,168,0.60)');
  rg.addColorStop(0.4, 'rgba(255,206,140,0.26)');
  rg.addColorStop(1, 'rgba(255,190,120,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 256, 256);
}

function buildShadow() {
  const sw = sheet.w * 1.55;
  const sh = sheet.h * 1.55;
  shadowG = createGraphics(sw, sh);
  const g = shadowG.drawingContext;
  const cx = sw / 2;
  const cy = sh / 2;

  // soft silhouette: stacked expanding sheets, each fainter
  for (let k = 0; k < 26; k++) {
    const t = k / 25;
    const w = sheet.w * (0.94 + 0.42 * t);
    const h = sheet.h * (0.94 + 0.42 * t);
    const a = 0.035 * (1 - t) + 0.006;
    g.fillStyle = `rgba(${SHADOW_RGB},${a.toFixed(4)})`;
    roundRectPath(g, cx - w / 2, cy - h / 2, w, h, Math.min(w, h) * 0.03);
    g.fill();
  }
}

function buildSheet(seed) {
  seedNow = seed;
  if (sheetG) sheetG.remove();
  sheetG = createGraphics(sheet.w, sheet.h);

  const rng = mulberry32(seedNow);
  const mx = sheet.w * 0.06;
  const my = sheet.h * 0.035;
  sheetMarginY = my;
  const usableH = sheet.h - my * 2;
  rowH = usableH / ROWS;
  const adv = rowH * 0.98;
  const cols = Math.floor((sheet.w - mx * 2) / adv);

  rowLag = [];
  for (let r = 0; r < ROWS; r++) rowLag.push(rng() * 0.9);

  sheetG.noFill();
  sheetG.strokeCap(ROUND);

  for (let r = 0; r < ROWS; r++) {
    const top = my + r * rowH;

    // fanfold perforation
    if (r > 0 && r % 6 === 0) {
      sheetG.stroke(255, 238, 208, 24);
      sheetG.strokeWeight(Math.max(0.8, rowH * 0.04));
      for (let x = mx * 0.5; x < sheet.w - mx * 0.4; x += rowH * 0.55) {
        sheetG.line(x, top, x + rowH * 0.24, top);
      }
    }

    const gh = rowH * 0.52;
    const gy0 = top + rowH * 0.26;

    for (let c = 0; c < cols; c++) {
      if (rng() < 0.1) continue; // word gap
      const gx = mx + c * adv;
      const gh2 = gh * (0.55 + rng() * 0.45);
      const gy = gy0 + (gh - gh2) * 0.5;
      sheetG.stroke(GLYPH[0], GLYPH[1], GLYPH[2], 255 - Math.floor(rng() * 40));
      sheetG.strokeWeight(rowH * (0.055 + rng() * 0.045));

      const gw = adv * 0.55;
      const x0 = gx;
      const x1 = gx + gw;
      const y0 = gy;
      const y1 = gy + gh2;
      const ym = (y0 + y1) / 2;
      const type = Math.floor(rng() * 6);
      if (type === 0) {
        sheetG.line(x0 + gw / 2, y0, x0 + gw / 2, y1);
      } else if (type === 1) {
        sheetG.line(x0, ym, x1, y1 - gh2 * rng() * 0.4);
      } else if (type === 2) {
        sheetG.line(x0, y0 + gh2 * 0.22, x1, y0 + gh2 * 0.22);
        sheetG.line(x0, y1 - gh2 * 0.22, x1, y1 - gh2 * 0.22);
      } else if (type === 3) {
        sheetG.line(x0, y1, x1, y0);
      } else if (type === 4) {
        sheetG.line(x0, y0, x0, y1);
        sheetG.line(x0, y1, x1, y1);
      } else {
        sheetG.line(x0, y0, x0, y1);
        sheetG.line(x0, y0, x1, y0);
        sheetG.line(x0, y1, x1, y1);
      }
    }
  }
}

function buildRevealBuffer() {
  if (revealG) revealG.remove();
  const d = Math.ceil(Math.min(W, H) * 0.72);
  revealG = createGraphics(d, d);
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent('sketch-container');
  c.style('touch-action', 'pan-y');
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));

  t0 = millis();
  cycleStartTs = 0;
  progress = 0;
  doneAt = 0;
  seedNow = SEED;

  layOut();
}

function startNextCycle(ts) {
  cycle += 1;
  cycleStartTs = ts;
  doneAt = 0;
  progress = 0;
  seedNow = SEED + cycle * 7919;
  buildSheet(seedNow);
}

function draw() {
  const ts = (millis() - t0) / 1000;
  const dt = Math.min(0.05, deltaTime / 1000);

  progress = constrain((ts - cycleStartTs) / REVEAL_SECONDS, 0, 1);
  if (progress >= 1) {
    if (!doneAt) doneAt = ts;
    if (ts - doneAt > HOLD_SECONDS) startNextCycle(ts);
  }

  const cx = sheet.x + sheet.w * 0.5;
  const cy = sheet.y + sheet.h * 0.5;

  // the lamp wanders unless a hand is guiding it
  let tx, ty;
  if (pointerOn && ts - lastPointerAt < 6) {
    tx = mouseX;
    ty = mouseY;
  } else {
    tx = cx + sheet.w * (0.42 * Math.sin(ts * 0.13) + 0.15 * Math.sin(ts * 0.31 + 1.3));
    ty = cy + sheet.h * (0.30 * Math.sin(ts * 0.107 + 0.8) + 0.11 * Math.sin(ts * 0.23));
  }
  lampX = lerp(lampX, tx, 0.035 + dt * 0.4);
  lampY = lerp(lampY, ty, 0.035 + dt * 0.4);
  lampBoost = Math.max(0, lampBoost - dt / 2.2);

  const R = Math.min(W, H) * 0.2 * (1 + 0.06 * Math.sin(ts * 0.7)) * (1 + 0.55 * lampBoost);

  image(bgG, 0, 0);

  // the shadow: cast away from the lamp, and thinned by what is recovered
  const sdx = (cx - lampX) * 0.1;
  const sdy = (cy - lampY) * 0.12;
  push();
  translate(cx + sdx, cy + sdy);
  rotate(sheet.rot * 0.8);
  scale(1 + 0.02 * Math.sin(ts * 0.4));
  tint(255, 255 * (1 - 0.34 * progress));
  image(shadowG, -shadowG.width / 2, -shadowG.height / 2);
  pop();
  noTint();

  // the page itself, barely there in the dark
  push();
  translate(sheet.x, sheet.y);
  rotate(sheet.rot);
  tint(255, 26);
  image(sheetG, 0, 0);
  noTint();

  // recovered years: a ragged wipe, row by row, left to right
  const years = progress * (ROWS + 1);
  const ctx = drawingContext;
  ctx.save();
  ctx.beginPath();
  let tip = null;
  for (let r = 0; r < ROWS; r++) {
    const f = constrain(years - r - rowLag[r], 0, 1);
    if (f <= 0) continue;
    const yTop = sheetMarginY + r * rowH;
    ctx.rect(0, yTop, sheet.w * f, rowH);
    if (f < 1) tip = { x: sheet.w * f, y: yTop + rowH * 0.5 };
  }
  ctx.clip();
  tint(255, 190);
  image(sheetG, 0, 0);
  noTint();
  ctx.restore();

  if (tip) {
    const flick = 0.6 + 0.4 * Math.sin(ts * 5.3);
    noStroke();
    fill(255, 222, 168, 56 * flick);
    circle(tip.x, tip.y, rowH * 3.4);
    fill(255, 240, 210, 165 * flick);
    circle(tip.x, tip.y, Math.max(1.2, rowH * 0.34));
  }
  pop();

  // the lamp develops whatever it touches, recovered or not
  const d = revealG.width;
  revealG.clear();
  revealG.push();
  revealG.translate(sheet.x - (lampX - d / 2), sheet.y - (lampY - d / 2));
  revealG.rotate(sheet.rot);
  revealG.image(sheetG, 0, 0);
  revealG.pop();

  const rg = revealG.drawingContext;
  rg.globalCompositeOperation = 'destination-in';
  const grad = rg.createRadialGradient(d / 2, d / 2, 0, d / 2, d / 2, R);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.92)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  rg.fillStyle = grad;
  rg.fillRect(0, 0, d, d);
  rg.globalCompositeOperation = 'source-over';

  push();
  blendMode(SCREEN);
  tint(255, 235);
  image(revealG, lampX - d / 2, lampY - d / 2);
  noTint();
  const gr = R * 3.2;
  image(glowG, lampX - gr / 2, lampY - gr / 2, gr, gr);
  pop();

  // dust in the light
  noStroke();
  for (const m of motes) {
    m.x += (m.vx + Math.sin(ts * 0.4 + m.ph) * 4) * dt;
    m.y += m.vy * dt;
    if (m.x < -20) m.x = W + 20;
    if (m.x > W + 20) m.x = -20;
    if (m.y < -20) m.y = H + 20;
    if (m.y > H + 20) m.y = -20;
    const dist = Math.hypot(m.x - lampX, m.y - lampY);
    const a = Math.max(0, 1 - dist / R) * m.a;
    if (a <= 0.004) continue;
    fill(255, 226, 180, 255 * a);
    circle(m.x, m.y, m.r);
  }

  image(vignetteG, 0, 0);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layOut();
}

function mouseMoved() {
  pointerOn = true;
  lastPointerAt = (millis() - t0) / 1000;
}

function touchMoved() {
  pointerOn = true;
  lastPointerAt = (millis() - t0) / 1000;
}

function mousePressed() {
  lampBoost = Math.min(1.2, lampBoost + 0.9);
  pointerOn = true;
  lastPointerAt = (millis() - t0) / 1000;
}

function touchStarted() {
  lampBoost = Math.min(1.2, lampBoost + 0.9);
  pointerOn = true;
  lastPointerAt = (millis() - t0) / 1000;
}
