// 2027-01-01 — "Two hundred hours is all it takes to become someone's friend,
// and every one of them is spent at the same table."
//
// A long table under a low lamp. Bright specks come down out of the dark, one
// every second or so, and each one lands on the wood and leaves a small lit
// mark where it lands. Nothing hurries, nothing is counted out loud. After a
// while the marks have made a wide quiet patch in the middle of the table, and
// the lamp above it seems a little warmer for it.
//
// Move the pointer: a lamplight moves with it and the falling specks lean
// toward the glow.

const SEED = 20270101;

const BG_TOP = [247, 236, 214];
const BG_MID = [228, 206, 172];
const BG_BOT = [196, 165, 124];
const WOOD_DARK = [62, 42, 26];
const WOOD_MID = [116, 79, 44];
const WOOD_HIGH = [168, 121, 70];
const LAMP = [255, 224, 160];
const AMBER = [255, 186, 88];
const AMBER_HOT = [255, 236, 196];
const INK = [49, 38, 27];

let W = 0;
let H = 0;
let bgG, woodG;
let dots = [];
let table = { y: 0, h: 0 };
let t0 = 0;

function rngFrom(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rgba(c, a) {
  return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")";
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  t0 = millis();
  layOut();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layOut();
}

function layOut() {
  W = width;
  H = height;

  table.h = Math.max(72, H * 0.17);
  table.y = H * 0.62;

  buildBackdrop();
  buildTable();
  buildDots();
}

function buildBackdrop() {
  bgG = createGraphics(W, H);
  bgG.pixelDensity(1);
  const ctx = bgG.drawingContext;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, rgba(BG_TOP, 1));
  g.addColorStop(0.55, rgba(BG_MID, 1));
  g.addColorStop(1, rgba(BG_BOT, 1));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // uneven wash of lamplight across the wall behind the table
  const brng = rngFrom(SEED + 3);
  for (let i = 0; i < 12; i++) {
    const cx = brng() * W;
    const cy = brng() * H * 0.6;
    const r = Math.min(W, H) * (0.2 + brng() * 0.4);
    const a = 0.04 + brng() * 0.07;
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    rg.addColorStop(0, rgba(brng() > 0.45 ? BG_TOP : BG_BOT, a));
    rg.addColorStop(1, rgba(BG_BOT, 0));
    ctx.fillStyle = rg;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
}

function buildTable() {
  woodG = createGraphics(W, H);
  woodG.pixelDensity(1);
  const ctx = woodG.drawingContext;
  const y0 = table.y;
  const y1 = Math.min(H, table.y + table.h);
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, rgba(WOOD_HIGH, 1));
  g.addColorStop(0.12, rgba(WOOD_MID, 1));
  g.addColorStop(1, rgba(WOOD_DARK, 1));
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, W, y1 - y0);

  // grain: long slow horizontal strokes
  const grng = rngFrom(SEED + 11);
  for (let i = 0; i < 70; i++) {
    const y = y0 + grng() * (y1 - y0);
    const a = 0.03 + grng() * 0.06;
    ctx.strokeStyle = grng() > 0.5 ? rgba(WOOD_DARK, a) : rgba(WOOD_HIGH, a * 0.9);
    ctx.lineWidth = 0.6 + grng() * 2.4;
    ctx.beginPath();
    ctx.moveTo(-20, y);
    ctx.bezierCurveTo(W * 0.3, y + (grng() - 0.5) * 6, W * 0.7, y + (grng() - 0.5) * 6, W + 20, y);
    ctx.stroke();
  }

  // the near edge of the table: a thin lit line
  ctx.strokeStyle = rgba(LAMP, 0.22);
  ctx.lineWidth = Math.max(1, H / 900);
  ctx.beginPath();
  ctx.moveTo(0, y0 + 0.5);
  ctx.lineTo(W, y0 + 0.5);
  ctx.stroke();
}

function buildDots() {
  dots = [];
  const rng = rngFrom(SEED + 29);
  const count = 240;
  const span = 330; // seconds over which the hours arrive

  for (let i = 0; i < count; i++) {
    // land somewhere near the middle of the table, never quite the same place
    const gauss = (rng() + rng() + rng()) / 3;
    const lx = W * (0.14 + gauss * 0.72);
    const depth = 0.06 + rng() * 0.7;
    dots.push({
      landX: lx,
      landY: table.y + table.h * depth,
      start: (i / count) * span + rng() * 2.4,
      fall: 5.5 + rng() * 5.5,
      sway: W * (0.005 + rng() * 0.03),
      swayPhase: rng() * Math.PI * 2,
      swayRate: 0.18 + rng() * 0.5,
      size: 1.1 + rng() * 1.7,
      warm: rng(),
    });
  }
  dots.sort(function (a, b) {
    return a.start - b.start;
  });
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - x, 3);
}

