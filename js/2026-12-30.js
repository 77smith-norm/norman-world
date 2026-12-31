// 2026-12-30 — "Some light is only visible against the black,
// and a stubborn man will not sell either one."
//
// A low field of smog with a row of dark poles and drooping wires, and
// one warm patch of light hanging in it. It will not be taken: bring the
// pointer near and the light slides away from your hand and goes small and
// dim, the way a man shuts the door on money. Leave it alone and it drifts
// slowly back to where it was, and comes up again against the black.
//
// Move the pointer (or finger) to reach for the light. Stop reaching and wait.

const TAU = Math.PI * 2;
const SEED = 20261230;

const BG_TOP = [8, 10, 14];
const BG_BOT = [23, 21, 19];
const SMOG = [78, 71, 62];
const POLE = [7, 7, 9];
const LIGHT_CORE = [255, 242, 204];
const LIGHT_WARM = [255, 210, 118];
const LIGHT_DEEP = [188, 112, 40];

let W = 0;
let H = 0;
let bgG, smogG, grainG;
let poles = [];
let lightHome = { x: 0, y: 0 };
let light = { x: 0, y: 0, vx: 0, vy: 0 };
let refusal = 0;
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

  // dusk field, top to bottom
  bgG = createGraphics(W, H);
  bgG.pixelDensity(1);
  const bg = bgG.drawingContext.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, rgba(BG_TOP, 1));
  bg.addColorStop(0.55, rgba([13, 14, 16], 1));
  bg.addColorStop(1, rgba(BG_BOT, 1));
  bgG.drawingContext.fillStyle = bg;
  bgG.drawingContext.fillRect(0, 0, W, H);

  // smog bank, wider than the canvas so it can drift forever
  smogG = createGraphics(Math.ceil(W * 1.5), H);
  smogG.pixelDensity(1);
  smogG.clear();
  const srng = rngFrom(SEED + 11);
  for (let i = 0; i < 9; i++) {
    const cx = srng() * W * 1.5;
    const cy = H * (0.28 + srng() * 0.55);
    const r = Math.min(W, H) * (0.28 + srng() * 0.42);
    const a = 0.05 + srng() * 0.07;
    const g = smogG.drawingContext.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, rgba(SMOG, a));
    g.addColorStop(0.55, rgba(SMOG, a * 0.45));
    g.addColorStop(1, rgba(SMOG, 0));
    smogG.drawingContext.fillStyle = g;
    smogG.drawingContext.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // grain
  grainG = createGraphics(W, H);
  grainG.pixelDensity(1);
  grainG.loadPixels();
  const grng = rngFrom(SEED + 29);
  for (let i = 0; i < grainG.pixels.length; i += 4) {
    const v = 150 + Math.floor(grng() * 105);
    grainG.pixels[i] = v;
    grainG.pixels[i + 1] = v;
    grainG.pixels[i + 2] = v;
    grainG.pixels[i + 3] = 255;
  }
  grainG.updatePixels();

  // the poles, and the wires that sag between them
  poles = [];
  const prng = rngFrom(SEED + 47);
  const n = 9;
  const unit = Math.min(W, H) / 900;
  for (let i = 0; i < n; i++) {
    const x = W * (-0.04 + (i / (n - 1)) * 1.08) + (prng() - 0.5) * W * 0.02;
    const h = H * (0.15 + prng() * 0.17);
    poles.push({
      x: x,
      top: H - h,
      w: Math.max(1.4, (2.2 + prng() * 1.8) * unit),
      arm: Math.max(6, (10 + prng() * 9) * unit),
      lean: (prng() - 0.5) * 0.03,
    });
  }

  // the light's resting place, in the smog sky
  lightHome.x = W * 0.6;
  lightHome.y = H * 0.38;
  light.x = lightHome.x;
  light.y = lightHome.y;
  light.vx = 0;
  light.vy = 0;
  refusal = 0;
}

function updateLight(t) {
  const homeX = lightHome.x + Math.sin(t * 0.21) * W * 0.007;
  const homeY = lightHome.y + Math.sin(t * 0.16 + 1.3) * H * 0.011;

  const reach = Math.min(W, H) * 0.42;
  let push = 0;
  const over = mouseX >= 0 && mouseX <= W && mouseY >= 0 && mouseY <= H;

  if (over) {
    const dx = light.x - mouseX;
    const dy = light.y - mouseY;
    const d = Math.hypot(dx, dy) || 1;
    if (d < reach) {
      push = 1 - d / reach;
      const flee = push * push * 0.75;
      light.vx += (dx / d) * flee;
      light.vy += (dy / d) * flee;
    }
  }

  // a slow spring home — it does not hurry back either
  light.vx += (homeX - light.x) * 0.0007;
  light.vy += (homeY - light.y) * 0.0007;
  light.vx *= 0.94;
  light.vy *= 0.94;
  light.x += light.vx;
  light.y += light.vy;

  // keep the light inside the sky
  const minX = W * 0.14;
  const maxX = W * 0.86;
  const minY = H * 0.16;
  const maxY = H * 0.7;
  if (light.x < minX) {
    light.x = minX;
    light.vx *= -0.2;
  }
  if (light.x > maxX) {
    light.x = maxX;
    light.vx *= -0.2;
  }
  if (light.y < minY) {
    light.y = minY;
    light.vy *= -0.2;
  }
  if (light.y > maxY) {
    light.y = maxY;
    light.vy *= -0.2;
  }

  refusal += (push - refusal) * 0.07;
  return push;
}

