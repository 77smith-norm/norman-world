// 2026-12-01 — "The village hangs its whole autumn on the wall and lets the
// cold do the rest."
//
// Sources: the paprika village in Serbia where the pepper harvest is strung up
// by hand along the outside of every house, and a long ledger closing at 96.
//
// What that becomes here: a cold plaster wall, and against it a few vertical
// strings of peppers, hung a little crooked. Each pepper ripens on its own
// clock — some still green, some half turned, most of them deep red — and the
// wall keeps a faint bloom of every one that hangs in front of it long enough.
// Nothing is stored. The strings sway; the wall is patient; the colour arrives
// on its own.
//
// Move the pointer to raise a breeze. Click to hang a fresh string.

const WALL_TOP = [26, 33, 38];
const WALL_LOW = [42, 50, 55];
const CORD = [120, 106, 86];
const GREEN = [104, 118, 76];
const TURNING = [168, 96, 48];
const RIPE = [178, 44, 30];
const EMBER = [224, 96, 56];
const STEM = [126, 112, 80];

let t = 0;
let strands = [];
let grains = [];
let heldWind = 0;
let hoverUntil = 0;

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent('sketch-container');
  // Let vertical scroll gestures that start on the canvas scroll the page.
  c.style('touch-action', 'pan-y');
  pixelDensity(Math.min(2, displayDensity()));
  noiseSeed(1201);
  randomSeed(1201);
  buildWall();
  buildStrands();
}

function buildWall() {
  grains = [];
  const count = Math.floor((width * height) / 2600);
  for (let i = 0; i < count; i++) {
    grains.push({
      x: random(width),
      y: random(height),
      w: random(1, 4.5),
      h: random(0.6, 1.4),
      a: random(4, 16),
      dark: random() < 0.55,
    });
  }
}

function newStrand(x, top, length) {
  const peppers = [];
  const gap = random(13, 21);
  const n = Math.max(6, Math.floor(length / gap));
  for (let i = 0; i < n; i++) {
    peppers.push({
      along: (i + 0.6) / n,
      r: random(4.6, 7.4),
      ripeness: random(0.25, 1),
      rate: random(0.000022, 0.000075),
      drift: random(TWO_PI),
      tilt: random(-0.5, 0.5),
    });
  }
  return {
    x,
    top,
    length,
    phase: random(TWO_PI),
    sway: random(0.5, 1.25),
    peppers,
    bloom: 0,
  };
}

function buildStrands() {
  strands = [];
  const columns = Math.max(3, Math.floor(width / 190));
  for (let i = 0; i < columns; i++) {
    const x = (i + 0.5) * (width / columns) + random(-26, 26);
    strands.push(newStrand(x, height * random(0.03, 0.12), height * random(0.42, 0.68)));
  }
}

function draw() {
  t += 1;

  // The wall is repainted every frame, but only almost: a residue of the last
  // frame stays, so the blooms accumulate instead of flashing.
  noStroke();
  fill(WALL_TOP[0], WALL_TOP[1], WALL_TOP[2], 70);
  rect(0, 0, width, height);

  drawWall();
  drawBlooms();
  drawStrands();
  drawGrain();

  heldWind *= 0.985;
  if (mouseIsPressed && frameCount - hoverUntil > 4) {
    heldWind = min(1.6, heldWind + 0.05);
  }
}

function drawWall() {
  for (let i = 0; i < 40; i++) {
    const y = (i / 40) * height;
    const k = i / 40;
    const r = lerp(WALL_TOP[0], WALL_LOW[0], k);
    const g = lerp(WALL_TOP[1], WALL_LOW[1], k);
    const b = lerp(WALL_TOP[2], WALL_LOW[2], k);
    stroke(r, g, b, 30);
    strokeWeight(2);
    line(0, y, width, y);
  }
}

function strandOffset(s, y) {
  const depth = (y - s.top) / s.length;
  const breeze = 0.6 + heldWind * 1.9;
  const slow = sin(t * 0.006 + s.phase) * 5.2 + sin(t * 0.0023 + s.phase * 2.1) * 3.4;
  return slow * depth * depth * s.sway * breeze;
}

function drawStrands() {
  for (const s of strands) {
    const bottomY = s.top + s.length;

    // the cord
    stroke(CORD[0], CORD[1], CORD[2], 120);
    strokeWeight(1);
    noFill();
    beginShape();
    for (let y = s.top; y <= bottomY; y += 8) {
      vertex(s.x + strandOffset(s, y), y);
    }
    endShape();

    // the peppers, hung along it
    let warmth = 0;
    for (const p of s.peppers) {
      p.ripeness = min(1, p.ripeness + p.rate);
      const y = s.top + p.along * s.length;
      const x = s.x + strandOffset(s, y) + sin(t * 0.01 + p.drift) * 0.9;
      const rr = p.r * (0.9 + 0.1 * sin(t * 0.004 + p.drift));
      const col = colourAt(p.ripeness);
      warmth += p.ripeness;

      // the stem
      stroke(STEM[0], STEM[1], STEM[2], 130);
      strokeWeight(1);
      line(x, y - rr - 2.4, x, y - rr + 1);

      // the body — a squat teardrop, drawn as an ellipse plus a shoulder
      noStroke();
      fill(col[0], col[1], col[2], 232);
      push();
      translate(x, y);
      rotate(p.tilt + sin(t * 0.007 + p.drift) * 0.05);
      ellipse(0, 0, rr * 2.0, rr * 2.5);
      fill(col[0] * 0.86, col[1] * 0.86, col[2] * 0.86, 180);
      ellipse(0, rr * 0.75, rr * 1.5, rr * 1.2);
      // one small wet highlight, from a low sun
      fill(255, 226, 196, 60);
      ellipse(-rr * 0.42, -rr * 0.5, rr * 0.5, rr * 0.72);
      pop();
    }

    s.bloom = lerp(s.bloom, warmth / s.peppers.length, 0.004);
  }
}

function colourAt(k) {
  if (k < 0.55) {
    const f = k / 0.55;
    return [
      lerp(GREEN[0], TURNING[0], f),
      lerp(GREEN[1], TURNING[1], f),
      lerp(GREEN[2], TURNING[2], f),
    ];
  }
  const f = (k - 0.55) / 0.45;
  return [
    lerp(TURNING[0], EMBER[0], f),
    lerp(TURNING[1], EMBER[1], f),
    lerp(TURNING[2], EMBER[2], f),
  ];
}

function drawBlooms() {
  noStroke();
  for (const s of strands) {
    const cx = s.x + strandOffset(s, s.top + s.length * 0.6);
    const cy = s.top + s.length * 0.52;
    const rad = s.length * 0.52;
    for (let i = 6; i > 0; i--) {
      fill(RIPE[0], RIPE[1], RIPE[2], 3.2 * s.bloom * (7 - i) / 7);
      ellipse(cx, cy, rad * (i / 6) * 1.9, rad * (i / 6) * 1.5);
    }
  }
}

function drawGrain() {
  noStroke();
  for (const g of grains) {
    if (g.dark) fill(0, 0, 0, g.a);
    else fill(210, 220, 222, g.a * 0.6);
    rect(g.x, g.y, g.w, g.w * g.h);
  }
}

function mousePressed() {
  hoverUntil = frameCount;
  if (strands.length >= 12) return;
  const x = constrain(mouseX, 40, width - 40);
  strands.push(newStrand(x, height * random(0.04, 0.14), height * random(0.40, 0.62)));
}

function touchStarted() {
  hoverUntil = frameCount;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  buildWall();
  buildStrands();
}
