// 2026-12-24 — "The wall is gone, but the paint still remembers where it stood."
//
// A field of concrete slabs holds a wall's shape. The slabs breathe in and out
// of existence on their own slow phases, while the painted marks — arcs, tags,
// blobs of colour — stay behind, floating where the wall used to be. A faint
// outline keeps the old silhouette. Move the pointer to make the concrete
// remember itself; tap to leave a new mark that settles into the paint.

const BG = [12, 12, 14];
const BG_LOW = [24, 22, 22];
const CONCRETE = [126, 122, 116];
const CONCRETE_DARK = [74, 71, 67];
const SEAM = [36, 34, 32];
const GHOST = [150, 146, 138];
const PAINT = [
  [232, 96, 84],
  [86, 178, 170],
  [240, 196, 92],
  [96, 132, 214],
  [206, 108, 176],
  [238, 232, 220],
];

const COLS = 13;
const ROWS = 5;
const MARKS = 84;

let slabs = [];
let marks = [];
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

function wallGeometry() {
  const w = Math.min(width * 0.56, height * 0.72);
  const h = Math.min(height * 0.7, w * 1.15);
  return { x: width * 0.5 - w * 0.5, y: height * 0.5 - h * 0.5, w: w, h: h };
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));

  const rng = mulberry32(20261224);
  t0 = millis();

  slabs = [];
  for (let i = 0; i < COLS; i++) {
    for (let j = 0; j < ROWS; j++) {
      slabs.push({
        i: i,
        j: j,
        ph: rng() * 6.28,
        rate: 0.05 + rng() * 0.07,
        bias: rng(),
        dx: (rng() - 0.5) * 0.05,
        dy: (rng() - 0.5) * 0.03,
        tone: 0.82 + rng() * 0.3,
      });
    }
  }

  marks = [];
  for (let k = 0; k < MARKS; k++) {
    const kind = rng();
    marks.push({
      u: rng(),
      v: rng(),
      kind: kind < 0.42 ? "arc" : kind < 0.74 ? "tag" : "blob",
      color: PAINT[Math.floor(rng() * PAINT.length)],
      size: 0.03 + rng() * 0.09,
      ph: rng() * 6.28,
      drift: (rng() - 0.5) * 0.02,
      weight: 1.2 + rng() * 2.6,
      born: 0,
    });
  }
}

