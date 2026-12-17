// 2026-12-16 — "Across lifetimes and ice, we still reach for each other, and
// someone plants a tree where it never grew."
//
// A cold field of layered ice strata. Threads reach slowly across the gap;
// where two ends meet, a warm seed opens and branches upward into filaments.
// Move the pointer to warm the nearest edge and quicken its reach; click to
// plant another seed in the frost.

const BG = [12, 16, 22];
const ICE = [150, 178, 196];
const DEEP = [36, 54, 72];
const WARM = [232, 176, 104];
const OLIVE = [148, 158, 92];
const PALE = [238, 232, 214];

const SEEDS_N = 7;
const LAYERS = 26;

let seeds = [];
let threads = [];
let strata = [];
let motes = [];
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

function easeOut(t) {
  return 1 - Math.pow(1 - constrain(t, 0, 1), 3);
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));

  const rng = mulberry32(20261216);

  strata = [];
  for (let i = 0; i < LAYERS; i++) {
    const u = i / (LAYERS - 1);
    strata.push({
      y: 0,
      amp: 6 + rng() * 26,
      phase: rng() * Math.PI * 2,
      drift: 0.04 + rng() * 0.12,
      alpha: 8 + rng() * 20,
      weight: 0.5 + rng() * 1.4,
      depth: u,
    });
  }

  seeds = [];
  for (let i = 0; i < SEEDS_N; i++) {
    seeds.push(makeSeed(rng, 0.1 + (i + 0.5) / SEEDS_N * 0.8));
  }

  threads = [];
  for (let i = 0; i < 12; i++) {
    threads.push({
      side: i % 2 === 0 ? -1 : 1,
      y: 0.08 + rng() * 0.84,
      reach: 0.08 + rng() * 0.28,
      speed: 0.018 + rng() * 0.03,
      phase: rng() * Math.PI * 2,
      tone: rng(),
      born: rng() * 5000,
    });
  }

  motes = [];
  for (let i = 0; i < 90; i++) {
    motes.push({
      x: rng(),
      y: rng(),
      r: 0.6 + rng() * 2.1,
      vy: -0.004 - rng() * 0.012,
      vx: (rng() - 0.5) * 0.008,
      phase: rng() * Math.PI * 2,
      warm: rng() < 0.22,
    });
  }

  t0 = millis();
  layout();
}

function makeSeed(rng, xf) {
  return {
    xf,
    yf: 0.42 + (rng() - 0.5) * 0.3,
    bornAt: rng() * 2200,
    growth: 0,
    size: 0.7 + rng() * 0.6,
    warmTone: rng(),
    rot: (rng() - 0.5) * 0.5,
    limbs: [],
  };
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layout();
  pointerX = constrain(pointerX, 0, width);
  pointerY = constrain(pointerY, 0, height);
}

function layout() {
  // keep seeds on-canvas
}

function draw() {
  background(BG[0], BG[1], BG[2]);
  const t = millis() - t0;
  const rngless = 0;

  drawGlowField(t);
  drawStrata(t);
  drawThreads(t);
  drawSeeds(t);
  drawMotes(t, rngless);
  drawVignette();
}

function drawGlowField(t) {
  noStroke();
  const pulse = 0.5 + 0.5 * Math.sin(t * 0.00022);
  for (let i = 0; i < 5; i++) {
    const x = width * (0.15 + i * 0.18);
    const y = height * (0.35 + 0.12 * Math.sin(t * 0.0001 + i));
    const r = max(width, height) * (0.26 + i * 0.02);
    for (let k = 4; k >= 1; k--) {
      const a = (5 + i * 1.5 + pulse * 2) / k;
      fill(DEEP[0], DEEP[1], DEEP[2], a);
      ellipse(x, y, r * (k / 4), r * (k / 4));
    }
  }
}

function drawStrata(t) {
  noFill();
  for (const s of strata) {
    const baseY = height * (0.12 + s.depth * 0.78);
    stroke(ICE[0], ICE[1], ICE[2], s.alpha);
    strokeWeight(s.weight);
    beginShape();
    for (let x = -20; x <= width + 20; x += 24) {
      const y = baseY
        + Math.sin(x * 0.004 + s.phase + t * 0.00014 * s.drift) * s.amp
        + Math.sin(x * 0.0013 + s.phase * 2 + t * 0.00007) * s.amp * 0.6;
      vertex(x, y);
    }
    endShape();
  }
}

