// 2026-12-17 — "Someone is always making a little room — a map, a font, a
// device — so the rest of us can find each other."
//
// A quiet map of small rooms. Soft contour lines drift like a city under a
// lamp; scattered nodes warm and open like tables set for someone. Vertical
// streaks blur the field like an astigmatic eye and clear near the pointer.
// Click anywhere to set a new little room and a path to its nearest neighbor.

const BG = [13, 16, 22];
const PAPER = [238, 228, 206];
const AMBER = [232, 176, 106];
const SAGE = [138, 158, 118];
const BLUE = [86, 112, 138];
const INK = [22, 28, 38];

const NODE_N = 12;
const LINES = 16;
const STREAKS = 150;
const MAX_NODES = 20;

let nodes = [];
let edges = [];
let lines = [];
let streaks = [];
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

  const rng = mulberry32(20261217);

  lines = [];
  for (let i = 0; i < LINES; i++) {
    const u = i / (LINES - 1);
    lines.push({
      base: 0.06 + u * 0.88,
      amp: 8 + rng() * 30,
      phase: rng() * Math.PI * 2,
      drift: 0.05 + rng() * 0.12,
      alpha: 10 + rng() * 22,
      weight: 0.5 + rng() * 1.1,
      warm: rng() < 0.28,
    });
  }

  nodes = [];
  for (let i = 0; i < NODE_N; i++) {
    nodes.push(makeNode(rng, 0.1 + rng() * 0.8, 0.14 + rng() * 0.72));
  }
  rebuildEdges();

  streaks = [];
  for (let i = 0; i < STREAKS; i++) {
    streaks.push({
      x: rng(),
      y: rng(),
      len: 0.02 + rng() * 0.06,
      speed: 0.002 + rng() * 0.006,
      alpha: 8 + rng() * 18,
      phase: rng() * Math.PI * 2,
      warm: rng() < 0.35,
    });
  }

  t0 = millis();
}

function makeNode(rng, xf, yf) {
  return {
    xf,
    yf,
    bornAt: rng() * 5200,
    size: 0.75 + rng() * 0.7,
    tone: rng(),
    phase: rng() * Math.PI * 2,
  };
}

