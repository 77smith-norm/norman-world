// 2026-12-19 — "Thirty winters passed in sleep, and the light still returned
// each morning without her."
//
// A winter field abstraction: a low dormant mound rests under drifts of snow
// while thirty thin dawn arcs rise and fade over it, one winter after another.
// The morning light comes around without waiting. Move the pointer to warm the
// nearest arcs; tap to send a slow ring of morning out across the snow.

const BG = [10, 15, 24];
const BG_LOW = [20, 28, 42];
const SNOW_DARK = [96, 112, 134];
const SNOW_MID = [150, 166, 186];
const SNOW_LIGHT = [208, 218, 228];
const DORMANT = [26, 32, 48];
const DAWN = [248, 220, 166];
const DAWN_SOFT = [196, 174, 138];

const ARC_N = 30;
const FLAKE_N = 110;
const TICK_N = 30;

let arcs = [];
let flakes = [];
let ripples = [];
let t0 = 0;
let px = -9999;
let py = -9999;
let pointerOn = false;
let dawnClock = 0;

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

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));

  const rng = mulberry32(20261219);
  t0 = millis();

  arcs = [];
  for (let i = 0; i < ARC_N; i++) {
    arcs.push({
      r: 0.14 + i * 0.026 + rng() * 0.008,
      phase: rng() * Math.PI * 2,
      drift: 0.18 + rng() * 0.22,
      lean: (rng() - 0.5) * 0.12,
      width: 0.9 + rng() * 1.1,
    });
  }

  flakes = [];
  for (let i = 0; i < FLAKE_N; i++) {
    flakes.push({
      x: rng(),
      y: rng(),
      r: 0.8 + rng() * 1.9,
      vy: 0.004 + rng() * 0.011,
      vx: (rng() - 0.5) * 0.004,
      phase: rng() * Math.PI * 2,
      a: 0.12 + rng() * 0.34,
    });
  }

  ripples = [];
  dawnClock = 0;
}

function draw() {
  const t = (millis() - t0) / 1000;
  const cx = width * 0.5;
  const groundY = height * 0.74;

  // Deep winter sky to low snow-light.
  background(BG[0], BG[1], BG[2]);
  noStroke();
  for (let i = 0; i < 6; i++) {
    const y = lerp(height * 0.42, groundY, i / 5);
    fill(
      lerp(BG[0], BG_LOW[0], (i + 1) / 6),
      lerp(BG[1], BG_LOW[1], (i + 1) / 6),
      lerp(BG[2], BG_LOW[2], (i + 1) / 6),
      255
    );
    rect(0, y, width, height - y);
  }

  // Slow dawn sweep every morning; it does not wait.
  dawnClock += deltaTime / 1000;
  const sweep = ((dawnClock * 0.055) % 1);
  const sweepX = lerp(-width * 0.25, width * 1.25, sweep);
  const sweepA = Math.sin(sweep * Math.PI) * 16;
  noStroke();
  for (let k = 0; k < 3; k++) {
    fill(DAWN[0], DAWN[1], DAWN[2], sweepA * (1 - k * 0.26) * 0.5);
    const w = width * 0.18 * (1 + k * 0.7);
    rect(sweepX - w * 0.5, 0, w, height);
  }

  // A low warm glow resting on the horizon.
  for (let k = 5; k >= 1; k--) {
    fill(DAWN[0], DAWN[1], DAWN[2], 4 + k * 1.3);
    ellipse(cx, groundY, width * (0.22 + k * 0.09), height * (0.05 + k * 0.022));
  }

  drawArcs(t, cx, groundY);
  drawField(cx, groundY, t);
  drawTicks(cx, groundY, t);
  drawFlakes(t);
  drawRipples();
  drawVignette();
}

