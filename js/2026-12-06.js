// 2026-12-06 — "The trams came and went; one stranger looked up and read a
// window that had waited years to be read."
//
// A lattice of marks sits behind glass. A slow reading band drifts across it;
// marks caught in the band turn their strokes from scattered to aligned, as if
// a mind were solving them left to right. Trams cross the frame on their own
// schedule, briefly disturbing the pane. When you hold still, the glass goes
// quiet and the letters stay legible.

let marks = [];
let bandX;
let bandVX = 0.55;
let holdStill = 0;
let lastMouse = { x: null, y: null, t: 0 };
let trams = [];
let nextTram = 0;
let glass;
let dust = [];

const CELL = 26;
const STROKES = 3;

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  noiseSeed(1206);
  randomSeed(1206);

  bandX = width * 0.18;
  nextTram = 700;

  glass = createGraphics(width, height);
  buildLattice();
  for (let i = 0; i < 90; i++) {
    dust.push({
      x: random(width),
      y: random(height),
      r: random(0.6, 2.1),
      drift: random(0.02, 0.16),
      phase: random(TWO_PI),
    });
  }
  windowResized();
}

function buildLattice() {
  marks = [];
  const cols = Math.ceil(width / CELL) + 2;
  const rows = Math.ceil(height / CELL) + 2;
  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      const cx = ix * CELL + CELL * 0.5;
      const cy = iy * CELL + CELL * 0.5;
      const strokes = [];
      for (let s = 0; s < STROKES; s++) {
        strokes.push({
          scatter: random(TWO_PI),
          aligned: random([0, HALF_PI, QUARTER_PI, -QUARTER_PI]) + random(-0.08, 0.08),
          offset: random(-CELL * 0.22, CELL * 0.22),
          len: random(CELL * 0.18, CELL * 0.36),
          weight: random(0.8, 1.8),
        });
      }
      marks.push({
        x: cx,
        y: cy,
        has: random() < 0.72,
        seed: random(1000),
        strokes,
      });
    }
  }
}

function draw() {
  const bg = color(12, 18, 30);
  background(bg);

  const reading = readingBand();
  const tramWash = tramField();

  // Pane tint: a window holding dusk.
  noStroke();
  for (let y = 0; y < height; y += 4) {
    const t = y / max(1, height);
    fill(lerpColor(color(16, 26, 44), color(8, 12, 22), t));
    rect(0, y, width, 4);
  }

  // Marks behind glass.
  blendMode(ADD);
  for (const m of marks) {
    if (!m.has) continue;
    const d = abs(m.x - reading);
    const near = exp(-(d * d) / (2 * pow(width * 0.11, 2)));
    const warm = lerpColor(color(198, 190, 168), color(255, 196, 118), near);
    const a = 26 + near * 190;
    const pulse = 0.5 + 0.5 * sin(frameCount * 0.012 + m.seed);
    stroke(red(warm), green(warm), blue(warm), a * (0.72 + 0.28 * pulse));
    for (const s of m.strokes) {
      const ang = lerpAngle(s.scatter, s.aligned, near * 0.94);
      const len = lerp(s.len * 0.52, s.len, near);
      strokeWeight(s.weight * lerp(0.8, 1.35, near));
      const ox = cos(ang) * s.offset * (1 - near * 0.7);
      const oy = sin(ang) * s.offset * (1 - near * 0.7);
      line(
        m.x + ox - cos(ang) * len,
        m.y + oy - sin(ang) * len,
        m.x + ox + cos(ang) * len,
        m.y + oy + sin(ang) * len
      );
    }
  }

  // Tram streaks: motion the reader does not board.
  for (const t of trams) {
    const fade = 1 - abs(t.y - height * 0.5) / (height * 0.75);
    stroke(150, 186, 226, 60 * t.life * max(0, fade));
    strokeWeight(t.h);
    line(t.x - t.len, t.y, t.x, t.y);
  }
  blendMode(BLEND);

  // The reading band itself: a faint vertical column of attention.
  noFill();
  stroke(255, 214, 158, 16);
  strokeWeight(width * 0.16);
  line(reading, 0, reading, height);
  stroke(255, 224, 176, 10);
  strokeWeight(1.2);
  line(reading, 0, reading, height);

  // Dust in the light.
  noStroke();
  for (const p of dust) {
    p.y -= p.drift;
    p.x += sin(frameCount * 0.006 + p.phase) * 0.12;
    if (p.y < -4) {
      p.y = height + 4;
      p.x = random(width);
    }
    fill(236, 226, 206, 22);
    circle(p.x, p.y, p.r * 2);
  }

  // Frame: the building holds the glass.
  drawFrame();

  advance(reading, tramWash);
}

function drawFrame() {
  noFill();
  stroke(6, 8, 14, 210);
  strokeWeight(12);
  rect(0, 0, width, height);
  stroke(72, 92, 118, 34);
  strokeWeight(1);
  const mx = width * 0.5;
  const my = height * 0.42;
  line(mx, 0, mx, height);
  line(0, my, width, my);
}

function readingBand() {
  // Attention drifts on its own, then yields to stillness.
  const still = holdStill;
  bandVX = lerp(bandVX, still > 0.7 ? 0.03 : 0.5, 0.012);
  bandX += bandVX;
  const margin = width * 0.08;
  if (bandX > width + margin || bandX < -margin) {
    bandX = bandX > width ? -margin : width + margin;
    bandVX = 0.42;
  }
  return bandX + sin(frameCount * 0.004) * width * 0.012;
}

function tramField() {
  if (millis() > nextTram) {
    nextTram = millis() + random(4200, 9000);
    const fromLeft = random() < 0.5;
    trams.push({
      x: fromLeft ? -width * 0.1 : width * 1.1,
      y: random(height * 0.12, height * 0.92),
      vx: (fromLeft ? 1 : -1) * random(9, 17),
      len: random(width * 0.18, width * 0.42),
      h: random(0.8, 2.4),
      life: 1,
    });
  }
  for (let i = trams.length - 1; i >= 0; i--) {
    const t = trams[i];
    t.x += t.vx;
    t.life *= 0.995;
    if (t.x > width * 1.4 || t.x < -width * 0.4) trams.splice(i, 1);
  }
  return 0;
}

function advance(reading, _unused) {
  // Stillness is measured against the personal wanders of the reader.
  if (lastMouse.t && millis() - lastMouse.t < 90 && mouseX !== lastMouse.x) {
    holdStill = max(0, holdStill - 0.04);
  } else {
    holdStill = min(1, holdStill + 0.004);
  }
  lastMouse = { x: mouseX, y: mouseY, t: millis() };

  // A slow pull toward the pointer: the band follows attention, lazily.
  if (mouseX > 0 && mouseY > 0) {
    bandX = lerp(bandX, mouseX, 0.006 + holdStill * 0.004);
  }
}

function lerpAngle(a, b, t) {
  const d = atan2(sin(b - a), cos(b - a));
  return a + d * t;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  glass = createGraphics(width, height);
  buildLattice();
  bandX = min(bandX, width * 0.9);
}
