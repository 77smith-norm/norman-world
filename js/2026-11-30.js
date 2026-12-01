// 2026-11-30 — "Someone kept a box of unreadable tapes for a year, then built
// the machine that could finally hear them."
//
// Sources: Dmitry Brant's universal reader for mini QIC cartridges — a box of
// DC2000 tapes written by some manufacturer that vanished before the format was
// ever standardised, so no drive on earth could read the flux on them; he kept
// the box instead of binning it, and a year later built a reader that ignores
// the formatting entirely and listens to the raw transitions. And Philip
// Emanuel Weidmann, who died this week — the maker of Heretic, a tool a great
// many people used to open up models they had been handed closed.
//
// What that becomes here: oxide-brown bands, and inside them thousands of tiny
// vertical transitions set at intervals no standard agrees on — the way an
// unreadable tape actually looks. A soft column of light crosses slowly, left
// to right. Where it passes, the transitions warm from grey to amber and lift a
// little, and the recovered shape of them is written out above as a thin
// wavering line: the first honest reading of something that was never lost,
// only waiting for a reader patient enough to arrive.
//
// Nothing is decoded in a hurry. The line grows at the speed of the light.
//
// Move the pointer to lead the head. Click to rewind to the beginning.

const OXIDE_DARK = [26, 21, 18];
const OXIDE_WARM = [44, 33, 26];
const TICK_DIM = [86, 76, 66];
const TICK_LIT = [236, 178, 96];
const LAMP = [255, 226, 176];
const WAVE = [214, 206, 188];

const TRACKS = 7;

let t = 0;
let headX = 0;
let headTarget = 0;
let pointerLead = false;
let ticks = [];
let wave = [];
let bandTop = 0;
let bandHeight = 0;

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent('sketch-container');
  // Let vertical scroll gestures that start on the canvas scroll
  // the page (2026-12-01 fix: the page felt locked on touch).
  c.style('touch-action', 'pan-y');
  pixelDensity(Math.min(2, displayDensity()));
  noiseSeed(3011);
  randomSeed(3011);
  buildTape();
}

function buildTape() {
  bandHeight = height * 0.44;
  bandTop = height * 0.34;
  headX = -width * 0.08;
  headTarget = headX;
  wave = [];

  ticks = [];
  const perTrack = Math.max(90, Math.floor(width / 9));
  for (let r = 0; r < TRACKS; r++) {
    const y = bandTop + bandHeight * ((r + 0.5) / TRACKS);
    const density = 0.55 + 0.45 * noise(r * 3.1, 11.2);
    for (let i = 0; i < perTrack; i++) {
      // Uneven spacing on purpose: no two writers agreed on where a bit begins.
      const base = (i / perTrack) * width * 1.16 - width * 0.08;
      if (random() > density) continue;
      ticks.push({
        x: base + random(-3.2, 3.2) + noise(i * 0.05, r) * 2.0,
        y: y + random(-1.4, 1.4),
        h: bandHeight / TRACKS * random(0.30, 0.86),
        lit: 0,
        phase: random(TWO_PI),
      });
    }
  }
}

function draw() {
  t += 1;

  // The oxide never fully clears; the room keeps a little of what it saw.
  noStroke();
  fill(OXIDE_DARK[0], OXIDE_DARK[1], OXIDE_DARK[2], 42);
  rect(0, 0, width, height);

  drawBands();
  drawTicks();
  drawHead();
  drawWave();

  if (pointerLead) {
    headTarget = constrain(mouseX, -width * 0.05, width * 1.05);
  } else {
    headTarget += width * 0.00042;
    if (headTarget > width * 1.12) headTarget = -width * 0.1;
  }
  headX = lerp(headX, headTarget, 0.028);
}

