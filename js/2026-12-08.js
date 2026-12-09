// 2026-12-08 — "Under the pavement the river never stopped running; we only
// forgot the sound."
//
// The top of the frame is city: flat, banded, still. Below a single surface
// line the buried river keeps moving — long filaments of cold mineral water
// drifting right to left, indifferent to everything above them. Two grates sit
// in the pavement, and the water brightens as it passes under each one, the
// only place the city admits what it is standing on. Move the mouse to lean the
// current; press to hold a grate open a moment longer. The surface never moves.

const STRATA = 9;
let surfaceY = 0;
let grates = [];
let filaments = [];
let motes = [];
let lean = 0;
let leanTarget = 0;
let holdStart = -9999;
let holdX = 0;

const BG = [9, 14, 17];
const STONE = [176, 188, 194];
const DEEP = [36, 104, 106];
const PALE = [172, 232, 220];
const LAMP = [214, 172, 108];

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  noiseSeed(1208);
  randomSeed(1208);
  windowResized();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  surfaceY = height * 0.44;
  buildScene();
}

function buildScene() {
  // two grates in the pavement, off-centre from each other
  grates = [
    { x: width * 0.31, w: Math.min(78, width * 0.09) },
    { x: width * 0.72, w: Math.min(58, width * 0.07) },
  ];

  // the buried current: long filaments with their own depth, length and speed
  filaments = [];
  const count = Math.floor(constrain(width / 9, 46, 120));
  for (let i = 0; i < count; i++) {
    const depth = pow(random(), 0.65);
    filaments.push({
      x: random(-width * 0.2, width * 1.2),
      y: surfaceY + 14 + depth * (height - surfaceY - 14),
      len: random(40, 260) * (0.5 + depth),
      speed: map(depth, 0, 1, 0.42, 0.09) * random(0.7, 1.3),
      thick: map(depth, 0, 1, 0.7, 2.4),
      amp: random(2, 12) * (0.4 + depth),
      phase: random(TWO_PI),
      hue: random(),
    });
  }

  // a few grains lifted off the riverbed and carried up toward the grates
  motes = [];
  for (let i = 0; i < 42; i++) {
    motes.push({
      x: random(width),
      y: random(surfaceY + 20, height),
      v: random(0.15, 0.55),
      r: random(0.7, 2.1),
      d: random(TWO_PI),
    });
  }
}

function draw() {
  drawGround();

  leanTarget = map(mouseX, 0, width, -1, 1, true);
  lean = lerp(lean, leanTarget, 0.03);

  drawSeam();
  drawCurrent();
  drawMotes();
  drawGrates();
  drawSurface();

  if (mouseIsPressed) {
    holdX = lerp(holdX, mouseX, 0.08);
  } else {
    holdStart = -9999;
  }
}

function drawGround() {
  background(BG[0], BG[1], BG[2]);

  // cool air gradient under the city
  noStroke();
  for (let i = 0; i < 40; i++) {
    const t = i / 39;
    const y = map(t, 0, 1, surfaceY, height);
    fill(DEEP[0], DEEP[1], DEEP[2], map(t, 0, 1, 3, 26));
    rect(0, y, width, height / 40 + 1);
  }

  // the city above: flat horizontal strata, each one a year of paving
  for (let i = 0; i < STRATA; i++) {
    const t = i / STRATA;
    const y = map(t, 0, 1, 0, surfaceY);
    const shade = map(t, 0, 1, 26, 12);
    stroke(STONE[0], STONE[1], STONE[2], 16 + t * 10);
    strokeWeight(1);
    line(0, y, width, y);
    noStroke();
    fill(shade, shade + 5, shade + 7, 34);
    rect(0, y, width, surfaceY / STRATA - 0.5);
  }
}

function drawSeam() {
  // the one hard edge: pavement meeting the space beneath it
  stroke(STONE[0], STONE[1], STONE[2], 78);
  strokeWeight(1.6);
  line(0, surfaceY, width, surfaceY);
  stroke(STONE[0], STONE[1], STONE[2], 22);
  strokeWeight(5);
  line(0, surfaceY + 3, width, surfaceY + 3);
}