function drawArcs(t, cx, baseY) {
  noFill();
  const span = min(width, height);
  for (let i = 0; i < arcs.length; i++) {
    const a = arcs[i];
    const cycle = 0.5 + 0.5 * Math.sin(t * a.drift + a.phase);
    const pulse = Math.pow(cycle, 3.2);
    let warm = pulse;

    if (pointerOn) {
      const target = dist(px, py, cx, baseY - a.r * span * 0.9);
      const near = smoothstep(span * 0.42, 0, target);
      warm = max(warm, near * 0.85);
    }

    const r = a.r * span;
    const grow = 0.94 + 0.06 * cycle;
    const start = PI + a.lean + (i / ARC_N) * 0.08;
    const end = TWO_PI - a.lean - ((ARC_N - i) / ARC_N) * 0.08;

    const c = [
      lerp(SNOW_DARK[0], DAWN[0], warm),
      lerp(SNOW_DARK[1], DAWN[1], warm),
      lerp(SNOW_DARK[2], DAWN[2], warm),
    ];
    stroke(c[0], c[1], c[2], 26 + warm * 132);
    strokeWeight(a.width * (0.8 + warm * 0.7));
    const rr = r * grow;
    arc(cx, baseY, rr * 2, rr * 2, start, end, OPEN);

    // A faint echo just outside the lit arc during its pulse.
    if (pulse > 0.35) {
      stroke(DAWN[0], DAWN[1], DAWN[2], (pulse - 0.35) * 60);
      strokeWeight(0.8);
      arc(cx, baseY, rr * 2 + 7, rr * 2 + 7, start, end, OPEN);
    }
  }
  strokeWeight(1);
}

function drawField(cx, baseY, t) {
  // Snow drifts in three slow layers.
  noStroke();
  const layers = [
    { c: [58, 74, 94], amp: 0.018, y: 0.0, speed: 0.11 },
    { c: [84, 102, 124], amp: 0.014, y: 0.035, speed: 0.17 },
    { c: [112, 130, 150], amp: 0.01, y: 0.07, speed: 0.23 },
  ];
  for (let li = 0; li < layers.length; li++) {
    const L = layers[li];
    fill(L.c[0], L.c[1], L.c[2], 255);
    beginShape();
    vertex(0, height);
    for (let x = 0; x <= width; x += max(8, width / 60)) {
      const xf = x / width;
      const n = sin(xf * 6.2 + li * 1.7 + t * L.speed) * 0.5 +
        sin(xf * 13.1 - li * 0.9 + t * L.speed * 0.6) * 0.25;
      vertex(x, baseY + height * (L.y + n * L.amp));
    }
    vertex(width, height);
    endShape(CLOSE);
  }

  // The dormant mound, breathing slowly under the snow.
  const breath = sin(t * 0.42) * 0.014 + sin(t * 0.17) * 0.008;
  const mw = min(width * 0.34, height * 0.52);
  const mh = mw * 0.34 * (1 + breath);

  fill(DORMANT[0], DORMANT[1], DORMANT[2], 255);
  beginShape();
  vertex(cx - mw * 0.5, baseY + height * 0.075);
  bezierVertex(
    cx - mw * 0.46, baseY + height * 0.075 - mh * 0.72,
    cx - mw * 0.2, baseY + height * 0.075 - mh,
    cx, baseY + height * 0.075 - mh
  );
  bezierVertex(
    cx + mw * 0.2, baseY + height * 0.075 - mh,
    cx + mw * 0.46, baseY + height * 0.075 - mh * 0.72,
    cx + mw * 0.5, baseY + height * 0.075
  );
  endShape(CLOSE);

  // A soft cap of snow along the mound's shoulder.
  noFill();
  stroke(SNOW_LIGHT[0], SNOW_LIGHT[1], SNOW_LIGHT[2], 70);
  strokeWeight(max(1.2, width * 0.0016));
  arc(cx, baseY + height * 0.075, mw * 0.97, mh * 1.94, PI + 0.36, TWO_PI - 0.36, OPEN);
  stroke(SNOW_MID[0], SNOW_MID[1], SNOW_MID[2], 36);
  arc(cx, baseY + height * 0.075, mw * 0.86, mh * 1.78, PI + 0.52, TWO_PI - 0.52, OPEN);
  strokeWeight(1);

  // Exhaled breath: a few slow, faint rings rising from the mound.
  noFill();
  for (let k = 0; k < 3; k++) {
    const ph = ((t * 0.13 + k / 3) % 1);
    const bx = cx + sin(ph * 5 + k) * mw * 0.03;
    const by = baseY + height * 0.075 - mh - ph * height * 0.16;
    const rad = mw * (0.035 + ph * 0.075);
    stroke(SNOW_LIGHT[0], SNOW_LIGHT[1], SNOW_LIGHT[2], (1 - ph) * 46);
    strokeWeight(1);
    ellipse(bx, by, rad * 2, rad * 2);
  }
}