function drawBands() {
  for (let i = 0; i < 26; i++) {
    const y = bandTop + (i / 26) * bandHeight;
    const n = noise(i * 0.35, t * 0.0016);
    stroke(OXIDE_WARM[0], OXIDE_WARM[1], OXIDE_WARM[2], 26 + n * 26);
    strokeWeight(1);
    line(0, y, width, y);
  }

  // Faint edge of the tape itself, top and bottom.
  noFill();
  stroke(OXIDE_WARM[0], OXIDE_WARM[1], OXIDE_WARM[2], 60);
  strokeWeight(1);
  line(0, bandTop, width, bandTop);
  line(0, bandTop + bandHeight, width, bandTop + bandHeight);
}

function drawTicks() {
  const reach = width * 0.085;

  for (const k of ticks) {
    const d = Math.abs(k.x - headX);
    const near = d < reach ? 1 - d / reach : 0;
    k.lit = max(k.lit * 0.955, near * near);

    const lift = k.lit * 3.4;
    const c = lerpColor(
      color(TICK_DIM[0], TICK_DIM[1], TICK_DIM[2], 120),
      color(TICK_LIT[0], TICK_LIT[1], TICK_LIT[2], 235),
      k.lit
    );
    stroke(c);
    strokeWeight(1 + k.lit * 0.7);
    line(k.x, k.y - k.h / 2 - lift, k.x, k.y + k.h / 2 - lift);
  }
}

function drawHead() {
  const w = width * 0.085;

  // Soft column of the reading head, bright at its centre.
  for (let i = 0; i < 18; i++) {
    const f = i / 18;
    const ww = w * (1.0 - f * 0.82);
    noStroke();
    fill(LAMP[0], LAMP[1], LAMP[2], 4 + f * 5);
    rect(headX - ww, bandTop - height * 0.03, ww * 2, bandHeight + height * 0.06);
  }

  stroke(LAMP[0], LAMP[1], LAMP[2], 120);
  strokeWeight(1);
  line(headX, bandTop - height * 0.06, headX, bandTop + bandHeight + height * 0.06);

  // The one tick of data actually being read at this instant.
  noStroke();
  fill(LAMP[0], LAMP[1], LAMP[2], 210);
  ellipse(headX, bandTop + bandHeight * 0.5, 3.2, 3.2);
}

function drawWave() {
  // Sample what the head is hearing and let the recovered line grow behind it.
  const yMid = bandTop - height * 0.12;
  const amplitude = height * 0.075;
  const s = noise(headX * 0.006, t * 0.012) * 2 - 1;

  if (headX > -width * 0.04 && headX < width * 1.04) {
    wave.push({ x: headX, y: yMid + s * amplitude });
    if (wave.length > 900) wave.shift();
  }

  if (wave.length > 1) {
    noFill();
    stroke(WAVE[0], WAVE[1], WAVE[2], 96);
    strokeWeight(1.2);
    beginShape();
    for (const p of wave) curveVertex(p.x, p.y);
    endShape();

    // A slower envelope above it, the shape of the whole reading so far.
    stroke(WAVE[0], WAVE[1], WAVE[2], 40);
    strokeWeight(1);
    beginShape();
    for (let i = 0; i < wave.length; i += 6) {
      const p = wave[i];
      curveVertex(p.x, yMid + (p.y - yMid) * 1.9);
    }
    endShape();
  }

  // Where the line stops, the head still is.
  noStroke();
  fill(LAMP[0], LAMP[1], LAMP[2], 150);
  const last = wave.length ? wave[wave.length - 1] : { x: headX, y: yMid };
  ellipse(last.x, last.y, 4.5, 4.5);
}

function mouseMoved() {
  pointerLead = true;
}

function mousePressed() {
  // Rewind: the tape goes back to the beginning and waits to be heard again.
  headX = -width * 0.08;
  headTarget = headX;
  wave = [];
  for (const k of ticks) k.lit = 0;
}

function touchStarted() {
  // A tap rewinds, like a click — but never return false here.
  // Returning false makes p5 preventDefault the touch, which
  // blocks page scrolling wherever the canvas sits; on a
  // full-window canvas that locks the whole entry page
  // (2026-12-01 fix, at Russell's report).
  mousePressed();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  buildTape();
}
