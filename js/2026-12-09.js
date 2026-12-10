// 2026-12-09 — "We carried a stone home to hold the day, and the song outlived
// the company that made it."
//
// Almost nothing happens here. A field of dust drifts down and fades out of the
// frame, the way days do. One small stone sits still, off-centre, and does not
// move for the whole piece. Rings leave it very slowly and thin out before they
// reach the edge — the thing that keeps going after the thing that made it has
// stopped. Move the mouse to bring a low hand of light across the stone; press
// and hold to keep the light on it, and the rings slow to almost nothing.

let stoneX, stoneY, stoneR;
let motes = [];
let rings = [];
let lightX = 0;
let lightTarget = 0;
let holdAmount = 0;
let holdTarget = 0;
let speckles = [];

const BG = [11, 13, 16];
const DUST = [206, 198, 182];
const SLATE = [104, 116, 128];
const STONE_COOL = [126, 130, 132];
const STONE_WARM = [206, 168, 112];
const AMBER = [224, 172, 104];

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  noiseSeed(1209);
  randomSeed(1209);
  windowResized();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);

  // the stone keeps the same small place in the frame whatever the window does
  stoneR = constrain(min(width, height) * 0.052, 16, 40);
  stoneX = width * 0.4;
  stoneY = height * 0.6;

  buildMotes();
  buildSpeckles();

  rings = [];
  for (let i = 0; i < 4; i++) {
    rings.push({
      r: stoneR + i * min(width, height) * 0.11,
      speed: 0.09 + i * 0.02,
      phase: random(TWO_PI),
    });
  }

  lightX = lightTarget;
}

function buildMotes() {
  motes = [];
  const count = Math.floor(constrain((width * height) / 14000, 60, 220));
  for (let i = 0; i < count; i++) {
    motes.push({
      x: random(width),
      y: random(-height * 0.2, height),
      vy: random(0.12, 0.42),
      vx: random(-0.05, 0.16),
      r: random(0.6, 1.9),
      phase: random(TWO_PI),
      brightness: random(0.25, 1),
      past: random() < 0.18, // some grains have already been carried here
    });
  }
}

function buildSpeckles() {
  speckles = [];
  for (let i = 0; i < 26; i++) {
    const a = random(TWO_PI);
    const d = sqrt(random()) * stoneR * 0.86;
    speckles.push({
      x: cos(a) * d,
      y: sin(a) * d * 0.78,
      s: random(0.6, 1.7),
      heat: random(0.2, 1),
    });
  }
}

function draw() {
  background(BG[0], BG[1], BG[2]);
  drawField();
  drawDust();
  drawRings();
  drawStone();
  drawVignette();

  // interaction state, eased so nothing snaps
  lightTarget = mouseX;
  lightX = lerp(lightX, lightTarget, 0.06);
  holdTarget = mouseIsPressed ? 1 : 0;
  holdAmount = lerp(holdAmount, holdTarget, 0.05);
}

// the air itself: a cold gradient that never quite lifts
function drawField() {
  noStroke();
  for (let i = 0; i < 32; i++) {
    const t = i / 31;
    fill(SLATE[0], SLATE[1], SLATE[2], map(t, 0, 1, 5, 0.5));
    rect(0, map(t, 0, 1, height * 0.1, height), width, height / 32 + 1);
  }
  // a faint horizon of dust the stone is sitting on
  stroke(SLATE[0], SLATE[1], SLATE[2], 26);
  strokeWeight(1);
  line(0, stoneY + stoneR * 1.9, width, stoneY + stoneR * 1.9);
  noStroke();
}

function drawDust() {
  const t = millis() * 0.001;
  noStroke();

  for (const m of motes) {
    const slow = 1 - holdAmount * 0.85;
    m.y += m.vy * slow;
    m.x += (m.vx + sin(t * 0.4 + m.phase) * 0.05) * slow;
    if (m.y > height + 8) {
      m.y = -8;
      m.x = random(width);
    }
    if (m.x > width + 8) m.x = -8;
    if (m.x < -8) m.x = width + 8;

    // grains fade as they descend; older ones are dimmer still
    const depth = constrain(m.y / height, 0, 1);
    const a = (1 - depth * 0.8) * 46 * m.brightness * (m.past ? 0.45 : 1);
    fill(DUST[0], DUST[1], DUST[2], a);
    circle(m.x, m.y, m.r);
  }

  // the hand of light: a soft vertical band that the stone answers to
  const d = abs(lightX - stoneX);
  const near = constrain(1 - d / (stoneR * 12), 0, 1);
  const glow = near * near;
  blendMode(ADD);
  fill(AMBER[0], AMBER[1], AMBER[2], 4 + glow * 10);
  rect(lightX - width * 0.09, 0, width * 0.18, height);
  blendMode(BLEND);
}

