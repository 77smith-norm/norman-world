// 2026-12-04 — "A library that took forty-five years to gather came apart on
// the interstate, and the wind kept turning its pages."
//
// Sources: The Oaklandside, on bookseller Todd Pratum's 13,000-volume occult
// collection, sold to a Los Angeles community space and loaded onto a semi
// that overturned on I-5 on 5 November. Thousands of books, forty-five years
// of gathering, described in the first reports as "cargo" and "household
// items," strewn across the truck lane and hauled to a tow yard.
//
// And the IceCube Neutrino Observatory at the South Pole: a cubic kilometre
// of ice threaded with five thousand sensors, waiting years for a single
// neutrino to leave a line of light. A fragile record, kept by patience.
//
// What that becomes here: a shelf of pages that will not stay stacked. Each
// sheet loosens on its own schedule, lifts, and is taken by the wind; the
// empty place refills with a new sheet after a while. Nothing is saved and
// nothing is finished — the library is always being scattered and always
// being restacked.
//
// Move the pointer to hurry the pages loose. Click for a gust.

const NIGHT = [15, 17, 21];
const NIGHT_LOW = [23, 26, 31];
const PAPER = [234, 228, 212];
const PAPER_DIM = [188, 179, 160];
const AMBER = [201, 148, 74];
const GLARE = [206, 214, 222];

let slots = [];
let loose = [];
let bg;
let t = 0;
let wind = 0.6;
let gust = 0;
let pointer = { x: -9999, y: -9999, has: false };

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent('sketch-container');
  c.style('touch-action', 'pan-y');
  pixelDensity(Math.min(2, displayDensity()));
  noiseSeed(1204);
  randomSeed(1204);
  layout();
}

function layout() {
  buildBackground();
  buildShelf();
  loose = [];
}