function drawCurrent() {
  const t = millis() * 0.001;
  blendMode(ADD);

  for (const f of filaments) {
    f.x -= f.speed;
    if (f.x < -f.len - 40) f.x = width + f.len + random(0, 200);
    const drift = Math.sin(t * 0.5 + f.phase) * f.amp + lean * (1 - f.hue) * 14;
    const head = f.x + f.len;
    const light = grateLight(f.x, head, f.y);

    const a = map(f.y, surfaceY, height, 10, 34) * (0.5 + f.hue * 0.7);
    const cA = lerpColor(color(DEEP[0], DEEP[1], DEEP[2]), color(PALE[0], PALE[1], PALE[2]), f.hue * 0.8);

    strokeWeight(f.thick);
    const steps = 14;
    for (let i = 0; i < steps; i++) {
      const p0 = i / steps;
      const p1 = (i + 1) / steps;
      const x0 = lerp(f.x, head, p0);
      const x1 = lerp(f.x, head, p1);
      const y0 = f.y + drift * Math.sin(p0 * PI) + Math.sin(t * 0.7 + p0 * 3 + f.phase) * 1.6;
      const y1 = f.y + drift * Math.sin(p1 * PI) + Math.sin(t * 0.7 + p1 * 3 + f.phase) * 1.6;
      stroke(red(cA), green(cA), blue(cA), a * (0.25 + light * 1.1));
      line(x0, y0, x1, y1);
    }

    // the filament shows itself where it passes under a grate
    if (light > 0.02) {
      const gx = nearestGrate(f.x, head);
      if (gx !== null) {
        const gy = f.y + drift * Math.sin(constrain((gx - f.x) / f.len, 0, 1) * PI);
        noStroke();
        fill(PALE[0], PALE[1], PALE[2], 26 * light);
        circle(gx, gy, 26 + 60 * light);
        fill(LAMP[0], LAMP[1], LAMP[2], 8 * light);
        circle(gx, gy, 150 * light);
      }
    }
  }

  blendMode(BLEND);
}

function grateLight(x0, x1, y) {
  let best = 0;
  for (const g of grates) {
    if (g.x + g.w < x0 - 40 || g.x - g.w > x1 + 40) continue;
    const d = abs(g.x - (x0 + x1) / 2) / (g.w + 120);
    best = max(best, constrain(1 - d, 0, 1));
  }
  if (mouseIsPressed) {
    const d = abs(holdX - (x0 + x1) / 2) / 320;
    best = max(best, constrain(1 - d, 0, 1) * 0.7);
  }
  // the water is brightest near the surface, dimmer with depth
  const depthFade = map(y, surfaceY, height, 1, 0.25, true);
  return best * depthFade;
}

function nearestGrate(x0, x1) {
  let best = null;
  let bestD = Infinity;
  for (const g of grates) {
    const d = abs(g.x - (x0 + x1) / 2);
    if (d < bestD && d < (x1 - x0) / 2 + g.w) {
      bestD = d;
      best = g.x;
    }
  }
  if (mouseIsPressed && abs(holdX - (x0 + x1) / 2) < 140) return holdX;
  return best;
}

function drawMotes() {
  const t = millis() * 0.001;
  noStroke();
  for (const m of motes) {
    m.y -= m.v * 0.16;
    m.x -= m.v * 0.5 + lean * 0.3;
    if (m.y < surfaceY + 12) {
      m.y = height;
      m.x = random(width);
    }
    if (m.x < -10) m.x = width + 10;
    const nearSurface = map(m.y, height, surfaceY, 0, 1, true);
    fill(PALE[0], PALE[1], PALE[2], 30 * nearSurface + 8);
    circle(m.x + sin(t + m.d) * 2, m.y, m.r);
  }
}

function drawGrates() {
  noStroke();
  for (const g of grates) {
    const pulse = 0.5 + 0.5 * sin(millis() * 0.0007 + g.x);
    // the slot, and the light coming up out of it
    for (let i = -2; i <= 2; i++) {
      const sx = g.x + i * (g.w / 6);
      fill(BG[0], BG[1], BG[2], 210);
      rect(sx - 3, surfaceY - 5, 6, 11, 3);
      fill(STONE[0], STONE[1], STONE[2], 30 + pulse * 26);
      rect(sx - 1.2, surfaceY - 5, 2.4, 11, 1.4);
    }
    // a thin wash of lamp-light spilling upward from the opening
    blendMode(ADD);
    fill(LAMP[0], LAMP[1], LAMP[2], 5 + pulse * 7);
    ellipse(g.x, surfaceY - 6, g.w * 3.6, 40);
    blendMode(BLEND);
  }
}

function drawSurface() {
  // the surface stays perfectly still, whatever is moving underneath
  noStroke();
  for (let i = 0; i < 24; i++) {
    const x = map(i, 0, 23, 0, width);
    const a = 14 + noise(x * 0.004, 3.3) * 22;
    fill(BG[0], BG[1], BG[2], a);
    rect(x, surfaceY - 34, width / 24 + 1, 34);
  }
  stroke(STONE[0], STONE[1], STONE[2], 12);
  strokeWeight(0.8);
  line(0, surfaceY - 34, width, surfaceY - 34);
}
