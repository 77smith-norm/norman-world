// 2026-12-14 — "The sound cannot be copied because it took a cold century
// to grow, and that century is gone."
//
// Growth rings from an alpine spruce, laid down a year at a time through a
// long cold spell. Five thin strings stand across the rings; every ring that
// reaches a string makes it shiver, a small glint where the slow wood crosses.
// Move the pointer to leave small warm rings of your own; click to pluck the
// strings and send one bright ring out through everything.

let rings = [];
let strings = [];
let center = { x: 0, y: 0 };
let maxR = 1000;
let spawnTimer = 0;
let lastPointerSpawn = 0;
let pointer = { x: -9999, y: -9999 };
let pointerActive = false;
let now = 0;
let rng = Math.random;

const GROUND = [10, 14, 21];
const FROST = [176, 199, 212];
const PALE = [218, 232, 236];
const AMBER = [212, 165, 104];

const RING_INTERVAL = 2.6; // seconds between new rings from the heart
const STRING_COUNT = 5;

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  rng = mulberry32(20261214);
  now = millis();
  windowResized();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  now = millis();
  build();
  pointer.x = constrain(pointer.x, 0, width);
  pointer.y = constrain(pointer.y, 0, height);
}

function build() {
  center.x = width * 0.42;
  center.y = height * 0.5;
  maxR = Math.hypot(width, height) * 0.62;

  const spacing = Math.min(width, height) * 0.052;
  strings = [];
  for (let i = 0; i < STRING_COUNT; i++) {
    strings.push({
      x: center.x + (i - (STRING_COUNT - 1) * 0.5) * spacing,
      phase: rng() * Math.PI * 2,
      freq: 1.4 + rng() * 0.8,
      harmonic: 1 + (i % 2),
      amp: 0,
      glow: 0,
    });
  }

  // a field already partly grown, as if the tree were still standing
  rings = [];
  for (let i = 0; i < 6; i++) {
    const ring = newRing(center.x, center.y, {});
    ring.born = now - i * RING_INTERVAL * 1000 - 600;
    rings.push(ring);
  }
  spawnTimer = 0;
}

function newRing(x, y, opts) {
  opts = opts || {};
  const warm = opts.warm != null ? opts.warm : rng() < 0.16;
  const baseRate = Math.max(10, Math.min(width, height) * 0.0105);
  return {
    x: x,
    y: y,
    born: now,
    rate: baseRate * (opts.rate || 0.86 + rng() * 0.3),
    maxR: opts.maxR || maxR,
    strength: opts.strength || 1,
    warm: warm,
    amp: 0.026 + rng() * 0.034,
    k1: 2 + Math.floor(rng() * 3),
    k2: 5 + Math.floor(rng() * 4),
    k3: 9 + Math.floor(rng() * 5),
    ph1: rng() * Math.PI * 2,
    ph2: rng() * Math.PI * 2,
    ph3: rng() * Math.PI * 2,
  };
}

function draw() {
  background(GROUND[0], GROUND[1], GROUND[2]);
  now = millis();
  const t = now * 0.001;
  const dt = Math.min(64, deltaTime) / 1000;

  // the cold glow of the window behind the work
  noStroke();
  for (let i = 4; i >= 1; i--) {
    const g = maxR * 0.72 * (i / 4);
    fill(FROST[0], FROST[1], FROST[2], 3 + i * 1.4);
    ellipse(center.x, center.y, g * 2, g * 2);
  }

  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnTimer += RING_INTERVAL;
    rings.push(newRing(center.x, center.y, {}));
  }

  drawRings(t, dt);
  drawStrings(t, dt);
  drawVignette();
}

