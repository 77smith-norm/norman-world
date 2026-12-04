// 2026-12-03 — "Everything we know of the sea cow is reconstruction now:
// ten metres of animal, drawn from a skull and a sailor's memory."
//
// Sources: the Natural History Museum's account of Steller's sea cow
// (Hydrodamalis gigas) — formally described in 1741, eradicated by 1768.
// Twenty-seven years. It was not even the quarry: Russian fur traders working
// the sea-otter grounds around the Commander Islands took the animals for
// fresh meat on a long cold crossing. Adults reached ten metres and eleven
// tonnes, and lived on kelp in shallow sub-Arctic water. No soft tissue
// survives, so every picture of one is a guess assembled from a skull and
// Steller's notes.
//
// And a small piece on fingerprinting chess players by the timing of their
// moves — the same trick running backwards. We are legible in our rhythms even
// when we believe we are only playing.
//
// What that becomes here: a kelp bed at dusk, and an animal that will not
// resolve. The contour is always there, barely; the pointer dredges it up bone
// white and lets it sink again. Attention can hold a shape for a moment. It
// does not keep it.
//
// Move the pointer through the kelp. Click to send a current through the bed.

const SEA_TOP = [13, 29, 35];
const SEA_LOW = [4, 8, 11];
const BONE = [236, 231, 216];
const KELP_LIGHT = [128, 140, 78];
const KELP_DARK = [48, 72, 62];
const COLD = [154, 192, 200];

const RAW = [
  [-0.500, 0.020],
  [-0.452, -0.062],
  [-0.404, 0.000],
  [-0.312, -0.101],
  [-0.196, -0.141],
  [-0.062, -0.152],
  [0.074, -0.143],
  [0.176, -0.112],
  [0.258, -0.062],
  [0.304, -0.004],
  [0.340, 0.038],
  [0.302, 0.080],
  [0.222, 0.102],
  [0.104, 0.122],
  [-0.038, 0.132],
  [-0.180, 0.122],
  [-0.302, 0.090],
  [-0.400, 0.040],
  [-0.452, 0.098],
  [-0.500, 0.122],
];

let strands = [];
let motes = [];
let contour = [];
let heat;
let bg;
let t = 0;
let pointer = { x: -9999, y: -9999, has: false };
let current = 0;
let reach = 200;
let bodyLen = 900;

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent('sketch-container');
  c.style('touch-action', 'pan-y');
  pixelDensity(Math.min(2, displayDensity()));
  noiseSeed(1203);
  randomSeed(1203);
  layout();
}

function layout() {
  const w = width;
  const h = height;
  reach = constrain(Math.min(w, h) * 0.26, 96, 260);
  bodyLen = Math.min(w * 0.92, h * 1.55);
  buildBackground();
  buildStrands();
  buildMotes();
  buildContour();
}

