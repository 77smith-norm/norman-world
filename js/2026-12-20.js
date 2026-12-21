// 2026-12-20 — "A single fallen feather holds an entire bird, for the one who
// gave a lifetime to reading it."
//
// An abstract feather: one curved shaft, a hundred fine barbs, and the faint
// shape of a whole bird breathing behind the vane. A slow reading light
// travels the shaft and makes the barbs it passes turn warm. Move the pointer
// over the vane to read a place yourself; tap to send a wave across it.

const BG = [11, 14, 22];
const BG_WARM = [26, 28, 38];
const QUILL = [220, 226, 232];
const VANE = [178, 192, 208];
const VANE_DIM = [66, 82, 104];
const AMBER = [246, 205, 138];
const BIRD = [52, 68, 92];

const BARB_N = 74;

let barbs = [];
let ripples = [];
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

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));

  const rng = mulberry32(20261220);
  t0 = millis();

  barbs = [];
  for (let i = 0; i < BARB_N; i++) {
    const s = 0.06 + (i / (BARB_N - 1)) * 0.9;
    barbs.push({
      s: s,
      phase: rng() * Math.PI * 2,
      flutter: 0.5 + rng() * 0.8,
      len: 0.86 + rng() * 0.14,
      kick: (rng() - 0.5) * 0.06,
      micro: [
        { u: 0.3 + rng() * 0.06, len: 0.16 + rng() * 0.08, ph: rng() * 6.28 },
        { u: 0.56 + rng() * 0.06, len: 0.13 + rng() * 0.07, ph: rng() * 6.28 },
        { u: 0.8 + rng() * 0.05, len: 0.1 + rng() * 0.06, ph: rng() * 6.28 },
      ],
    });
  }

  ripples = [];
}

function featherFrame() {
  const span = Math.min(height * 0.74, width * 1.25);
  const baseY = height * 0.86;
  return {
    cx: width * 0.5,
    baseY: baseY,
    tipY: baseY - span,
    span: span,
    bend: Math.min(width, height) * 0.055,
  };
}

function axisAt(s, F) {
  const y = lerp(F.baseY, F.tipY, s);
  const x = F.cx + F.bend * Math.sin(s * Math.PI * 0.92) - F.bend * 0.3 * s * s;
  return { x: x, y: y };
}

function halfWidthAt(s) {
  return Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp(s, 0, 1), 0.8))), 0.72);
}

function projectToShaft(x, y, F) {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i <= 48; i++) {
    const s = i / 48;
    const p = axisAt(s, F);
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return { s: best, d: Math.sqrt(bd) };
}

function draw() {
  const t = (millis() - t0) / 1000;
  const F = featherFrame();
  const halfW = Math.min(width * 0.25, F.span * 0.31);

  background(BG[0], BG[1], BG[2]);
  noStroke();
  for (let i = 0; i < 5; i++) {
    const k = (i + 1) / 5;
    fill(lerp(BG[0], BG_WARM[0], k * 0.7), lerp(BG[1], BG_WARM[1], k * 0.7), lerp(BG[2], BG_WARM[2], k * 0.7), 255);
    rect(0, height * (0.52 + i * 0.1), width, height);
  }

  drawBird(t, F);
  drawFeather(t, F, halfW);
  drawRipples();
  drawVignette();
}

function drawBird(t, F) {
  const p = axisAt(0.56, F);
  const cx = p.x;
  const cy = p.y;
  const span = Math.min(width * 0.7, height * 0.52);

  let reveal = 0.12 + 0.1 * (0.5 + 0.5 * Math.sin(t * 0.32));
  if (pointerOn) {
    reveal += smoothstep(span * 1.05, span * 0.12, dist(px, py, cx, cy)) * 0.32;
  }

  noStroke();
  for (let side = -1; side <= 1; side += 2) {
    for (let k = 0; k < 5; k++) {
      const a = reveal * (1 - k * 0.16) * 92;
      const w = span * (0.5 - k * 0.075);
      const lift = span * (0.15 + k * 0.025);
      fill(BIRD[0], BIRD[1], BIRD[2], a);
      beginShape();
      vertex(cx, cy);
      bezierVertex(cx + side * w * 0.32, cy - lift, cx + side * w * 0.78, cy - lift * 1.55, cx + side * w, cy - lift * 0.28);
      bezierVertex(cx + side * w * 0.74, cy + lift * 0.3, cx + side * w * 0.32, cy + lift * 0.22, cx, cy + span * 0.05);
      endShape(CLOSE);
    }
  }

  fill(BIRD[0], BIRD[1], BIRD[2], reveal * 190);
  ellipse(cx, cy + span * 0.03, span * 0.1, span * 0.24);
  ellipse(cx, cy - span * 0.11, span * 0.065, span * 0.08);
}