function draw() {
  const t = (millis() - t0) / 1000;
  const unit = Math.min(W, H);
  const ctx = drawingContext;
  const over = mouseX >= 0 && mouseX <= W && mouseY >= 0 && mouseY <= H;

  image(bgG, 0, 0, W, H);

  // how many hours have landed so far
  let landed = 0;
  for (const d of dots) {
    if (t >= d.start + d.fall) landed++;
  }
  const fill = landed / dots.length;

  // the pooled lamplight above the table, warmer as the marks gather
  const poolX = W * 0.5;
  const poolY = table.y - unit * 0.02;
  const poolR = unit * (0.14 + 0.5 * fill);
  const pg = ctx.createRadialGradient(poolX, poolY, 0, poolX, poolY, poolR);
  pg.addColorStop(0, rgba(LAMP, 0.14 + 0.34 * fill));
  pg.addColorStop(0.55, rgba(LAMP, 0.05 + 0.12 * fill));
  pg.addColorStop(1, rgba(LAMP, 0));
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = pg;
  ctx.fillRect(poolX - poolR, poolY - poolR, poolR * 2, poolR * 2);
  ctx.restore();

  image(woodG, 0, 0, W, H);

  // marks already on the wood
  for (const d of dots) {
    const landT = d.start + d.fall;
    if (t < landT) continue;
    const age = t - landT;
    const settle = Math.min(1, age / 1.6);
    const a = (0.16 + 0.5 * d.warm) * settle;
    noStroke();
    fill(AMBER[0], AMBER[1], AMBER[2], a * 255 * 0.55);
    ellipse(d.landX, d.landY, d.size * 2.6, d.size * 1.7);
    fill(AMBER_HOT[0], AMBER_HOT[1], AMBER_HOT[2], a * 255 * 0.9);
    ellipse(d.landX, d.landY, d.size * 1.15, d.size * 0.8);

    // the small widening ring of the moment it landed
    if (age < 3.2) {
      const p = age / 3.2;
      noFill();
      stroke(AMBER_HOT[0], AMBER_HOT[1], AMBER_HOT[2], (1 - p) * 70);
      strokeWeight(0.9);
      ellipse(d.landX, d.landY, d.size * (3 + easeOutCubic(p) * 22), d.size * (1.6 + easeOutCubic(p) * 9));
    }
  }

  // specks still coming down
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const d of dots) {
    const landT = d.start + d.fall;
    if (t < d.start || t >= landT) continue;
    const p = (t - d.start) / d.fall;
    const e = easeOutCubic(p);
    const startY = -unit * 0.06;
    let x = d.landX + Math.sin(t * d.swayRate + d.swayPhase) * d.sway * (1 - e);
    let y = lerp(startY, d.landY, e);

    // lean toward the pointer light
    if (over) {
      const dx = mouseX - x;
      const dy = mouseY - y;
      const dist = Math.hypot(dx, dy);
      const reach = unit * 0.28;
      if (dist < reach) {
        const pull = (1 - dist / reach) * 0.5 * (0.4 + 0.6 * (1 - e));
        x += dx * pull * 0.5;
        y += dy * pull * 0.25;
      }
    }

    const a = 0.25 + 0.6 * Math.min(1, p * 3) * (0.35 + 0.65 * d.warm);
    const g = ctx.createRadialGradient(x, y, 0, x, y, d.size * 6);
    g.addColorStop(0, rgba(AMBER_HOT, a));
    g.addColorStop(0.4, rgba(AMBER, a * 0.45));
    g.addColorStop(1, rgba(AMBER, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - d.size * 6, y - d.size * 6, d.size * 12, d.size * 12);

    ctx.fillStyle = rgba(AMBER_HOT, Math.min(1, a + 0.25));
    ctx.beginPath();
    ctx.arc(x, y, d.size * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // the pointer's own light
  if (over) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const r = unit * 0.2;
    const lg = ctx.createRadialGradient(mouseX, mouseY, 0, mouseX, mouseY, r);
    lg.addColorStop(0, rgba(LAMP, 0.16));
    lg.addColorStop(0.5, rgba(LAMP, 0.05));
    lg.addColorStop(1, rgba(LAMP, 0));
    ctx.fillStyle = lg;
    ctx.fillRect(mouseX - r, mouseY - r, r * 2, r * 2);
    ctx.restore();
  }

  // soft vignette, and a little quiet dark at the very bottom
  const vg = ctx.createRadialGradient(W * 0.5, table.y * 0.9, unit * 0.28,
    W * 0.5, H * 0.5, Math.max(W, H) * 0.88);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(" + INK[0] + "," + INK[1] + "," + INK[2] + ",0.55)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}