function drawRings(t, dt) {
  const steps = 96;
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i];
    const age = (now - r.born) / 1000;
    const rad = age * r.rate;
    if (rad > r.maxR * 1.06) {
      rings.splice(i, 1);
      continue;
    }

    const p = constrain(rad / r.maxR, 0, 1);
    const fadeIn = constrain(age / 0.9, 0, 1);
    const fade = fadeIn * Math.pow(1 - p, 1.4) * r.strength;

    // a ring crossing a string sets it shivering, once
    for (const s of strings) {
      const d = Math.abs(s.x - r.x);
      const prev = (age - dt) * r.rate;
      if (d > 0.5 && prev < d && rad >= d) {
        s.amp = Math.min(13, s.amp + 3.4);
        s.glow = 1;
      }
    }

    // the pointer's warmth: rings it travels along brighten
    let near = 0;
    if (pointerActive) {
      const pd = Math.hypot(pointer.x - r.x, pointer.y - r.y);
      near = Math.max(0, 1 - Math.abs(pd - rad) / (r.maxR * 0.075));
      near *= near;
    }

    const base = r.warm ? AMBER : FROST;
    const mix = (1 - p) * 0.3 + (r.warm ? 0.02 : 0.12);
    const cr = lerp(base[0], PALE[0], mix);
    const cg = lerp(base[1], PALE[1], mix);
    const cb = lerp(base[2], PALE[2], mix);
    const alpha = Math.min(235, (34 + near * 120 + (r.warm ? 26 : 0)) * fade + near * 12);

    noFill();
    stroke(cr, cg, cb, alpha);
    strokeWeight((0.5 + (1 - p) * 0.7) * (1 + near * 0.9));
    beginShape();
    for (let the = 0; the <= steps; the++) {
      const a = (the / steps) * Math.PI * 2;
      const wob =
        1 +
        r.amp *
          (Math.sin(a * r.k1 + r.ph1) * 0.6 +
            Math.sin(a * r.k2 + r.ph2) * 0.3 +
            Math.sin(a * r.k3 + r.ph3) * 0.1);
      const rr = rad * wob;
      vertex(r.x + Math.cos(a) * rr, r.y + Math.sin(a) * rr);
    }
    endShape();

    // glints where this ring crosses a string
    if (fade > 0.03) {
      noStroke();
      for (const s of strings) {
        const d = Math.abs(s.x - r.x);
        if (rad <= d + 1) continue;
        const h = Math.sqrt(Math.max(0, rad * rad - d * d));
        for (const sgn of [-1, 1]) {
          const gy = r.y + sgn * h;
          if (gy < 0 || gy > height) continue;
          fill(PALE[0], PALE[1], PALE[2], Math.min(180, 95 * fade + near * 60));
          ellipse(s.x, gy, 2.2, 2.2);
        }
      }
    }
  }
}

function drawStrings(t, dt) {
  const top = height * 0.09;
  const bot = height * 0.91;
  const seg = 44;

  for (const s of strings) {
    s.amp *= Math.pow(0.05, dt);
    s.glow *= Math.pow(0.06, dt);
    if (s.amp < 0.02) s.amp = 0;

    let warm = 0;
    if (pointerActive) {
      const dx = Math.abs(pointer.x - s.x);
      warm = Math.max(0, 1 - dx / 46);
    }

    const cr = lerp(FROST[0], PALE[0], Math.min(1, s.glow * 0.8 + warm * 0.5));
    const cg = lerp(FROST[1], PALE[1], Math.min(1, s.glow * 0.8 + warm * 0.5));
    const cb = lerp(FROST[2], PALE[2], Math.min(1, s.glow * 0.8 + warm * 0.5));

    noFill();
    stroke(cr, cg, cb, 70 + s.glow * 130 + warm * 60);
    strokeWeight(0.75 + s.glow * 0.65);
    beginShape();
    for (let i = 0; i <= seg; i++) {
      const u = i / seg;
      const y = lerp(top, bot, u);
      const env = Math.sin(Math.PI * u);
      const dx =
        s.amp * env * Math.sin(Math.PI * u * s.harmonic) * Math.sin(t * 6.2 * s.freq + s.phase);
      vertex(s.x + dx, y);
    }
    endShape();
  }
}

function drawVignette() {
  noStroke();
  const g = drawingContext.createRadialGradient(
    center.x,
    center.y,
    Math.min(width, height) * 0.16,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.84
  );
  g.addColorStop(0, "rgba(11,16,24,0)");
  g.addColorStop(1, "rgba(5,8,13,0.92)");
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, 0, width, height);
}

function pluckStrings() {
  for (const s of strings) {
    s.amp = Math.min(16, s.amp + 7.5);
    s.glow = 1;
  }
  now = millis();
  rings.push(
    newRing(center.x, center.y, {
      warm: true,
      strength: 1.5,
      rate: 1.55,
    })
  );
}

function mouseMoved() {
  pointerActive = true;
  pointer.x = mouseX;
  pointer.y = mouseY;
  now = millis();
  if (now - lastPointerSpawn > 280) {
    lastPointerSpawn = now;
    const rr = newRing(mouseX, mouseY, {
      warm: true,
      strength: 0.6,
      rate: 1.7,
      maxR: Math.min(width, height) * 0.15,
    });
    rings.push(rr);
    if (rings.length > 60) rings.shift();
  }
}

function mouseDragged() {
  mouseMoved();
}

function mousePressed() {
  pointerActive = true;
  pointer.x = mouseX;
  pointer.y = mouseY;
  pluckStrings();
}

function mouseReleased() {}

function touchStarted() {
  pointerActive = true;
  pointer.x = mouseX;
  pointer.y = mouseY;
  pluckStrings();
}

function touchMoved() {
  pointerActive = true;
  pointer.x = mouseX;
  pointer.y = mouseY;
}

function touchEnded() {}