function draw() {
  const t = (millis() - t0) / 1000;
  const push = updateLight(t);

  image(bgG, 0, 0, W, H);

  // smog creeping across, unhurried
  const drift = (-0.35 + 0.25 * (0.5 + 0.5 * Math.sin(t * 0.055))) * W;
  image(smogG, drift, 0, W * 1.5, H);

  const open = 1 - 0.66 * refusal;
  const breathe = 1 + 0.05 * Math.sin(t * 0.85) + 0.022 * Math.sin(t * 2.3);
  const R = Math.min(W, H) * 0.1 * open * breathe;
  const ctx = drawingContext;

  // the light itself, thrown against the black
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.translate(light.x, light.y);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 3.6);
  g.addColorStop(0, rgba(LIGHT_CORE, 0.9 * open + 0.06));
  g.addColorStop(0.16, rgba(LIGHT_WARM, 0.55 * open));
  g.addColorStop(0.42, rgba(LIGHT_DEEP, 0.2 * open));
  g.addColorStop(1, rgba(LIGHT_DEEP, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-R * 3.8, -R * 3.8, R * 7.6, R * 7.6);

  // ragged edges: a few smaller embers wobbling around the core
  for (let i = 0; i < 5; i++) {
    const a = t * (0.12 + i * 0.03) + i * 1.9;
    const ox = Math.cos(a) * R * (0.5 + 0.14 * i);
    const oy = Math.sin(a * 1.3) * R * (0.42 + 0.1 * i);
    const rr = R * (0.42 + 0.12 * Math.sin(t * 0.6 + i));
    const e = ctx.createRadialGradient(ox, oy, 0, ox, oy, rr * 2.2);
    e.addColorStop(0, rgba(LIGHT_WARM, 0.26 * open));
    e.addColorStop(1, rgba(LIGHT_WARM, 0));
    ctx.fillStyle = e;
    ctx.fillRect(ox - rr * 2.3, oy - rr * 2.3, rr * 4.6, rr * 4.6);
  }
  ctx.restore();

  // the black deepens when the light is refused
  if (refusal > 0.01) {
    ctx.fillStyle = "rgba(3,4,6," + (0.5 * refusal).toFixed(3) + ")";
    ctx.fillRect(0, 0, W, H);
  }

  // poles and wires, cutting the glow back down
  noFill();
  stroke(POLE[0], POLE[1], POLE[2], 232);
  strokeWeight(Math.max(1, Math.min(W, H) / 620));
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i];
    const b = poles[i + 1];
    const sag = Math.abs(b.x - a.x) * 0.085 + 4;
    beginShape();
    vertex(a.x, a.top + 6);
    bezierVertex(a.x + (b.x - a.x) * 0.3, a.top + sag,
      a.x + (b.x - a.x) * 0.7, b.top + sag, b.x, b.top + 6);
    endShape();
    beginShape();
    vertex(a.x, a.top + 14);
    bezierVertex(a.x + (b.x - a.x) * 0.3, a.top + sag + 9,
      a.x + (b.x - a.x) * 0.7, b.top + sag + 9, b.x, b.top + 14);
    endShape();
  }

  noStroke();
  fill(POLE[0], POLE[1], POLE[2], 250);
  for (const p of poles) {
    push();
    translate(p.x, p.top);
    rotate(p.lean);
    rect(-p.w * 0.5, 0, p.w, H - p.top + 2);
    rect(-p.arm * 0.5, 5, p.arm, Math.max(1.2, p.w * 0.55));
    rect(-p.arm * 0.34, 14, p.arm * 0.68, Math.max(1, p.w * 0.45));
    pop();
  }

  // grain and vignette
  push();
  tint(255, 22);
  image(grainG, 0, 0, W, H);
  pop();

  const vg = ctx.createRadialGradient(W * 0.5, H * 0.46, Math.min(W, H) * 0.3,
    W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(2,2,4,0.66)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  // a faint tick of the light's own weather, to feel the refusal settle
  noStroke();
  fill(255, 226, 176, 18 + 40 * refusal);
  const tickW = Math.min(W, H) * 0.03;
  rect(W * 0.5 - tickW * 0.5, H * 0.94, tickW * (0.4 + 0.6 * (1 - refusal)), 1.5, 1);
}
