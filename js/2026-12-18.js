// 2026-12-18 — "What fills a house is never only furniture: green leaves
// climbing toward the light, a hum below hearing, a small paw keeping time."
//
// A quiet interior abstraction. Vines climb from the dark toward a warm
// window glow on the right while faint rings carry an inaudible tone out
// through the room. A row of small marks pulses in a slow steady beat.
// Move the pointer to throw more light; tap to send a hum ripple outward.

const BG = [15, 18, 14];
const LEAF_DARK = [38, 66, 44];
const LEAF_MID = [74, 112, 62];
const LEAF_LIGHT = [156, 178, 92];
const SUN = [236, 178, 96];
const RING = [196, 214, 190];
const STEM = [58, 84, 56];

const VINE_N = 7;
const LEAF_PER_VINE = 9;
const TICK_N = 14;
const HUM_N = 7;
const SPECKS = 90;

let vines = [];
let ticks = [];
let specks = [];
let ripples = [];
let t0 = 0;
let lampX = -9999;
let lampY = -9999;
let lampOn = false;
let beatShift = 0;

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function easeOut(t) {
  t = constrain(t, 0, 1);
  return 1 - Math.pow(1 - t, 3);
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));

  const rng = mulberry32(20261218);

  vines = [];
  for (let i = 0; i < VINE_N; i++) {
    const xf = 0.08 + (i / (VINE_N - 1)) * 0.76 + (rng() - 0.5) * 0.05;
    const leaves = [];
    for (let k = 0; k < LEAF_PER_VINE; k++) {
      const u = 0.14 + rng() * 0.84;
      leaves.push({
        u,
        side: rng() < 0.5 ? -1 : 1,
        len: 0.028 + rng() * 0.036,
        wid: 0.012 + rng() * 0.016,
        tilt: (rng() - 0.5) * 0.9,
        phase: rng() * Math.PI * 2,
      });
    }
    leaves.sort((a, b) => a.u - b.u);
    vines.push({
      xf,
      height: 0.42 + rng() * 0.42,
      reach: 0.4 + rng() * 0.6,
      sway: 0.5 + rng() * 0.8,
      phase: rng() * Math.PI * 2,
      delay: rng() * 2600,
      weight: 1.1 + rng() * 1.3,
      leaves,
    });
  }

  ticks = [];
  for (let i = 0; i < TICK_N; i++) {
    ticks.push({
      xf: 0.1 + (i / (TICK_N - 1)) * 0.8,
      yf: 0.9 + Math.sin(i * 1.7) * 0.012,
      size: 3.5 + rng() * 2.2,
    });
  }

  specks = [];
  for (let i = 0; i < SPECKS; i++) {
    specks.push({
      xf: rng(),
      yf: rng() * 0.86,
      drift: 0.5 + rng() * 1.5,
      phase: rng() * Math.PI * 2,
      size: 0.8 + rng() * 1.6,
      warm: rng() < 0.55,
    });
  }

  ripples = [];
  t0 = millis();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  lampX = constrain(lampX, 0, width);
  lampY = constrain(lampY, 0, height);
}

function draw() {
  background(BG[0], BG[1], BG[2]);
  const t = millis() - t0;

  drawRoomLight(t);
  drawHum(t);
  drawVines(t);
  drawBeat(t);
  drawSpecks(t);
  drawRipples(t);
  drawLamp();
  drawVignette();
}

function drawRoomLight(t) {
  noStroke();
  const breathe = 0.5 + 0.5 * Math.sin(t * 0.00022);

  // warm window glow on the right
  for (let k = 5; k >= 1; k--) {
    fill(SUN[0], SUN[1], SUN[2], 5 + breathe * 3);
    ellipse(width * 0.94, height * 0.3, width * 0.62 * (k / 5), height * 0.72 * (k / 5));
  }

  // long soft shaft of afternoon sun leaning in from the right edge
  fill(SUN[0], SUN[1], SUN[2], 7 + breathe * 2);
  quad(
    width * 0.96, -height * 0.05,
    width * 1.02, height * 0.18,
    width * 0.42, height * 1.02,
    width * 0.2, height * 0.88,
  );
  fill(SUN[0], SUN[1], SUN[2], 5 + breathe * 2);
  quad(
    width * 0.9, height * 0.08,
    width * 0.98, height * 0.42,
    width * 0.66, height * 1.02,
    width * 0.5, height * 0.94,
  );
}

