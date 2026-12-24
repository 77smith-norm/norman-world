// 2026-12-23 — "A song waits in the smallest chip, and the ghost at every
// scene is only a thread of our own."
//
// A tiny die in the dark holds three looping melodies: thin orbits turn
// around it and send soft rings outward. Across the whole field, many fine
// threads sag through one shared seam, piling up into a pale ghost shape
// wherever they cross. Move the pointer and the threads part around it —
// the ghost was always only threads. Click to drop a melody pulse that
// travels the seam.

const BG = [10, 9, 13];
const BG_LOW = [24, 20, 26];
const DIE = [250, 214, 150];
const DIE_DIM = [126, 104, 70];
const THREAD = [146, 196, 196];
const GHOST = [178, 158, 206];
const NOTE = [252, 232, 190];

const THREAD_N = 72;
const RINGS_MAX = 10;

let threads = [];
let rings = [];
let notes = [];
let t0 = 0;
let px = -9999;
let py = -9999;
let pointerOn = false;
let seamX = 0;
let seamY = 0;
let seamTarget = null;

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

function dieGeometry() {
  const s = Math.min(width, height) * 0.038;
  return { cx: width * 0.5, cy: height * 0.5, s: s };
}

function buildThreads() {
  const rng = mulberry32(20261223);
  threads = [];
  for (let i = 0; i < THREAD_N; i++) {
    threads.push({
      y0: rng() * 1.15 - 0.075,
      y1: rng() * 1.15 - 0.075,
      sag: (rng() - 0.5) * 0.22,
      wob: rng() * 6.28,
      spd: 0.15 + rng() * 0.35,
      tint: rng(),
    });
  }
  notes = [];
  for (let k = 0; k < 3; k++) {
    notes.push({
      radius: 0.72 + k * 0.33,
      speed: 0.55 + k * 0.17 * (k === 1 ? -1 : 1),
      phase: (k * Math.PI * 2) / 3,
      size: 3 + k * 0.8,
    });
  }
}

function seamPoint(t) {
  return {
    x: seamX + Math.sin(t * 0.21) * width * 0.03,
    y: seamY + Math.cos(t * 0.17) * height * 0.05,
  };
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  t0 = millis();
  seamX = width * 0.5;
  seamY = height * 0.5;
  buildThreads();
}

function drawField() {
  for (let i = 0; i < height; i += 4) {
    const k = i / height;
    stroke(
      lerp(BG[0], BG_LOW[0], k),
      lerp(BG[1], BG_LOW[1], k),
      lerp(BG[2], BG_LOW[2], k)
    );
    strokeWeight(4);
    line(0, i, width, i);
  }
}

function threadPoint(th, u, t) {
  const x0 = -40;
  const x1 = width + 40;
  const p0y = th.y0 * height;
  const p1y = th.y1 * height;
  const s = seamPoint(t);
  // quadratic curve from left edge through the shared seam to right edge
  const cx = s.x + Math.sin(t * 0.3 + th.wob) * width * 0.02;
  const cy = s.y + th.sag * height + Math.sin(t * th.spd + th.wob) * 18;
  const a = (1 - u) * (1 - u);
  const b = 2 * (1 - u) * u;
  const cc = u * u;
  let x = a * x0 + b * cx + cc * x1;
  let y = a * p0y + b * cy + cc * p1y;
  return { x: x, y: y };
}

function drawThreads(t) {
  noFill();
  for (let i = 0; i < threads.length; i++) {
    const th = threads[i];
    const baseY = 0.5 + 0.5 * Math.sin(t * th.spd * 0.7 + th.wob);
    const alpha = 34 + 30 * baseY;
    stroke(
      lerp(THREAD[0], GHOST[0], th.tint * 0.6),
      lerp(THREAD[1], GHOST[1], th.tint * 0.6),
      lerp(THREAD[2], GHOST[2], th.tint * 0.6),
      alpha
    );
    strokeWeight(0.85);
    beginShape();
    const steps = 34;
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      let pt = threadPoint(th, u, t);
      if (pointerOn) {
        const dx = pt.x - px;
        const dy = pt.y - py;
        const d = Math.sqrt(dx * dx + dy * dy);
        const R = Math.min(width, height) * 0.22;
        if (d < R) {
          const push = (1 - d / R) * 46 * (1 - Math.abs(u - 0.5));
          pt.x += (dx / (d + 1)) * push;
          pt.y += (dy / (d + 1)) * push;
        }
      }
      vertex(pt.x, pt.y);
    }
    endShape();
  }
}

function drawGhostSeam(t) {
  const s = seamPoint(t);
  const pulse = 0.5 + 0.5 * Math.sin(t * 0.9);
  noStroke();
  drawingContext.save();
  drawingContext.filter = "blur(10px)";
  fill(GHOST[0], GHOST[1], GHOST[2], 16 + 10 * pulse);
  ellipse(s.x, s.y, width * 0.055 + 8 * pulse, height * 0.34 + 14 * pulse);
  drawingContext.restore();
  stroke(GHOST[0], GHOST[1], GHOST[2], 70 + 30 * pulse);
  strokeWeight(1);
  noFill();
  ellipse(s.x, s.y, width * 0.03, height * 0.2);
}