function drawThreads(t) {
  for (const th of threads) {
    const local = t - th.born;
    if (local < 0) continue;
    const near = pointerOn
      ? max(0, 1 - dist(pointerX, pointerY, width * (th.side < 0 ? 0.1 : 0.9), height * th.y) / (width * 0.3))
      : 0;
    const reach = constrain(th.reach + local * 0.000045 * th.speed * 60 + near * 0.05, 0, 0.5);
    const x0 = th.side < 0 ? width * 0.04 : width * 0.96;
    const x1 = width * (th.side < 0 ? 0.5 + reach : 0.5 - reach);
    const y0 = height * th.y + Math.sin(t * 0.0005 + th.phase) * height * 0.02;
    const y1 = height * (0.5 + (th.y - 0.5) * 0.3) + Math.sin(t * 0.0004 + th.phase) * height * 0.015;
    const c = th.tone < 0.5 ? ICE : OLIVE;
    stroke(c[0], c[1], c[2], 26 + near * 40);
    strokeWeight(0.7 + near * 0.8);
    noFill();
    beginShape();
    for (let k = 0; k <= 32; k++) {
      const u = k / 32;
      const x = lerp(x0, x1, u);
      const y = lerp(y0, y1, u) + Math.sin(u * Math.PI) * Math.sin(t * 0.0003 + th.phase + u * 4) * 16;
      vertex(x, y);
    }
    endShape();
    // tiny bright tip
    noStroke();
    fill(c[0], c[1], c[2], 80 + near * 80);
    circle(x1, y1, 2.2 + near * 1.5);
  }
}

function drawSeeds(t) {
  for (const s of seeds) {
    const age = t - s.bornAt;
    if (age < 0) continue;
    s.growth = easeOut(age / 5200);
    const cx = width * s.xf;
    const cy = height * s.yf;
    const near = pointerOn ? max(0, 1 - dist(pointerX, pointerY, cx, cy) / (width * 0.28)) : 0;
    const warm = s.warmTone * 0.6 + near * 0.4;
    const r = 4 + (14 + 26 * warm) * s.size * s.growth;

    // soft halo
    noStroke();
    for (let k = 3; k >= 1; k--) {
      fill(WARM[0], WARM[1], WARM[2], (4 + warm * 6) / k);
      circle(cx, cy, r * (2.4 + k * 1.6));
    }

    // branching filaments
    stroke(WARM[0], WARM[1], WARM[2], 54 + warm * 70);
    strokeWeight(1 + warm * 0.6);
    noFill();
    const branches = 5 + Math.floor(s.warmTone * 4);
    for (let b = 0; b < branches; b++) {
      const a = s.rot + (b / branches) * TWO_PI + Math.sin(t * 0.00025 + b) * 0.12;
      const len = (height * 0.12 + height * 0.16 * s.size) * s.growth * (0.7 + 0.5 * Math.sin(t * 0.0002 + b * 1.7));
      const steps = 9;
      let px = cx;
      let py = cy;
      beginShape();
      vertex(px, py);
      for (let q = 1; q <= steps; q++) {
        const u = q / steps;
        const bend = Math.sin(u * 5 + t * 0.0004 + b * 2.1) * 9 * u;
        px = cx + Math.cos(a + bend * 0.02) * len * u;
        py = cy + Math.sin(a + bend * 0.02) * len * u;
        vertex(px, py);
        if (q === 4 || q === 7) {
          const tw = 12 * (1 - u) + 3;
          const ta = a + (b % 2 === 0 ? 0.6 : -0.6);
          stroke(WARM[0] * 0.85 + OLIVE[0] * 0.15, WARM[1] * 0.85 + OLIVE[1] * 0.15, WARM[2] * 0.85, 40 + warm * 45);
          line(px, py, px + Math.cos(ta) * tw, py + Math.sin(ta) * tw);
          stroke(WARM[0], WARM[1], WARM[2], 54 + warm * 70);
        }
      }
      endShape();
    }

    // warm core
    noStroke();
    fill(WARM[0], WARM[1], WARM[2], 150 + warm * 80);
    circle(cx, cy, r * 0.55);
    fill(PALE[0], PALE[1], PALE[2], 130 + warm * 60);
    circle(cx, cy, r * 0.2);
  }
}

function drawMotes(t, _unused) {
  noStroke();
  for (const m of motes) {
    let x = (m.x + t * 0.000004 * m.vx * 60) % 1;
    if (x < 0) x += 1;
    let y = (m.y - t * 0.000006 * Math.abs(m.vy) * 60) % 1;
    if (y < 0) y += 1;
    const a = 20 + 18 * Math.sin(t * 0.0006 + m.phase);
    if (m.warm) fill(WARM[0], WARM[1], WARM[2], a + 18);
    else fill(ICE[0], ICE[1], ICE[2], a);
    circle(x * width, y * height, m.r);
  }
}

function drawVignette() {
  noFill();
  for (let i = 0; i < 4; i++) {
    stroke(BG[0], BG[1], BG[2], 40);
    strokeWeight(width * 0.06 * (i + 1));
    rect(0, 0, width, height);
  }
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

function touchStarted() {
  pointerX = mouseX;
  pointerY = mouseY;
  pointerOn = true;
  plantSeedAt(mouseX, mouseY);
}

function plantSeedAt(x, y) {
  const rng = mulberry32(Math.floor(x * 97 + y * 13 + millis()));
  const s = makeSeed(rng, constrain(x / width, 0.06, 0.94));
  s.yf = constrain(y / height, 0.15, 0.85);
  s.bornAt = 0;
  seeds.push(s);
  if (seeds.length > 14) seeds.shift();
}

function mousePressed() {
  plantSeedAt(mouseX, mouseY);
}

function touchMoved() {
  pointerX = mouseX;
  pointerY = mouseY;
  pointerOn = true;
}
