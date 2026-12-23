// 2026-12-22 — "She mapped a world she would never walk, reading the buried
// layers of the moon from nothing but its light."
//
// A full moon drawn only in contour: nested wobbly rings where the craters
// would be, as if depth could be read from the surface. A slow terminator
// slides across the disc, and a thin survey arc follows the light.
// Move the pointer over the disc to read the buried layers beneath it; tap
// to drop a new crater that blooms outward and settles into the map.

const BG = [9, 12, 20];
const BG_LOW = [17, 22, 34];
const DISC = [214, 214, 204];
const DISC_DIM = [86, 94, 110];
const LINE = [132, 140, 158];
const LINE_DEEP = [58, 66, 84];
const VISOR = [248, 234, 196];
const STAR = [150, 160, 180];

const CRATER_N = 26;
const RING_PER = 5200;

let craters = [];
let stars = [];
let taps = [];
let t0 = 0;
let px = -9999;
let py = -9999;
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

function smoothstep(a, b, x) {
  x = constrain((x - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
}

function discGeometry() {
  const r = Math.min(width, height) * 0.3;
  return { cx: width * 0.5, cy: height * 0.44, r: r };
}

function buildStars() {
  const rng = mulberry32(20261222);
  stars = [];
  for (let i = 0; i < 90; i++) {
    stars.push({
      x: rng(),
      y: rng(),
      s: 0.6 + rng() * 1.4,
      tw: rng() * 6.28,
    });
  }
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));

  const rng = mulberry32(20261222);
  t0 = millis();

  craters = [];
  for (let i = 0; i < CRATER_N; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * 0.78;
    craters.push({
      x: Math.cos(ang) * dist,
      y: Math.sin(ang) * dist,
      r: 0.05 + rng() * 0.12,
      squash: 0.82 + rng() * 0.36,
      ph: rng() * 6.28,
      rings: 2 + Math.floor(rng() * 4),
      born: 0,
    });
  }

  buildStars();
}

function drawHalo(g) {
  noStroke();
  for (let i = 5; i > 0; i--) {
    const k = i / 5;
    fill(214, 214, 204, 3 + 4 * (1 - k));
    circle(g.cx, g.cy, g.r * 2 * (1 + k * 0.22));
  }
}

function drawStars() {
  const t = (millis() - t0) / 1000;
  noStroke();
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    if (!s.s) continue;
    const a = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(s.tw + t * 0.6));
    fill(STAR[0], STAR[1], STAR[2], a * 255);
    circle(s.x * width, s.y * height, s.s);
  }
}

function drawDisc(g) {
  const t = (millis() - t0) / 1000;
  noStroke();
  fill(DISC[0], DISC[1], DISC[2], 22);
  circle(g.cx, g.cy, g.r * 2);

  strokeWeight(1.2);
  noFill();
  stroke(LINE[0], LINE[1], LINE[2], 150);
  circle(g.cx, g.cy, g.r * 2);

  // faint survey arcs across the disc
  stroke(LINE_DEEP[0], LINE_DEEP[1], LINE_DEEP[2], 120);
  strokeWeight(0.8);
  for (let i = -3; i <= 3; i++) {
    const yy = g.cy + (i / 4) * g.r;
    const half = Math.sqrt(Math.max(0, g.r * g.r - (yy - g.cy) * (yy - g.cy)));
    line(g.cx - half, yy, g.cx + half, yy);
  }
  for (let i = -2; i <= 2; i++) {
    const xx = g.cx + (i / 3) * g.r;
    const half = Math.sqrt(Math.max(0, g.r * g.r - (xx - g.cx) * (xx - g.cx)));
    line(xx, g.cy - half, xx, g.cy + half);
  }
}

function drawCraters(g) {
  const t = (millis() - t0) / 1000;
  for (let i = 0; i < craters.length; i++) {
    const c = craters[i];
    const pulse = 0.5 + 0.5 * Math.sin(t * 0.5 + c.ph);
    for (let k = 0; k < c.rings; k++) {
      const rr = c.r * (1 - k * 0.18);
      const a = 26 + 40 * pulse * (1 - k / (c.rings + 1));
      stroke(LINE[0], LINE[1], LINE[2], a);
      strokeWeight(0.9);
      noFill();
      beginShape();
      for (let s = 0; s <= 26; s++) {
        const ang = (s / 26) * Math.PI * 2;
        const rad = rr * (1 + 0.14 * Math.sin(ang * 3 + c.ph + k) + 0.07 * Math.sin(ang * 5 - c.ph));
        const vx = g.cx + (c.x + Math.cos(ang) * rad * (c.squash || 1)) * g.r;
        const vy = g.cy + (c.y + Math.sin(ang) * rad * 1.1) * g.r;
        vertex(vx, vy);
      }
      endShape(CLOSE);
    }
  }
}