function rebuildEdges() {
  edges = [];
  const seen = {};
  for (let i = 0; i < nodes.length; i++) {
    const order = [];
    for (let j = 0; j < nodes.length; j++) {
      if (i === j) continue;
      const dx = nodes[i].xf - nodes[j].xf;
      const dy = (nodes[i].yf - nodes[j].yf) * (height / Math.max(width, 1));
      order.push({ j, d: dx * dx + dy * dy });
    }
    order.sort((a, b) => a.d - b.d);
    for (let k = 0; k < Math.min(2, order.length); k++) {
      const j = order[k].j;
      const key = i < j ? `${i}:${j}` : `${j}:${i}`;
      if (!seen[key]) {
        seen[key] = true;
        edges.push({
          a: Math.min(i, j),
          b: Math.max(i, j),
          seed: (i * 37 + j * 91) % 100 / 100,
          bend: (((i * 13 + j * 7) % 11) - 5) * 6,
        });
      }
    }
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  pointerX = constrain(pointerX, 0, width);
  pointerY = constrain(pointerY, 0, height);
}

function draw() {
  background(BG[0], BG[1], BG[2]);
  const t = millis() - t0;

  drawGlow(t);
  drawContours(t);
  drawEdges(t);
  drawStreaks(t);
  drawNodes(t);
  drawVignette();
}

function drawGlow(t) {
  noStroke();
  const pulse = 0.5 + 0.5 * Math.sin(t * 0.0002);
  for (let i = 0; i < 4; i++) {
    const x = width * (0.18 + i * 0.22);
    const y = height * (0.42 + 0.1 * Math.sin(t * 0.00011 + i * 1.3));
    const r = max(width, height) * (0.3 + i * 0.02);
    for (let k = 4; k >= 1; k--) {
      fill(INK[0], INK[1], INK[2], 26 + pulse * 4);
      ellipse(x, y, r * (k / 4), r * (k / 4));
    }
  }
  // warm lamp pool near center
  for (let k = 5; k >= 1; k--) {
    fill(AMBER[0], AMBER[1], AMBER[2], (3 + pulse * 2) / k * 1.6);
    ellipse(width * 0.5, height * 0.45, width * 0.55 * (k / 5), height * 0.55 * (k / 5));
  }
}

function drawContours(t) {
  noFill();
  for (const l of lines) {
    const baseY = height * l.base;
    const c = l.warm ? AMBER : BLUE;
    stroke(c[0], c[1], c[2], l.alpha);
    strokeWeight(l.weight);
    beginShape();
    for (let x = -20; x <= width + 20; x += 26) {
      const y = baseY
        + Math.sin(x * 0.0042 + l.phase + t * 0.00012 * l.drift) * l.amp
        + Math.sin(x * 0.0011 + l.phase * 2 + t * 0.00006) * l.amp * 0.55;
      vertex(x, y);
    }
    endShape();
  }
}

function nodePos(n) {
  return [n.xf * width, n.yf * height];
}

function drawEdges(t) {
  for (const e of edges) {
    const [ax, ay] = nodePos(nodes[e.a]);
    const [bx, by] = nodePos(nodes[e.b]);
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const dx = bx - ax;
    const dy = by - ay;
    const d = Math.max(1, Math.hypot(dx, dy));
    const cx = mx - (dy / d) * e.bend;
    const cy = my + (dx / d) * e.bend;

    noFill();
    stroke(SAGE[0], SAGE[1], SAGE[2], 30);
    strokeWeight(0.75);
    beginShape();
    for (let k = 0; k <= 20; k++) {
      const u = k / 20;
      const x = (1 - u) * (1 - u) * ax + 2 * (1 - u) * u * cx + u * u * bx;
      const y = (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * cy + u * u * by;
      vertex(x, y);
    }
    endShape();

    // traveling bead of attention along the path
    const u = (t * 0.000045 + e.seed) % 1;
    const bx2 = (1 - u) * (1 - u) * ax + 2 * (1 - u) * u * cx + u * u * bx;
    const by2 = (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * cy + u * u * by;
    const a = 40 + 50 * Math.sin(u * Math.PI);
    noStroke();
    fill(PAPER[0], PAPER[1], PAPER[2], a);
    circle(bx2, by2, 1.6);
  }
}

function drawStreaks(t) {
  strokeWeight(1.2);
  for (const s of streaks) {
    let y = (s.y + t * 0.00001 * s.speed * 60) % 1;
    if (y < 0) y += 1;
    const x = s.x * width + Math.sin(t * 0.0003 + s.phase) * 6;
    const yPx = y * height;
    const near = pointerOn
      ? max(0, 1 - dist(pointerX, pointerY, x, yPx) / (min(width, height) * 0.3))
      : 0;
    const a = s.alpha * (1 - near * 0.92) * (0.65 + 0.35 * Math.sin(t * 0.0005 + s.phase));
    const c = s.warm ? AMBER : BLUE;
    stroke(c[0], c[1], c[2], max(0, a));
    line(x, yPx - (s.len * height) / 2, x + 1.5, yPx + (s.len * height) / 2);
  }
}

function drawNodes(t) {
  for (const n of nodes) {
    const open = easeOut((t - n.bornAt) / 4200);
    if (open <= 0) continue;
    const [px, py] = nodePos(n);
    const near = pointerOn
      ? max(0, 1 - dist(pointerX, pointerY, px, py) / (min(width, height) * 0.28))
      : 0;
    const breathe = 0.5 + 0.5 * Math.sin(t * 0.0004 + n.phase);
    const scale = (0.75 + 0.55 * n.size) * (0.55 + 0.45 * open) * (1 + near * 0.35);
    const warm = 0.45 + 0.3 * n.tone + 0.35 * near;
    const r = 9 * scale;

    noStroke();
    for (let k = 3; k >= 1; k--) {
      fill(AMBER[0], AMBER[1], AMBER[2], (5 + warm * 6) / k);
      circle(px, py, r * (3.2 + k * 1.4) * (1 + breathe * 0.05));
    }

    // the little room: a rounded square that opens like a table set for someone
    const side = r * (1.6 + near * 0.5);
    rectMode(CENTER);
    stroke(PAPER[0], PAPER[1], PAPER[2], 70 + warm * 90);
    strokeWeight(1);
    fill(PAPER[0], PAPER[1], PAPER[2], 18 + warm * 30);
    rect(px, py, side, side, 2.5 * scale);
    rectMode(CORNER);

    // warm core and tiny cross like a pin on a map
    noStroke();
    fill(AMBER[0], AMBER[1], AMBER[2], 160 + warm * 60);
    circle(px, py, 3.2 * scale);
    fill(PAPER[0], PAPER[1], PAPER[2], 150);
    circle(px, py, 1.2 * scale);
  }
}

function drawVignette() {
  noFill();
  for (let i = 0; i < 4; i++) {
    stroke(BG[0], BG[1], BG[2], 40);
    strokeWeight(width * 0.06 * (i + 1));
    rect(0, 0, width, height);
  }
  strokeWeight(1);
}

function addRoom(x, y) {
  const rng = mulberry32(Math.floor(x * 31 + y * 17 + millis()));
  const n = makeNode(rng, constrain(x / width, 0.07, 0.93), constrain(y / height, 0.1, 0.9));
  n.bornAt = 0;
  nodes.push(n);
  if (nodes.length > MAX_NODES) nodes.shift();
  rebuildEdges();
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

function mousePressed() {
  pointerX = mouseX;
  pointerY = mouseY;
  pointerOn = true;
  addRoom(mouseX, mouseY);
}

function touchStarted() {
  pointerX = mouseX;
  pointerY = mouseY;
  pointerOn = true;
  addRoom(mouseX, mouseY);
}

function touchMoved() {
  pointerX = mouseX;
  pointerY = mouseY;
  pointerOn = true;
}