function buildBackground() {
  bg = createGraphics(width, height);
  bg.pixelDensity(1);
  const ctx = bg.drawingContext;
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, `rgb(${NIGHT[0]},${NIGHT[1]},${NIGHT[2]})`);
  grad.addColorStop(0.62, `rgb(${NIGHT_LOW[0]},${NIGHT_LOW[1]},${NIGHT_LOW[2]})`);
  grad.addColorStop(1, `rgb(${NIGHT[0] - 2},${NIGHT[1] - 1},${NIGHT[2] + 1})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Faint horizontal bands of road light, not quite horizontal.
  bg.noStroke();
  for (let i = 0; i < 9; i++) {
    const y = height * (0.12 + i * 0.11);
    bg.fill(GLARE[0], GLARE[1], GLARE[2], 3.2);
    bg.beginShape();
    bg.vertex(0, y);
    for (let x = 0; x <= width; x += 48) {
      bg.vertex(x, y + sin(x * 0.0026 + i * 1.7) * 6);
    }
    bg.vertex(width, y + 12);
    bg.vertex(0, y + 12);
    bg.endShape(CLOSE);
  }

  // A low amber wash from the left: headlights on the shoulder.
  const warm = ctx.createRadialGradient(
    width * 0.1,
    height * 0.78,
    0,
    width * 0.1,
    height * 0.78,
    Math.max(width, height) * 0.62
  );
  warm.addColorStop(0, `rgba(${AMBER[0]},${AMBER[1]},${AMBER[2]},0.105)`);
  warm.addColorStop(1, `rgba(${AMBER[0]},${AMBER[1]},${AMBER[2]},0)`);
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, width, height);
}

function buildShelf() {
  slots = [];
  cell = constrain(Math.min(width / 26, height / 17), 14, 40);
  const padX = cell * 1.4;
  const padY = cell * 1.9;
  cols = Math.max(6, floor((width - padX * 2) / cell));
  rows = Math.max(5, floor((height - padY * 2) / (cell * 1.15)));
  const stepX = (width - padX * 2) / cols;
  const stepY = (height - padY * 2) / rows;

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = padX + stepX * (i + 0.5) + random(-cell * 0.16, cell * 0.16);
      const y = padY + stepY * (j + 0.5) + random(-cell * 0.14, cell * 0.14);
      const w = stepX * random(0.46, 0.72);
      const h = stepY * random(0.5, 0.78);
      const slot = {
        x,
        y,
        w,
        h,
        refill: random(0, 150),
        page: null,
        shade: random(),
        baseRot: random(-0.09, 0.09),
        subtle: noise(i * 0.22, j * 0.22),
      };
      if (slot.subtle > 0.34) slot.page = makePage(slot);
      slots.push(slot);
    }
  }
}

function makePage(slot) {
  return {
    x: slot.x,
    y: slot.y,
    w: slot.w,
    h: slot.h,
    baseRot: slot.baseRot,
    rot: slot.baseRot,
    lift: 0,
    spinDir: random() < 0.5 ? -1 : 1,
    shade: slot.shade,
    vx: 0,
    vy: 0,
    spin: 0,
    life: 0,
    age: 0,
    warm: random(),
  };
}

function draw() {
  t += 0.0065;
  image(bg, 0, 0, width, height);

  wind = 0.42 + (noise(t * 0.16) - 0.5) * 1.5;
  gust *= 0.952;

  drawEmptyPlaces();

  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (!s.page) {
      s.refill -= 1;
      if (s.refill <= 0) {
        s.page = makePage(s);
        s.page.lift = -0.35; // rises into place
      }
      continue;
    }

    const p = s.page;
    if (p.lift < 0) {
      p.lift = Math.min(0, p.lift + 0.012);
      drawSheet(p, 0);
      continue;
    }

    // How badly does this page want to leave?
    const n = noise(s.x * 0.0042, s.y * 0.0042, t * 0.42);
    let pull = 0;
    if (n > 0.55) pull += (n - 0.55) * 1.15;
    if (pointer.has) {
      const d = dist(pointer.x, pointer.y, p.x, p.y);
      if (d < 170) pull += (1 - d / 170) * 2.1;
    }
    pull += gust * 1.3;

    p.lift += pull * 0.0034;

    if (p.lift >= 1) {
      // Loosed.
      p.x = s.x;
      p.y = s.y - 34;
      p.vx = wind * 1.1 + random(-0.2, 0.5);
      p.vy = -random(0.5, 1.5);
      p.spin = random(-0.05, 0.05) + wind * 0.012;
      p.life = 0;
      loose.push(p);
      s.page = null;
      s.refill = random(90, 420);
      continue;
    }

    drawSheet(p, p.lift);
  }

  for (let i = loose.length - 1; i >= 0; i--) {
    const p = loose[i];
    p.life += 1;
    p.vy += 0.052;
    p.vx += (wind * 1.9 - p.vx) * 0.012;
    p.x += p.vx;
    p.y += p.vy + sin(p.life * 0.09) * 0.7;
    p.rot += p.spin;
    const a = constrain(1 - p.life / 190, 0, 1);
    drawSheet(p, 1.05 + a * 0.1, a, true);
    if (p.x > width + 90 || p.y > height + 90 || p.life > 200) {
      loose.splice(i, 1);
    }
  }

  drawDrift();
}

// The empty places, still marked: a library remembers its own shape.
function drawEmptyPlaces() {
  noFill();
  stroke(PAPER_DIM[0], PAPER_DIM[1], PAPER_DIM[2], 12);
  strokeWeight(0.6);
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (s.page) continue;
    push();
    translate(s.x, s.y);
    rotate(s.baseRot);
    rect(-s.w / 2, -s.h / 2, s.w, s.h, 1);
    pop();
  }
}

function drawSheet(p, lift, fade = 1, free = false) {
  const shrink = 1 - lift * 0.18;
  const w = p.w * shrink;
  const h = p.h * shrink;
  const yOff = free ? 0 : -lift * 30;
  const rot = free ? p.rot : p.baseRot + lift * 0.85 * p.spinDir;
  const base = p.shade > 0.55 ? PAPER : PAPER_DIM;
  const a = (free ? 205 : 214 - lift * 90) * fade;
  if (a <= 1) return;

  push();
  translate(p.x, p.y + yOff);
  rotate(rot);

  // Curl: the leading edge lifts first.
  const curl = free
    ? sin(p.life * 0.11 + p.warm * 3) * h * 0.34
    : lift * h * 0.22 * p.spinDir;

  noStroke();
  fill(base[0], base[1], base[2], a);
  beginShape();
  vertex(-w / 2, -h / 2 + curl * 0.5);
  vertex(w / 2, -h / 2 - curl * 0.5);
  vertex(w / 2, h / 2 + curl * 0.35);
  vertex(-w / 2, h / 2 - curl * 0.35);
  endShape(CLOSE);

  // One warm edge, catching the shoulder light.
  if (p.warm > 0.55) {
    stroke(AMBER[0], AMBER[1], AMBER[2], a * 0.42);
    strokeWeight(0.7);
    line(w / 2, -h / 2 - curl * 0.5, w / 2, h / 2 + curl * 0.35);
  }

  // A line of text that was never legible anyway.
  if (h > 12 && a > 40) {
    stroke(base[0] * 0.72, base[1] * 0.72, base[2] * 0.72, a * 0.3);
    strokeWeight(0.55);
    const lines = floor(h / 5);
    for (let k = 1; k < lines; k++) {
      const ly = -h / 2 + (h * k) / lines;
      const inset = w * (0.12 + (k % 3) * 0.1);
      line(-w / 2 + inset, ly, w / 2 - w * 0.14, ly);
    }
  }
  pop();
}

// Dust in the headlights.
function drawDrift() {
  noStroke();
  for (let i = 0; i < 40; i++) {
    const px = (noise(i * 12.4, t * 0.09) * (width + 200) + t * 30 * (0.4 + (i % 5) * 0.2)) % (width + 40);
    const py = noise(i * 7.1, t * 0.07) * height;
    const a = 10 + 14 * noise(i * 3.3, t * 0.5);
    fill(GLARE[0], GLARE[1], GLARE[2], a);
    ellipse(px - 20, py, 1.3, 1.3);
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
  // No return value: returning false would preventDefault and cancel page scroll.
  if (touches.length) updatePointer(touches[0].x, touches[0].y);
}

function mousePressed() {
  gust = Math.min(1.6, gust + 1.1);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layout();
}
