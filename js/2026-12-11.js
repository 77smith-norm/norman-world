// 2026-12-11 — "Old games wake at a child's touch, and a song keeps singing
// after the man who made it has gone quiet."
//
// A dark field of small squares, all of them asleep. Set a token down — click,
// or touch — and a ring leaves that spot, lifting the squares it crosses into
// their old colours for a moment before they settle back. The rings keep
// travelling after the hand has gone. Off to one side a narrow column of pale
// light breathes on its own, unhurried, indifferent to whether anyone is
// listening. Hold the pointer down to keep the ring where you left it.

let cells = [];
let rings = [];
let dust = [];
let pointer = { x: 0, y: 0 };
let pointerTarget = { x: 0, y: 0 };
let usingMouse = false;
let hold = 0;
let holdTarget = 0;
let nextAmbient = 0;
let songPhase = 0;

const NIGHT = [11, 14, 21];
const SLATE = [46, 56, 74];
const EMBER = [232, 176, 106];
const PALE = [176, 198, 232];

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  noiseSeed(1211);
  randomSeed(1211);
  windowResized();
  pointer = { x: width * 0.5, y: height * 0.5 };
  pointerTarget = { ...pointer };
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  buildCells();
  buildDust();
  pointerTarget.x = constrain(pointerTarget.x, 0, width);
  pointerTarget.y = constrain(pointerTarget.y, 0, height);
}

function buildCells() {
  cells = [];
  const step = Math.max(10, Math.min(width, height) * 0.015);
  const cols = Math.ceil(width / step) + 1;
  const rows = Math.ceil(height / step) + 1;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      cells.push({
        x: col * step,
        y: r * step,
        s: step * 0.42,
        asleep: random(8, 34),
        // each square remembers one of a few old colours
        tint: random() < 0.22 ? 1 : random() < 0.4 ? 2 : 0,
        phase: random(TWO_PI),
      });
    }
  }
}

function buildDust() {
  dust = [];
  const n = Math.floor((width * height) / 9000);
  for (let i = 0; i < n; i++) {
    dust.push({
      x: random(width),
      y: random(height),
      s: random(0.5, 1.7),
      a: random(5, 22),
      drift: random(0.05, 0.2),
      phase: random(TWO_PI),
    });
  }
}

function placeRing(x, y, strength) {
  rings.push({ x, y, r: 0, speed: 0.9 + random(0.5), strength, born: millis() });
  if (rings.length > 7) rings.shift();
}

function draw() {
  background(NIGHT[0], NIGHT[1], NIGHT[2]);

  const t = millis() * 0.001;
  songPhase += 0.0022;

  if (!usingMouse) {
    pointerTarget.x = width * (0.5 + 0.3 * Math.sin(t * 0.09));
    pointerTarget.y = height * (0.48 + 0.24 * Math.cos(t * 0.066));
  }
  pointer.x += (pointerTarget.x - pointer.x) * 0.07;
  pointer.y += (pointerTarget.y - pointer.y) * 0.07;

  hold += (holdTarget - hold) * 0.05;

  // rings travel outward and never stop until they leave the frame
  const maxR = Math.hypot(width, height);
  for (const ring of rings) {
    ring.r += ring.speed * (1 - hold * 0.55);
  }
  rings = rings.filter((r) => r.r < maxR);

  if (hold > 0.5) {
    if (frameCount % 26 === 0) placeRing(pointer.x, pointer.y, 0.55);
  } else if (millis() > nextAmbient) {
    nextAmbient = millis() + 2600 + random(2200);
    placeRing(
      width * random(0.12, 0.88),
      height * random(0.15, 0.85),
      0.34 + random(0.24)
    );
  }

  drawSong();
  drawCells(t);
  drawRingTraces();
  drawDust(t);
  drawVignette();
}