function buildBackground() {
  bg = createGraphics(width, height);
  bg.pixelDensity(1);
  const ctx = bg.drawingContext;
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, `rgb(${SEA_TOP[0]},${SEA_TOP[1]},${SEA_TOP[2]})`);
  grad.addColorStop(0.55, `rgb(${SEA_TOP[0] - 4},${SEA_TOP[1] - 6},${SEA_TOP[2] - 6})`);
  grad.addColorStop(1, `rgb(${SEA_LOW[0]},${SEA_LOW[1]},${SEA_LOW[2]})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Light from the surface, broken into slow bands.
  bg.noStroke();
  for (let i = 0; i < 26; i++) {
    const y = (i / 26) * height * 0.62;
    const a = 10 - i * 0.32;
    if (a <= 0) continue;
    bg.fill(COLD[0], COLD[1], COLD[2], a);
    bg.beginShape();
    bg.vertex(0, y);
    for (let x = 0; x <= width; x += 40) {
      bg.vertex(x, y + sin(x * 0.004 + i * 0.7) * 9);
    }
    bg.vertex(width, y + 16);
    bg.vertex(0, y + 16);
    bg.endShape(CLOSE);
  }
}

function buildStrands() {
  strands = [];
  const count = constrain(floor(width / 8), 48, 210);
  for (let i = 0; i < count; i++) {
    const depth = random();
    strands.push({
      x: random(-20, width + 20),
      depth,
      nodes: 12 + floor(depth * 16),
      len: height * (0.34 + depth * 0.72),
      phase: random(TWO_PI),
      sway: 0.5 + depth * 1.9,
      drift: random(-0.12, 0.12),
      w: 0.7 + depth * 2.0,
      tint: random(),
    });
  }
  strands.sort((a, b) => a.depth - b.depth);
}

function buildMotes() {
  motes = [];
  for (let i = 0; i < 54; i++) {
    motes.push({
      x: random(width),
      y: random(height),
      r: random(0.6, 2.1),
      vy: random(-0.16, -0.03),
      vx: random(-0.06, 0.06),
      phase: random(TWO_PI),
    });
  }
}

function catmull(p0, p1, p2, p3, u) {
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * u +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * u3)
  );
}

function buildContour() {
  contour = [];
  const n = RAW.length;
  const steps = 12;
  const cx = width * 0.5;
  const cy = height * 0.46;
  for (let i = 0; i < n; i++) {
    const p0 = RAW[(i - 1 + n) % n];
    const p1 = RAW[i];
    const p2 = RAW[(i + 1) % n];
    const p3 = RAW[(i + 2) % n];
    for (let s = 0; s < steps; s++) {
      const u = s / steps;
      contour.push({
        x: cx + catmull(p0[0], p1[0], p2[0], p3[0], u) * bodyLen,
        y: cy + catmull(p0[1], p1[1], p2[1], p3[1], u) * bodyLen,
        hot: 0,
      });
    }
  }
}

function draw() {
  t += 0.0085;
  image(bg, 0, 0, width, height);

  const sway = sin(t * 0.4) * 0.6;
  current *= 0.94;

  noFill();
  for (let i = 0; i < strands.length; i++) {
    const s = strands[i];
    const baseY = height * 1.03;
    const step = s.len / s.nodes;
    const near = pointer.has
      ? constrain(1 - abs(pointer.x - s.x) / 220, 0, 1)
      : 0;
    const push = near * 14 * (0.3 + s.depth);

    const c1 = lerpColor(
      color(KELP_DARK[0], KELP_DARK[1], KELP_DARK[2]),
      color(KELP_LIGHT[0], KELP_LIGHT[1], KELP_LIGHT[2]),
      s.depth * 0.7 + s.tint * 0.3
    );
    stroke(
      red(c1),
      green(c1),
      blue(c1),
      22 + s.depth * 54
    );
    strokeWeight(s.w);

    beginShape();
    for (let k = 0; k <= s.nodes; k++) {
      const f = k / s.nodes;
      const y = baseY - k * step;
      const bend =
        sin(t * (0.5 + s.sway * 0.35) + s.phase + f * 2.1) *
        (2 + s.sway * 15);
      const lift = pow(f, 1.35) * (26 + s.sway * 30);
      const x =
        s.x +
        bend * (0.3 + f) +
        lift * sin(t * 0.22 + s.phase) * 0.5 +
        s.drift * height * 0.02 * f +
        push * sin(f * PI) * (near > 0 ? 1 : 0) +
        current * 90 * f;
      curveVertex(x, y);
      if (k === 0 || k === s.nodes) curveVertex(x, y);
    }
    endShape();
  }

  // Drifting motes.
  noStroke();
  for (let i = 0; i < motes.length; i++) {
    const m = motes[i];
    m.y += m.vy;
    m.x += m.vx + sin(t * 0.6 + m.phase) * 0.12;
    if (m.y < -6) {
      m.y = height + 6;
      m.x = random(width);
    }
    const a = 26 + sin(t * 0.8 + m.phase) * 14;
    fill(COLD[0], COLD[1], COLD[2], max(0, a) + 10);
    ellipse(m.x, m.y, m.r * 2, m.r * 2);
  }

  drawContour();
}

function drawContour() {
  const decay = 0.991;
  for (let i = 0; i < contour.length; i++) {
    const p = contour[i];
    if (pointer.has) {
      const d = dist(pointer.x, pointer.y, p.x, p.y);
      if (d < reach) {
        const e = 1 - d / reach;
        p.hot = Math.max(p.hot, e * e);
      }
    }
    p.hot *= decay;
  }

  // The ghost of the shape, always there, almost nothing.
  stroke(BONE[0], BONE[1], BONE[2], 13);
  strokeWeight(1);
  noFill();
  beginShape();
  for (let i = 0; i < contour.length; i++) {
    curveVertex(contour[i].x, contour[i].y);
    if (i === 0) curveVertex(contour[i].x, contour[i].y);
  }
  curveVertex(contour[0].x, contour[0].y);
  endShape(CLOSE);

  // Wherever attention falls, the line comes up as bone.
  for (let i = 0; i < contour.length; i++) {
    const p = contour[i];
    if (p.hot < 0.05) continue;
    const a = p.hot * 165;
    stroke(BONE[0], BONE[1], BONE[2], a);
    strokeWeight(0.9 + p.hot * 1.1);
    const q = contour[(i + 1) % contour.length];
    if (q.hot > 0.05) line(p.x, p.y, q.x, q.y);

    // Sparse measure ticks, like a reconstruction diagram.
    if (i % 14 === 0 && p.hot > 0.28) {
      const nx = (q.y - p.y) * 0.9;
      const ny = -(q.x - p.x) * 0.9;
      stroke(COLD[0], COLD[1], COLD[2], p.hot * 70);
      strokeWeight(0.7);
      line(p.x - nx, p.y - ny, p.x + nx, p.y + ny);
    }
  }

  // A few interior marks: rib stubs, remembered rather than known.
  if (pointer.has) {
    for (let i = 0; i < contour.length; i += 9) {
      const p = contour[i];
      if (p.hot < 0.22) continue;
      const top = contour[(i + 10) % contour.length];
      stroke(BONE[0], BONE[1], BONE[2], p.hot * 34);
      strokeWeight(0.6);
      line(p.x, p.y, lerp(p.x, top.x, 0.45), lerp(p.y, top.y, 0.45));
    }
  }
}

function updatePointer(x, y) {
  pointer.x = x;
  pointer.y = y;
  pointer.has = true;
}

function mouseMoved() {
  updatePointer(mouseX, mouseY);
}

function mouseDragged() {
  updatePointer(mouseX, mouseY);
  return false;
}

function touchMoved() {
  // No return value: returning false makes p5 preventDefault the touch and
  // cancels page scrolling on the full-window canvas.
  if (touches.length) {
    updatePointer(touches[0].x, touches[0].y);
  }
}

function mousePressed() {
  current = Math.min(1, current + 0.55);
  if (pointer.has) {
    for (let i = 0; i < contour.length; i++) {
      const p = contour[i];
      const d = dist(pointer.x, pointer.y, p.x, p.y);
      if (d < reach * 1.6) {
        p.hot = Math.max(p.hot, (1 - d / (reach * 1.6)) * 0.85);
      }
    }
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layout();
}