function drawHum(t) {
  const cx = width * 0.15;
  const cy = height * 0.68;
  noFill();
  for (let i = 0; i < HUM_N; i++) {
    const age = (t * 0.000075 + i / HUM_N) % 1;
    const r = age * Math.min(width, height) * 0.78;
    const jitter = Math.sin(t * 0.03 + i * 2.3) * 1.4;
    const a = (1 - age) * (1 - age) * 26;
    stroke(RING[0], RING[1], RING[2], a);
    strokeWeight(0.8);
    ellipse(cx, cy, Math.max(0, r + jitter) * 2, Math.max(0, r + jitter) * 2);
  }
  // the small speaker mouth, quiet and steady
  noStroke();
  fill(RING[0], RING[1], RING[2], 22);
  ellipse(cx, cy, 14, 14);
  fill(BG[0], BG[1], BG[2], 180);
  ellipse(cx, cy, 9, 9);
  stroke(RING[0], RING[1], RING[2], 60);
  strokeWeight(0.9);
  noFill();
  ellipse(cx, cy, 4 + Math.sin(t * 0.004) * 0.8, 4 + Math.sin(t * 0.004) * 0.8);
}

function vinePoint(v, u, t) {
  const grow = easeOut((t - v.delay) / 8000);
  const uu = u * grow;
  const x0 = v.xf * width;
  const y0 = height * 1.03;
  const topX = width * (v.xf + (0.9 - v.xf) * 0.34 * v.reach);
  const topY = height * (1 - v.height);
  const sway =
    Math.sin(t * 0.00042 + v.phase + uu * 3.4) * v.sway * width * 0.018 * uu;
  const curl = Math.sin(uu * 5.2 + v.phase) * width * 0.007 * uu;
  return [lerp(x0, topX, uu) + sway + curl, lerp(y0, topY, uu), grow];
}

function drawVines(t) {
  for (const v of vines) {
    // stem
    noFill();
    stroke(STEM[0], STEM[1], STEM[2], 150);
    strokeWeight(v.weight);
    beginShape();
    for (let k = 0; k <= 28; k++) {
      const u = k / 28;
      const p = vinePoint(v, u, t);
      vertex(p[0], p[1]);
    }
    endShape();

    // leaves
    for (const leaf of v.leaves) {
      const p = vinePoint(v, leaf.u, t);
      if (p[2] * leaf.u < leaf.u - 0.02) continue;
      const open = easeOut((t - v.delay - leaf.u * 7600) / 2400);
      if (open <= 0) continue;

      const x = p[0];
      const y = p[1];
      const beam = constrain(x / Math.max(width, 1), 0, 1);
      const near = lampOn
        ? max(0, 1 - dist(lampX, lampY, x, y) / (min(width, height) * 0.34))
        : 0;
      const lit = constrain(0.18 + beam * 0.62 + near * 0.5, 0, 1);
      const baseAng = leaf.side > 0 ? -0.62 : Math.PI + 0.62;
      const ang =
        baseAng +
        leaf.tilt +
        Math.sin(t * 0.0006 + leaf.phase) * 0.07 +
        (lampOn ? (lampX - x) / Math.max(width, 1) * 0.22 : 0);
      const len = leaf.len * min(width, height) * (0.45 + 0.55 * open);
      const wid = leaf.wid * min(width, height) * (0.45 + 0.55 * open);

      drawLeaf(x, y, len, wid, ang, lit);
    }
  }
}

function drawLeaf(x, y, len, wid, ang, lit) {
  push();
  translate(x, y);
  rotate(ang);
  noStroke();

  const c = [
    lerp(LEAF_DARK[0], LEAF_LIGHT[0], lit),
    lerp(LEAF_DARK[1], LEAF_LIGHT[1], lit),
    lerp(LEAF_DARK[2], LEAF_LIGHT[2], lit),
  ];
  fill(c[0], c[1], c[2], 205);
  beginShape();
  vertex(0, 0);
  bezierVertex(len * 0.3, -wid, len * 0.78, -wid * 0.72, len, 0);
  bezierVertex(len * 0.78, wid * 0.72, len * 0.3, wid, 0, 0);
  endShape(CLOSE);

  stroke(c[0] + 24, c[1] + 20, c[2] + 12, 120);
  strokeWeight(0.8);
  line(len * 0.08, 0, len * 0.86, 0);
  pop();
}