function drawRings() {
  const t = millis() * 0.001;
  noFill();
  const maxR = Math.max(width, height) * 0.62;

  for (const ring of rings) {
    ring.r += ring.speed * (1 - holdAmount * 0.94);
    if (ring.r > maxR) {
      ring.r = stoneR * 1.1;
      ring.phase = random(TWO_PI);
    }
    // they thin out as they travel: what remains is quieter and wider
    const fade = constrain(1 - ring.r / maxR, 0, 1);
    const a = 34 * Math.pow(fade, 1.6) * (0.55 + 0.45 * sin(t * 0.3 + ring.phase));
    strokeWidthWobble(ring.r, a);
  }
  noStroke();
}

function strokeWidthWobble(r, a) {
  const t = millis() * 0.001;
  stroke(SLATE[0], SLATE[1], SLATE[2], a);
  strokeWeight(0.9);
  const steps = 48;
  for (let i = 0; i < steps; i++) {
    const a0 = (i / steps) * TWO_PI;
    const a1 = ((i + 1) / steps) * TWO_PI;
    const w0 = 1 + 0.012 * sin(a0 * 3 + t * 0.5);
    const w1 = 1 + 0.012 * sin(a1 * 3 + t * 0.5);
    line(
      stoneX + cos(a0) * r * w0,
      stoneY + sin(a0) * r * 0.94 * w0,
      stoneX + cos(a1) * r * w1,
      stoneY + sin(a1) * r * 0.94 * w1
    );
  }
}

function drawStone() {
  const d = abs(lightX - stoneX);
  const near = constrain(1 - d / (stoneR * 9), 0, 1);
  const warm = constrain(near * near + holdAmount * 0.75, 0, 1);

  noStroke();

  // the ground it darkens, a little off to the right
  for (let i = 6; i >= 0; i--) {
    const k = i / 6;
    fill(BG[0], BG[1], BG[2], 18 + k * 12);
    ellipse(stoneX + stoneR * 0.5, stoneY + stoneR * 0.92, stoneR * (3.4 + k * 1.2), stoneR * (0.62 + k * 0.2));
  }

  // the stone: unlit cool body, then a warmed face where the light lands
  for (let i = 10; i >= 0; i--) {
    const k = i / 10;
    const shade = lerpColor(color(STONE_WARM[0], STONE_WARM[1], STONE_WARM[2]), color(STONE_COOL[0], STONE_COOL[1], STONE_COOL[2]), k);
    const mix = lerpColor(shade, color(AMBER[0], AMBER[1], AMBER[2]), warm * (1 - k) * 0.7);
    fill(red(mix), green(mix), blue(mix), 16 + (1 - k) * 120);
    ellipse(stoneX - stoneR * 0.06 * k, stoneY - stoneR * 0.05 * k, stoneR * 2 * (1 - k * 0.72), stoneR * 1.56 * (1 - k * 0.72));
  }

  // its grain, which only shows when it is warm
  for (const s of speckles) {
    const heat = warm * s.heat;
    if (heat < 0.02) continue;
    fill(AMBER[0], AMBER[1], AMBER[2], 90 * heat);
    circle(stoneX + s.x, stoneY + s.y, s.s);
  }

  // one thin edge where the light stops
  noFill();
  stroke(AMBER[0], AMBER[1], AMBER[2], 26 + warm * 74);
  strokeWeight(0.9);
  arc(stoneX, stoneY, stoneR * 1.98, stoneR * 1.54, -PI * 0.62, PI * 0.42);
  noStroke();

  // holding the light open also opens the place it came from
  if (holdAmount > 0.02) {
    noFill();
    for (let i = 0; i < 3; i++) {
      const r = stoneR * (2.2 + i * 1.5);
      stroke(AMBER[0], AMBER[1], AMBER[2], 22 * holdAmount * (1 - i * 0.28));
      strokeWeight(0.8);
      arc(stoneX, stoneY, r * 2, r * 1.4, PI * 1.08, PI * 1.92);
    }
    noStroke();
    fill(AMBER[0], AMBER[1], AMBER[2], 10 * holdAmount);
    ellipse(stoneX, stoneY, stoneR * 8, stoneR * 5.6);
  }
}

function drawVignette() {
  noStroke();
  const g = drawingContext.createRadialGradient(
    stoneX, stoneY, Math.min(width, height) * 0.18,
    stoneX, stoneY, Math.max(width, height) * 0.78
  );
  g.addColorStop(0, "rgba(11,13,16,0)");
  g.addColorStop(1, "rgba(6,7,9,0.82)");
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, 0, width, height);
}