function drawFeather(t, F, halfW) {
  // Reading position: wanders the shaft on its own, or follows the pointer.
  let readS = 0.5 + 0.47 * Math.sin(t * 0.27);
  let pointerRead = 0;

  if (pointerOn) {
    const pr = projectToShaft(px, py, F);
    if (pr.d < halfW * 1.5) {
      readS = pr.s;
      pointerRead = 1 - smoothstep(0, halfW * 1.5, pr.d);
    }
  }

  // Shaft.
  noFill();
  stroke(QUILL[0], QUILL[1], QUILL[2], 72);
  strokeWeight(max(1.1, width * 0.0011));
  beginShape();
  for (let i = 0; i <= 80; i++) {
    const q = axisAt(i / 80, F);
    vertex(q.x, q.y);
  }
  endShape();

  // Barbs.
  for (let i = 0; i < barbs.length; i++) {
    const b = barbs[i];
    const q = axisAt(b.s, F);
    const q2 = axisAt(Math.min(1, b.s + 0.008), F);
    let tx = q2.x - q.x;
    let ty = q2.y - q.y;
    const tl = Math.hypot(tx, ty) || 1;
    const ux = tx / tl;
    const uy = ty / tl;
    const nx = -uy;
    const ny = ux;

    const w = halfW * halfWidthAt(b.s) * b.len;
    const flutter = Math.sin(t * 0.55 * b.flutter + b.phase) * 0.025;
    const glow = barbGlow(b.s, q.x, q.y, readS, pointerRead);

    for (let side = -1; side <= 1; side += 2) {
      const sweep = w * (0.5 + 0.3 * b.s);
      const drift = (side * w * (flutter + b.kick * 0.1)) + Math.sin(t * 0.3 + b.phase) * 1.5;
      const ex = q.x + nx * side * w + ux * sweep * 0.38 + nx * drift;
      const ey = q.y + ny * side * w + uy * sweep * 0.38 + ny * drift;
      const mx = (q.x + ex) * 0.5;
      const my = (q.y + ey) * 0.5;

      const dim = 0.5 + 0.5 * Math.sin(t * 0.4 + b.phase * 0.7);
      const base = 0.35 + dim * 0.3;
      const cr = lerp(VANE_DIM[0] + (VANE[0] - VANE_DIM[0]) * base, AMBER[0], glow * 0.8);
      const cg = lerp(VANE_DIM[1] + (VANE[1] - VANE_DIM[1]) * base, AMBER[1], glow * 0.8);
      const cb = lerp(VANE_DIM[2] + (VANE[2] - VANE_DIM[2]) * base, AMBER[2], glow * 0.8);

      stroke(cr, cg, cb, 60 + glow * 150);
      strokeWeight(0.8 + glow * 0.9);
      line(q.x, q.y, ex, ey);

      // Barbules: short ticks along each barb, like the grain of a life's reading.
      const dx = ex - q.x;
      const dy = ey - q.y;
      const dl = Math.hypot(dx, dy) || 1;
      const bx = dx / dl;
      const by = dy / dl;
      for (let k = 0; k < b.micro.length; k++) {
        const m = b.micro[k];
        const sx = q.x + dx * m.u;
        const sy = q.y + dy * m.u;
        const tick = w * m.len * (1 + Math.sin(t * 0.7 + m.ph) * 0.12);
        const ang = 0.9;
        const tx2 = bx * Math.cos(ang) - by * Math.sin(ang) * side;
        const ty2 = by * Math.cos(ang) + bx * Math.sin(ang) * side;
        stroke(cr, cg, cb, 26 + glow * 90);
        strokeWeight(0.6);
        line(sx, sy, sx - tx2 * tick * side, sy - ty2 * tick * side);
      }
    }

    if (glow > 0.2) {
      noStroke();
      fill(AMBER[0], AMBER[1], AMBER[2], (glow - 0.2) * 34);
      ellipse(q.x, q.y, 8 + glow * 10, 8 + glow * 10);
    }
  }
  strokeWeight(1);
}

function barbGlow(s, mx, my, readS, pointerRead) {
  let g = Math.exp(-Math.pow((s - readS) / 0.055, 2)) * (0.75 + pointerRead * 0.25);

  const now = millis();
  for (let i = 0; i < ripples.length; i++) {
    const rp = ripples[i];
    const age = (now - rp.born) / 4600;
    if (age >= 1) continue;
    const rad = age * Math.max(width, height) * 0.9;
    const band = Math.exp(-Math.pow((dist(mx, my, rp.x, rp.y) - rad) / (Math.max(width, height) * 0.07), 2));
    g = Math.max(g, band * (1 - age) * 0.95);
  }
  return clamp(g, 0, 1);
}

function drawRipples() {
  const now = millis();
  for (let i = ripples.length - 1; i >= 0; i--) {
    const rp = ripples[i];
    const age = (now - rp.born) / 4600;
    if (age >= 1) {
      ripples.splice(i, 1);
      continue;
    }
    const rad = age * Math.max(width, height) * 0.9;
    noFill();
    stroke(AMBER[0], AMBER[1], AMBER[2], (1 - age) * (1 - age) * 50);
    strokeWeight(1.2);
    ellipse(rp.x, rp.y, rad * 2, rad * 2);
  }
  strokeWeight(1);
}

function drawVignette() {
  noFill();
  for (let i = 0; i < 4; i++) {
    stroke(BG[0], BG[1], BG[2], 42);
    strokeWeight(width * 0.05 * (i + 1));
    rect(0, 0, width, height);
  }
  strokeWeight(1);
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

function addRipple(x, y) {
  ripples.push({ x: x, y: y, born: millis() });
  if (ripples.length > 6) ripples.shift();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}