function drawTicks(cx, baseY, t) {
  // Thirty small marks for thirty winters, low on the snow.
  const y = baseY + height * 0.14;
  const span = min(width * 0.42, 460);
  noStroke();
  for (let i = 0; i < TICK_N; i++) {
    const x = cx - span * 0.5 + (i / (TICK_N - 1)) * span;
    const a = arcs[i];
    const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * a.drift + a.phase), 3.2);
    fill(
      lerp(SNOW_MID[0], DAWN[0], pulse * 0.85),
      lerp(SNOW_MID[1], DAWN[1], pulse * 0.85),
      lerp(SNOW_MID[2], DAWN[2], pulse * 0.85),
      70 + pulse * 150
    );
    const h = 5 + pulse * 12;
    rect(x - 0.75, y - h * 0.5, 1.5, h, 1);
  }
}

function drawFlakes(t) {
  noStroke();
  for (let i = 0; i < flakes.length; i++) {
    const f = flakes[i];
    let y = (f.y + t * f.vy) % 1;
    const x = ((f.x + t * f.vx + Math.sin(t * 0.5 + f.phase) * 0.008) % 1 + 1) % 1;
    fill(SNOW_LIGHT[0], SNOW_LIGHT[1], SNOW_LIGHT[2], f.a * 255);
    ellipse(x * width, y * height, f.r, f.r);
  }
}

function drawRipples() {
  noStroke();
  const now = millis();
  for (let i = ripples.length - 1; i >= 0; i--) {
    const rp = ripples[i];
    const age = (now - rp.born) / 5200;
    if (age >= 1) {
      ripples.splice(i, 1);
      continue;
    }
    const rad = age * min(width, height) * 0.7;
    for (let k = 0; k < 3; k++) {
      const rr = rad * (1 - k * 0.18);
      if (rr <= 0) continue;
      noFill();
      stroke(DAWN[0], DAWN[1], DAWN[2], (1 - age) * (1 - age) * 84 * (1 - k * 0.3));
      strokeWeight(1.4 - k * 0.3);
      ellipse(rp.x, rp.y, rr * 2, rr * 2);
    }
  }
  strokeWeight(1);
}

function drawVignette() {
  noFill();
  for (let i = 0; i < 4; i++) {
    stroke(BG[0], BG[1], BG[2], 44);
    strokeWeight(width * 0.05 * (i + 1));
    rect(0, 0, width, height);
  }
  strokeWeight(1);
}

function addRipple(x, y) {
  ripples.push({ x, y, born: millis() });
  if (ripples.length > 8) ripples.shift();
}

function mouseMoved() {
  px = mouseX;
  py = mouseY;
  pointerOn = true;
}

function mouseDragged() {
  px = mouseX;
  py = mouseY;
  pointerOn = true;
}

function mousePressed() {
  px = mouseX;
  py = mouseY;
  pointerOn = true;
  addRipple(mouseX, mouseY);
}

function touchStarted() {
  px = mouseX;
  py = mouseY;
  pointerOn = true;
  addRipple(mouseX, mouseY);
}

function touchMoved() {
  px = mouseX;
  py = mouseY;
  pointerOn = true;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}