function drawDie(g, t) {
  noStroke();
  fill(DIE[0], DIE[1], DIE[2], 18);
  rect(g.cx - g.s * 1.6, g.cy - g.s * 1.6, g.s * 3.2, g.s * 3.2, 8);

  stroke(DIE[0], DIE[1], DIE[2], 190);
  strokeWeight(1.1);
  noFill();
  rect(g.cx - g.s / 2, g.cy - g.s / 2, g.s, g.s, 3);

  // three small routes etched on the die, brightening in sequence
  strokeWeight(0.9);
  for (let k = 0; k < 3; k++) {
    const ph = (Math.sin(t * 0.8 + k * 2.1) + 1) * 0.5;
    stroke(lerp(DIE_DIM[0], DIE[0], ph), lerp(DIE_DIM[1], DIE[1], ph), lerp(DIE_DIM[2], DIE[2], ph), 150 + 90 * ph);
    const o = (k - 1) * (g.s * 0.24);
    const u0 = g.s * 0.32;
    beginShape();
    vertex(g.cx - u0 + g.s * 0.08, g.cy + o - g.s * 0.22);
    vertex(g.cx - u0 + g.s * 0.08, g.cy + o + g.s * 0.12);
    vertex(g.cx + u0 - g.s * 0.1, g.cy + o + g.s * 0.12);
    vertex(g.cx + u0 - g.s * 0.1, g.cy + o + g.s * 0.3);
    endShape();
  }

  noStroke();
  fill(DIE[0], DIE[1], DIE[2], 90 + 80 * (0.5 + 0.5 * Math.sin(t * 1.3)));
  circle(g.cx, g.cy, 3);
}

function drawNotes(g, t) {
  noFill();
  for (let k = 0; k < notes.length; k++) {
    const n = notes[k];
    const rr = Math.min(width, height) * 0.11 * n.radius;
    const a = t * n.speed + n.phase;
    // orbit arc, broken into two short segments
    for (let seg = 0; seg < 2; seg++) {
      const a0 = a + seg * Math.PI;
      stroke(NOTE[0], NOTE[1], NOTE[2], 26);
      strokeWeight(0.8);
      arc(g.cx, g.cy, rr * 2, rr * 2, a0, a0 + 0.9);
    }
    noStroke();
    fill(NOTE[0], NOTE[1], NOTE[2], 170);
    circle(g.cx + Math.cos(a) * rr, g.cy + Math.sin(a) * rr, n.size);
  }
}

function drawRings(t) {
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i];
    const age = t - r.born;
    if (age > r.life) {
      rings.splice(i, 1);
      continue;
    }
    const u = age / r.life;
    const rad = r.r0 + (r.r1 - r.r0) * smoothstep(0, 1, u);
    const alpha = (1 - u) * 130;
    stroke(NOTE[0], NOTE[1], NOTE[2], alpha);
    strokeWeight(0.9);
    noFill();
    beginShape();
    const steps = 48;
    for (let s = 0; s <= steps; s++) {
      const ang = (s / steps) * Math.PI * 2;
      const wob = 1 + 0.045 * Math.sin(ang * 3 + r.ph) + 0.02 * Math.sin(ang * 7 - r.ph);
      vertex(r.x + Math.cos(ang) * rad * wob, r.y + Math.sin(ang) * rad * wob);
    }
    endShape(CLOSE);
  }
}

function drawPointerEcho(t) {
  if (!pointerOn) return;
  noFill();
  for (let k = 0; k < 3; k++) {
    const rr = 10 + k * 9 + 2 * Math.sin(t * 1.6 + k);
    stroke(GHOST[0], GHOST[1], GHOST[2], 70 - k * 18);
    strokeWeight(0.9);
    circle(px, py, rr * 2);
  }
}

function drawFrame() {
  const t = (millis() - t0) / 1000;
  const g = dieGeometry();
  drawField();
  drawGhostSeam(t);
  drawThreads(t);
  drawRings(t);
  drawNotes(g, t);
  drawDie(g, t);
  drawPointerEcho(t);

  // melody rings keep leaving the die on their own
  if (frameCount % 210 === 35) {
    rings.push({
      x: g.cx,
      y: g.cy,
      r0: g.s * 0.7,
      r1: Math.min(width, height) * 0.55,
      born: t,
      life: 7.5,
      ph: t * 0.4,
    });
    if (rings.length > RINGS_MAX) rings.shift();
  }
}

function draw() {
  updateSeam();
  drawFrame();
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
  pushPulse();
}

function touchStarted() {
  pointerUpdate(mouseX, mouseY);
  pushPulse();
}

function touchMoved() {
  pointerUpdate(mouseX, mouseY);
}

function pushPulse() {
  const t = (millis() - t0) / 1000;
  const g = dieGeometry();
  rings.push({
    x: mouseX,
    y: mouseY,
    r0: 8,
    r1: Math.min(width, height) * 0.46,
    born: t,
    life: 5.2,
    ph: Math.random() * 6.28,
  });
  if (rings.length > RINGS_MAX) rings.shift();
  // the seam leans gently toward the touch
  seamTarget = {
    x: width * 0.5 + (mouseX - width * 0.5) * 0.24,
    y: height * 0.5 + (mouseY - height * 0.5) * 0.24,
  };
}

function updateSeam() {
  const tx = seamTarget ? seamTarget.x : width * 0.5;
  const ty = seamTarget ? seamTarget.y : height * 0.5;
  seamX = lerp(seamX, tx, 0.04);
  seamY = lerp(seamY, ty, 0.04);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  seamX = width * 0.5;
  seamY = height * 0.5;
  seamTarget = null;
  buildThreads();
}