function drawCells(t) {
  noStroke();
  for (const c of cells) {
    let light = 0;
    let warmth = 0;
    for (const ring of rings) {
      const d = Math.hypot(c.x - ring.x, c.y - ring.y);
      // a narrow band just behind the wavefront
      const delta = (d - ring.r) / 46;
      const band = Math.exp(-delta * delta * 1.6);
      const fade = 1 - ring.r / (Math.hypot(width, height) * 1.1);
      const v = band * ring.strength * constrain(fade, 0, 1);
      if (v > light) {
        light = v;
        warmth = 1 - constrain(ring.r / (Math.hypot(width, height) * 0.7), 0, 1);
      }
    }

    // near the pointer the squares lean in a little even without a ring
    const dp = Math.hypot(c.x - pointer.x, c.y - pointer.y);
    const near = 1 - constrain(dp / (Math.min(width, height) * 0.22), 0, 1);
    light = Math.max(light, near * near * 0.16 * (1 + hold));

    const breathe = 0.5 + 0.5 * Math.sin(t * 0.5 + c.phase);
    const base = c.asleep * (0.55 + breathe * 0.45);

    let col;
    if (c.tint === 1) col = EMBER;
    else if (c.tint === 2) col = PALE;
    else col = SLATE;

    const mix = lerp(0.35, 1, constrain(warmth + near * 0.6, 0, 1));
    fill(
      lerp(NIGHT[0] + 6, col[0], mix),
      lerp(NIGHT[1] + 6, col[1], mix),
      lerp(NIGHT[2] + 8, col[2], mix),
      base + light * 190
    );
    const s = c.s * (1 + light * 0.7);
    rect(c.x - s * 0.5, c.y - s * 0.5, s, s);
  }
}

function drawRingTraces() {
  noFill();
  for (const ring of rings) {
    const fade = 1 - ring.r / (Math.hypot(width, height) * 0.9);
    const a = 34 * ring.strength * constrain(fade, 0, 1);
    if (a < 1) continue;
    stroke(232, 176, 106, a);
    strokeWeight(0.8);
    circle(ring.x, ring.y, ring.r * 2);
  }
}

// the song: one narrow column of pale light, breathing, off on its own
function drawSong() {
  noStroke();
  const x = width * (0.24 + 0.03 * Math.sin(songPhase * 0.7));
  const breath = 0.5 + 0.5 * Math.sin(songPhase);
  const w = Math.min(width * 0.075, 150);
  const g = drawingContext.createLinearGradient(x - w, 0, x + w, height);
  const strength = 0.05 + breath * 0.06;
  g.addColorStop(0, "rgba(176,198,232,0)");
  g.addColorStop(0.45, `rgba(186,204,236,${strength})`);
  g.addColorStop(0.62, `rgba(232,196,150,${strength * 0.55})`);
  g.addColorStop(1, "rgba(176,198,232,0)");
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, 0, width, height);
}

function drawDust(t) {
  noStroke();
  for (const p of dust) {
    const y = (p.y + t * p.drift * 6) % height;
    const a = p.a * (0.5 + 0.5 * Math.sin(t * 0.6 + p.phase));
    fill(196, 206, 226, a);
    rect(p.x, y, p.s, p.s);
  }
}

function drawVignette() {
  noStroke();
  const g = drawingContext.createRadialGradient(
    width * 0.5, height * 0.5, Math.min(width, height) * 0.18,
    width * 0.5, height * 0.5, Math.max(width, height) * 0.86
  );
  g.addColorStop(0, "rgba(11,14,21,0)");
  g.addColorStop(1, "rgba(4,5,9,0.82)");
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, 0, width, height);
}

function mouseMoved() {
  usingMouse = true;
  pointerTarget.x = mouseX;
  pointerTarget.y = mouseY;
}

function mouseDragged() {
  usingMouse = true;
  pointerTarget.x = mouseX;
  pointerTarget.y = mouseY;
}

function mousePressed() {
  usingMouse = true;
  pointerTarget.x = mouseX;
  pointerTarget.y = mouseY;
  holdTarget = 1;
  placeRing(mouseX, mouseY, 1);
}

function mouseReleased() {
  holdTarget = 0;
}

function touchStarted() {
  usingMouse = true;
  pointerTarget.x = mouseX;
  pointerTarget.y = mouseY;
  holdTarget = 1;
  placeRing(mouseX, mouseY, 1);
}

function touchMoved() {
  pointerTarget.x = mouseX;
  pointerTarget.y = mouseY;
}

function touchEnded() {
  holdTarget = 0;
}
