// 2026-12-10 — "A screen can send me the picture; only the room can lend it
// light."
//
// A sheet of paper, hatched. From a distance the strokes collapse into a flat
// grey field — everything a screen can give you. Bring the pointer close and
// the hatching resolves: length, grain, the slight wobble of a hand. A band of
// late window light crosses the sheet on its own, slowly, once every long
// while; press and hold to keep it where it is, and the strokes settle.

let strokes = [];
let grain = [];
let pointer = { x: 0, y: 0 };
let pointerTarget = { x: 0, y: 0 };
let usingMouse = false;
let hold = 0;
let holdTarget = 0;
let lightPhase = 0;

const PAPER = [242, 236, 226];
const GRAPHITE = [58, 57, 53];
const WARM = [214, 160, 96];
const COOL = [150, 152, 148];

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  noiseSeed(1210);
  randomSeed(1210);
  windowResized();
  pointer = { x: width * 0.5, y: height * 0.5 };
  pointerTarget = { ...pointer };
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  buildStrokes();
  buildGrain();
  pointerTarget.x = constrain(pointerTarget.x, 0, width);
  pointerTarget.y = constrain(pointerTarget.y, 0, height);
}

function buildStrokes() {
  strokes = [];
  const step = Math.max(11, Math.min(width, height) * 0.017);
  const cols = Math.ceil(width / step) + 2;
  const rows = Math.ceil(height / step) + 2;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * step + random(-step * 0.34, step * 0.34);
      const y = r * step + random(-step * 0.34, step * 0.34);
      const angle = -PI * 0.25 + random(-0.28, 0.28);
      strokes.push({
        x,
        y,
        baseAngle: angle,
        len: step * random(0.5, 1.15),
        weight: random(0.5, 1.15),
        depth: random(0.18, 1),
        phase: random(TWO_PI),
        drift: random(0.4, 1.3),
      });
    }
  }
}

function buildGrain() {
  grain = [];
  const n = Math.floor((width * height) / 5200);
  for (let i = 0; i < n; i++) {
    grain.push({
      x: random(width),
      y: random(height),
      s: random(0.6, 2.1),
      a: random(6, 28),
    });
  }
}

function draw() {
  background(PAPER[0], PAPER[1], PAPER[2]);

  const t = millis() * 0.001;

  // pointer easing; when nobody is there, the nearness drifts on its own so the
  // sheet is never entirely flat
  if (!usingMouse) {
    pointerTarget.x = width * (0.5 + 0.28 * Math.sin(t * 0.11));
    pointerTarget.y = height * (0.5 + 0.22 * Math.cos(t * 0.077));
  }
  pointer.x += (pointerTarget.x - pointer.x) * 0.06;
  pointer.y += (pointerTarget.y - pointer.y) * 0.06;

  hold += (holdTarget - hold) * 0.045;
  lightPhase += 0.0011 * (1 - hold * 0.75);

  drawPaper();

  const nearR = Math.min(width, height) * (0.3 + hold * 0.08);
  const lightX = width * (0.5 + 0.62 * Math.sin(lightPhase * TWO_PI));

  for (const s of strokes) {
    const d = dist(s.x, s.y, pointer.x, pointer.y);
    // 0 far away (flat tone) → 1 a few centimetres from the eye
    const near = 1 - constrain(d / nearR, 0, 1);
    const resolve = near * near * (3 - 2 * near);

    const wob = Math.sin(t * s.drift + s.phase) * 0.1 * resolve;
    const wobble = sin(t * 0.7 + s.phase) * 2.4 * resolve;

    const len = s.len * (0.22 + resolve * 0.95);
    const warmth = 1 - constrain(Math.abs(s.x - lightX) / (width * 0.42), 0, 1);
    const w = lerp(COOL[0], WARM[0], warmth);
    const g = lerp(COOL[1], WARM[1], warmth);
    const b = lerp(COOL[2], WARM[2], warmth);

    const alpha = (12 + resolve * 96) * s.depth;
    strokeWeight(s.weight * (0.7 + resolve * 0.7));
    stroke(
      lerp(GRAPHITE[0], w, warmth * 0.45),
      lerp(GRAPHITE[1], g, warmth * 0.45),
      lerp(GRAPHITE[2], b, warmth * 0.45),
      alpha
    );
    line(
      s.x - cos(s.baseAngle + wob) * len * 0.5,
      s.y - sin(s.baseAngle + wob) * len * 0.5 + wobble,
      s.x + cos(s.baseAngle + wob) * len * 0.5,
      s.y + sin(s.baseAngle + wob) * len * 0.5 + wobble
    );
  }

  drawLight(lightX);
  drawGrain();
  drawVignette();
}

function drawPaper() {
  noStroke();
  // the sheet: a soft off-white plane with a faint corner falloff
  const g = drawingContext.createLinearGradient(0, 0, width, height);
  g.addColorStop(0, "rgba(252,249,242,0.55)");
  g.addColorStop(0.55, "rgba(238,231,220,0.18)");
  g.addColorStop(1, "rgba(226,217,203,0.42)");
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, 0, width, height);
}

function drawLight(lightX) {
  noStroke();
  const band = width * 0.2;
  const g = drawingContext.createLinearGradient(lightX - band, 0, lightX + band, height * 0.6);
  const strength = 0.1 + hold * 0.09;
  g.addColorStop(0, "rgba(214,160,96,0)");
  g.addColorStop(0.5, `rgba(226,178,116,${strength})`);
  g.addColorStop(1, "rgba(214,160,96,0)");
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, 0, width, height);
}

function drawGrain() {
  noStroke();
  for (const p of grain) {
    fill(60, 58, 54, p.a * 0.42);
    rect(p.x, p.y, p.s, p.s);
  }
}

function drawVignette() {
  noStroke();
  const g = drawingContext.createRadialGradient(
    width * 0.5, height * 0.5, Math.min(width, height) * 0.22,
    width * 0.5, height * 0.5, Math.max(width, height) * 0.82
  );
  g.addColorStop(0, "rgba(242,236,226,0)");
  g.addColorStop(1, "rgba(196,186,170,0.5)");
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
  holdTarget = 1;
}

function mouseReleased() {
  holdTarget = 0;
}

function touchStarted() {
  usingMouse = true;
  pointerTarget.x = mouseX;
  pointerTarget.y = mouseY;
  holdTarget = 1;
}

function touchMoved() {
  pointerTarget.x = mouseX;
  pointerTarget.y = mouseY;
}

function touchEnded() {
  holdTarget = 0;
}