function drawBackdrop() {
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

function slabPresence(s, t) {
  // Slow, uneven remembering: each slab fades in and out on its own clock.
  const wave = 0.5 + 0.5 * Math.sin(t * s.rate * 6.28 + s.ph);
  let p = smoothstep(0.18, 0.72, wave * 0.7 + s.bias * 0.3);
  if (pointerOn) {
    const g = wallGeometry();
    const cx = g.x + ((s.i + 0.5) / COLS) * g.w;
    const cy = g.y + ((s.j + 0.5) / ROWS) * g.h;
    const d = dist(px, py, cx, cy);
    p = Math.max(p, 1 - smoothstep(0, g.w * 0.34, d));
  }
  return p;
}

function drawWall() {
  const g = wallGeometry();
  const t = (millis() - t0) / 1000;
  const cw = g.w / COLS;
  const ch = g.h / ROWS;

  // ghost silhouette: the shape the wall keeps even when it is gone
  noFill();
  stroke(GHOST[0], GHOST[1], GHOST[2], 46);
  strokeWeight(1);
  rect(g.x, g.y, g.w, g.h);

  for (let n = 0; n < slabs.length; n++) {
    const s = slabs[n];
    const p = slabPresence(s, t);
    if (p < 0.02) continue;
    const x = g.x + s.i * cw + s.dx * g.w * (1 - p);
    const y = g.y + s.j * ch + s.dy * g.h * (1 - p);
    const tone = s.tone * (0.7 + 0.3 * p);
    noStroke();
    fill(
      CONCRETE[0] * tone,
      CONCRETE[1] * tone,
      CONCRETE[2] * tone,
      30 + 150 * p
    );
    rect(x + 0.5, y + 0.5, cw - 1, ch - 1);

    // seam shadow along the top edge of each slab
    stroke(SEAM[0], SEAM[1], SEAM[2], 90 * p);
    strokeWeight(1);
    line(x, y, x + cw, y);
  }

  // ground shadow where the wall stood
  stroke(CONCRETE_DARK[0], CONCRETE_DARK[1], CONCRETE_DARK[2], 70);
  strokeWeight(1.5);
  line(g.x - g.w * 0.06, g.y + g.h + 8, g.x + g.w * 1.06, g.y + g.h + 8);
}

function drawMarks() {
  const g = wallGeometry();
  const t = (millis() - t0) / 1000;

  for (let n = 0; n < marks.length; n++) {
    const m = marks[n];
    const pulse = 0.5 + 0.5 * Math.sin(t * 0.7 + m.ph);
    const age = m.born ? smoothstep(0, 1.2, (millis() - m.born) / 1000) : 1;
    const x = g.x + m.u * g.w + Math.sin(t * 0.12 + m.ph) * m.drift * g.w;
    const y = g.y + m.v * g.h + Math.cos(t * 0.1 + m.ph) * m.drift * g.h * 0.6;
    const s = m.size * g.w;
    const a = (120 + 90 * pulse) * age;
    const col = m.color;

    stroke(col[0], col[1], col[2], a);
    strokeWeight(m.weight);
    noFill();

    if (m.kind === "arc") {
      const a0 = m.ph + t * 0.05;
      arc(x, y, s * 2, s * 1.5, a0, a0 + 2.1 + 0.5 * pulse);
    } else if (m.kind === "tag") {
      beginShape();
      for (let k = 0; k <= 5; k++) {
        const u = k / 5;
        vertex(
          x + (u - 0.5) * s * 2.2,
          y + Math.sin(u * 5.2 + m.ph + t * 0.3) * s * 0.55
        );
      }
      endShape();
    } else {
      noStroke();
      fill(col[0], col[1], col[2], a * 0.42);
      circle(x, y, s * (1.1 + 0.2 * pulse));
    }
  }
}

function drawTaps() {
  const now = millis();
  for (let i = taps.length - 1; i >= 0; i--) {
    const tp = taps[i];
    const age = (now - tp.at) / 1000;
    if (age > 3.2) {
      taps.splice(i, 1);
      continue;
    }
    const grow = smoothstep(0, 0.9, age);
    const fade = 1 - smoothstep(1.4, 3.2, age);
    const r = 12 + grow * 90;
    stroke(tp.color[0], tp.color[1], tp.color[2], 150 * fade);
    strokeWeight(1.4);
    noFill();
    circle(tp.x, tp.y, r * 2);
    stroke(tp.color[0], tp.color[1], tp.color[2], 70 * fade);
    circle(tp.x, tp.y, r * 1.3);
  }
}

function drawPointerGlow() {
  if (!pointerOn) return;
  const g = wallGeometry();
  const t = (millis() - t0) / 1000;
  noStroke();
  for (let k = 4; k > 0; k--) {
    const r = g.w * 0.09 * k;
    fill(240, 226, 200, 5 + 3 * Math.sin(t * 1.2 + k));
    circle(px, py, r * 2);
  }
}

function draw() {
  drawBackdrop();
  drawPointerGlow();
  drawWall();
  drawMarks();
  drawTaps();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function pointerMoved(x, y) {
  px = x;
  py = y;
  pointerOn = true;
}

function mouseMoved() {
  pointerMoved(mouseX, mouseY);
}

function touchMoved() {
  pointerMoved(mouseX, mouseY);
}

function mousePressed() {
  const g = wallGeometry();
  const inside =
    mouseX > g.x - g.w * 0.1 &&
    mouseX < g.x + g.w * 1.1 &&
    mouseY > g.y - g.h * 0.1 &&
    mouseY < g.y + g.h * 1.1;
  if (!inside) return;
  const col = PAINT[Math.floor(random(PAINT.length))];
  taps.push({ x: mouseX, y: mouseY, at: millis(), color: col });
  marks.push({
    u: constrain((mouseX - g.x) / g.w, 0, 1),
    v: constrain((mouseY - g.y) / g.h, 0, 1),
    kind: random() < 0.5 ? "arc" : "tag",
    color: col,
    size: 0.05 + random() * 0.06,
    ph: random() * 6.28,
    drift: (random() - 0.5) * 0.02,
    weight: 1.6 + random() * 2.2,
    born: millis(),
  });
  if (marks.length > MARKS + 40) marks.shift();
}

function touchStarted() {
  mousePressed();
}