function drawTerminator(g) {
  const t = (millis() - t0) / 1000;
  const phase = (t % 22) / 22;
  const x = g.cx - g.r + g.r * 2 * phase;
  noStroke();
  drawingContext.save();
  drawingContext.beginPath();
  drawingContext.arc(g.cx, g.cy, g.r, 0, Math.PI * 2);
  drawingContext.clip();
  const half = g.r * 0.32;
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    const u = i / (steps - 1);
    const ox = (u - 0.5) * 2 * half;
    const a = 44 * (1 - u);
    fill(0, 0, 0, a);
    rect(x + ox, g.cy - g.r, (2 * half) / steps + 1, g.r * 2);
  }
  drawingContext.restore();
}

function drawVisor(g) {
  const t = (millis() - t0) / 1000;
  const a = t * 0.14;
  const x1 = g.cx + Math.cos(a) * g.r * 1.18;
  const y1 = g.cy + Math.sin(a) * g.r * 1.18;
  const x2 = g.cx - Math.cos(a) * g.r * 1.18;
  const y2 = g.cy - Math.sin(a) * g.r * 1.18;
  stroke(VISOR[0], VISOR[1], VISOR[2], 90);
  strokeWeight(1);
  line(x1, y1, x2, y2);
  noStroke();
  fill(VISOR[0], VISOR[1], VISOR[2], 190);
  circle(x1, y1, 5);
  drawingContext.save();
  drawingContext.beginPath();
  drawingContext.arc(g.cx, g.cy, g.r, 0, Math.PI * 2);
  drawingContext.clip();
  fill(VISOR[0], VISOR[1], VISOR[2], 20);
  circle(g.cx, g.cy, g.r * 2);
  drawingContext.restore();
}

function drawTaps(g) {
  const now = millis();
  for (let i = taps.length - 1; i >= 0; i--) {
    const tp = taps[i];
    const age = (now - tp.at) / 1000;
    if (age > 4) {
      taps.splice(i, 1);
      continue;
    }
    const grow = smoothstep(0, 0.7, age);
    const fade = 1 - smoothstep(1.8, 4, age);
    for (let k = 0; k < 4; k++) {
      const rr = (0.02 + 0.06 * grow * (0.5 + k * 0.35)) * g.r;
      stroke(VISOR[0], VISOR[1], VISOR[2], (120 - k * 22) * fade);
      strokeWeight(1);
      noFill();
      beginShape();
      for (let s = 0; s <= 26; s++) {
        const ang = (s / 26) * Math.PI * 2;
        const wob = 1 + 0.1 * Math.sin(ang * 3 + tp.ph + k * 0.7);
        vertex(tp.x + Math.cos(ang) * rr * wob, tp.y + Math.sin(ang) * rr * wob);
      }
      endShape(CLOSE);
    }
  }
}

function drawReadout(g) {
  if (!pointerOn) return;
  const dx = px - g.cx;
  const dy = py - g.cy;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d > g.r) return;
  const t = (millis() - t0) / 1000;
  for (let k = 0; k < 5; k++) {
    const rr = 8 + k * 9 + 2 * Math.sin(t * 1.4 + k);
    stroke(VISOR[0], VISOR[1], VISOR[2], 80 - k * 12);
    strokeWeight(1);
    noFill();
    circle(px, py, rr * 2);
  }
  stroke(VISOR[0], VISOR[1], VISOR[2], 140);
  strokeWeight(1);
  line(px - 18, py, px + 18, py);
  line(px, py - 18, px, py + 18);
}

function draw() {
  const g = discGeometry();
  for (let i = 0; i < height; i += 4) {
    const k = i / height;
    stroke(lerp(BG[0], BG_LOW[0], k), lerp(BG[1], BG_LOW[1], k), lerp(BG[2], BG_LOW[2], k));
    strokeWeight(4);
    line(0, i, width, i);
  }
  drawStars();
  drawHalo(g);
  drawDisc(g);
  drawCraters(g);
  drawTerminator(g);
  drawTaps(g);
  drawVisor(g);
  drawReadout(g);
}

function pointerUpdate(x, y) {
  px = x;
  py = y;
  pointerOn = true;
}

function mouseMoved() {
  pointerUpdate(mouseX, mouseY);
}

function mouseDragged() {
  pointerUpdate(mouseX, mouseY);
}

function mousePressed() {
  pointerUpdate(mouseX, mouseY);
  dropCrater(mouseX, mouseY);
}

function touchStarted() {
  pointerUpdate(mouseX, mouseY);
  dropCrater(mouseX, mouseY);
}

function touchMoved() {
  pointerUpdate(mouseX, mouseY);
}

function dropCrater(x, y) {
  const g = discGeometry();
  const dx = x - g.cx;
  const dy = y - g.cy;
  if (Math.sqrt(dx * dx + dy * dy) > g.r) return;
  craters.push({
    x: dx / g.r,
    y: dy / g.r,
    r: 0.05 + Math.random() * 0.05,
    squash: 0.9 + Math.random() * 0.2,
    ph: Math.random() * 6.28,
    rings: 3,
    born: millis(),
  });
  if (craters.length > 60) craters.shift();
  taps.push({ x: x, y: y, at: millis(), ph: Math.random() * 6.28 });
  if (taps.length > 12) taps.shift();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  buildStars();
}