function drawBeat(t) {
  const beat = t * 0.0011 * Math.PI * 2 * 0.9 + beatShift;
  noStroke();
  for (let i = 0; i < ticks.length; i++) {
    const tk = ticks[i];
    const pulse = Math.pow(max(0, Math.sin(beat - i * 0.52)), 6);
    const x = tk.xf * width;
    const y = tk.yf * height;
    fill(SUN[0], SUN[1], SUN[2], 34 + pulse * 150);
    ellipse(x, y, tk.size + pulse * 6, tk.size + pulse * 6);
    if (pulse > 0.05) {
      fill(SUN[0], SUN[1], SUN[2], pulse * 26);
      ellipse(x, y, (tk.size + pulse * 6) * 3, (tk.size + pulse * 6) * 3);
    }
  }
}

function drawSpecks(t) {
  noStroke();
  for (const s of specks) {
    const x =
      s.xf * width +
      Math.sin(t * 0.00028 * s.drift + s.phase) * 20 +
      Math.sin(t * 0.021 + s.phase) * 0.9;
    const y =
      s.yf * height +
      Math.cos(t * 0.00023 * s.drift + s.phase) * 14 +
      Math.cos(t * 0.019 + s.phase) * 0.7;
    const beam = constrain(x / Math.max(width, 1), 0, 1);
    const near = lampOn
      ? max(0, 1 - dist(lampX, lampY, x, y) / (min(width, height) * 0.3))
      : 0;
    const warm = s.warm ? SUN : RING;
    const a = 10 + beam * 34 + near * 70 + Math.sin(t * 0.0014 + s.phase) * 8;
    fill(warm[0], warm[1], warm[2], max(4, a));
    ellipse(x, y, s.size, s.size);
  }
}

function drawRipples(t) {
  noFill();
  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i];
    const age = (t - r.born) / 2600;
    if (age >= 1) {
      ripples.splice(i, 1);
      continue;
    }
    const rad = easeOut(age) * min(width, height) * 0.46;
    stroke(SUN[0], SUN[1], SUN[2], (1 - age) * 90);
    strokeWeight(1.1);
    ellipse(r.x, r.y, rad * 2, rad * 2);
    stroke(RING[0], RING[1], RING[2], (1 - age) * 40);
    ellipse(r.x, r.y, rad * 1.45, rad * 1.45);
  }
}

function drawLamp() {
  if (!lampOn) return;
  noStroke();
  for (let k = 4; k >= 1; k--) {
    fill(SUN[0], SUN[1], SUN[2], 5 + k * 1.5);
    ellipse(lampX, lampY, 130 * (k / 4) * 2, 130 * (k / 4) * 2);
  }
}

function drawVignette() {
  noFill();
  for (let i = 0; i < 4; i++) {
    stroke(BG[0], BG[1], BG[2], 34);
    strokeWeight(width * 0.055 * (i + 1));
    rect(0, 0, width, height);
  }
  strokeWeight(1);
}

function addRipple(x, y) {
  ripples.push({ x, y, born: millis() - t0 });
  if (ripples.length > 10) ripples.shift();
  beatShift = -x / Math.max(width, 1) * 3.2;
}

function mouseMoved() {
  lampX = mouseX;
  lampY = mouseY;
  lampOn = true;
}

function mouseDragged() {
  lampX = mouseX;
  lampY = mouseY;
  lampOn = true;
}

function mousePressed() {
  lampX = mouseX;
  lampY = mouseY;
  lampOn = true;
  addRipple(mouseX, mouseY);
}

function touchStarted() {
  lampX = mouseX;
  lampY = mouseY;
  lampOn = true;
  addRipple(mouseX, mouseY);
}

function touchMoved() {
  lampX = mouseX;
  lampY = mouseY;
  lampOn = true;
}
