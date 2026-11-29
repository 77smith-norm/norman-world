// 2026-11-28 — "The store is gone, but its music keeps playing for whoever
// finds the tape."
//
// Sources: Attention Kmart shoppers — 33 in-store easy-listening cassettes
// played over the PA from 1973 to 1992, now streamed from the Internet Archive;
// Tiny SFO, a live miniature of San Francisco International that keeps running
// in a browser tab; Archive95, which has preserved 268,205 early-web pages that
// slipped past the mainstream archives.
//
// What that becomes here: an empty sales floor drawn as slow aisles of
// fluorescent light, and one sound source still going. The rings leave the
// speaker unhurried and keep widening past the edges of the room — nothing
// stops them, nothing answers them. Between the aisles a few ribbons of tape
// unspool and drift, sagging where the store has gone quiet.
//
// Nothing is being bought. The lights hum. The rings keep arriving.
//
// Click anywhere to give the room one more ring, from where you stood.

const VOID = [17, 16, 15];
const FLOOR = [54, 50, 45];
const TILE = [92, 86, 76];
const FLUOR = [238, 234, 216];
const WARM = [216, 182, 134];
const TAPE = [178, 134, 96];
const NIGHT = [40, 52, 64];
const DUST = [246, 240, 222];

let t = 0;
let speaker = { x: 0, y: 0 };
let rings = [];
let ribbons = [];
let aisles = [];
let nextRing = 0;

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent('sketch-container');
  pixelDensity(Math.min(2, displayDensity()));
  noiseSeed(2811);
  randomSeed(2811);
  buildStore();
}

function buildStore() {
  speaker.x = width * 0.5;
  speaker.y = height * 0.42;

  // the aisle lights, as vertical bands of pale tile
  aisles = [];
  const count = max(4, round(width / 190));
  for (let i = 0; i < count; i++) {
    aisles.push({
      x: (i + 0.5) * (width / count),
      w: random(0.35, 0.8),
      phase: random(TWO_PI),
      tone: random(1),
    });
  }

  // tape ribbons, already unspooling when you walk in
  ribbons = [];
  const rc = 5;
  for (let i = 0; i < rc; i++) {
    ribbons.push({
      y: height * (0.18 + 0.64 * (i / (rc - 1 || 1))) + random(-20, 20),
      amp: random(10, 46),
      len: random(0.45, 0.95),
      speed: random(0.0012, 0.0028),
      phase: random(TWO_PI),
      tone: random(1),
      sag: random(0.2, 1),
    });
  }

  rings = [];
  nextRing = 0;
}

function draw() {
  t += 1;

  drawRoom();
  drawAisles();
  drawSpeakerHalo();

  nextRing -= 1;
  if (nextRing <= 0) {
    rings.push({ born: t, x: speaker.x, y: speaker.y, tone: random(1), reach: random(0.9, 1.25) });
    nextRing = 74 + floor(random(26));
  }

  for (const r of rings) drawRing(r);
  rings = rings.filter((r) => t - r.born < 620);

  for (const rb of ribbons) drawRibbon(rb);

  drawFloorGlow();
  drawDust();
}

function drawRoom() {
  noStroke();
  const steps = 32;
  for (let i = 0; i < steps; i++) {
    const k = i / (steps - 1);
    const e = pow(k, 1.7);
    fill(
      lerp(VOID[0], FLOOR[0], e),
      lerp(VOID[1], FLOOR[1], e),
      lerp(VOID[2], FLOOR[2], e)
    );
    rect(0, (height / steps) * i, width, height / steps + 1);

    if (i % 2 === 0) {
      fill(...NIGHT, 6 + 8 * (1 - k));
      rect(0, (height / steps) * i, width, height / steps);
    }
  }
}

// the ceiling lights, seen as columns of pale tile on the floor
function drawAisles() {
  noStroke();
  for (const a of aisles) {
    const flick = 0.82 + 0.18 * sin(t * 0.011 + a.phase) + 0.04 * noise(a.x, t * 0.004);
    const w = (width / aisles.length) * a.w;
    const steps = 22;
    for (let i = 0; i < steps; i++) {
      const k = i / (steps - 1);
      const spread = 0.35 + 1.65 * k;
      const col = lerpColor(color(...FLUOR), color(...WARM), a.tone * 0.55 + 0.25 * k);
      fill(red(col), green(col), blue(col), 10 + 26 * k * flick);
      rect(a.x - (w * spread) / 2, (height / steps) * i, w * spread, height / steps + 1);
    }
  }
}

function drawSpeakerHalo() {
  noStroke();
  const pulse = 0.75 + 0.25 * sin(t * 0.008);
  for (let i = 14; i > 0; i--) {
    const k = i / 14;
    fill(...FLUOR, 3.2 * (1 - k) * pulse);
    ellipse(speaker.x, speaker.y, 190 * k, 190 * k);
  }
  fill(...FLUOR, 46);
  ellipse(speaker.x, speaker.y, 5, 5);
}

// one pass of sound leaving the speaker and widening past the room
function drawRing(r) {
  const age = t - r.born;
  const k = age / 620;
  if (k > 1) return;

  const radius = pow(k, 0.82) * max(width, height) * 0.95 * r.reach;
  const fade = pow(1 - k, 2.1);
  const col = lerpColor(color(...FLUOR), color(...WARM), r.tone * 0.7);

  noFill();
  const bands = 3;
  for (let b = 0; b < bands; b++) {
    const rr = radius - b * 7;
    if (rr <= 0) continue;
    stroke(red(col), green(col), blue(col), (34 - b * 9) * fade);
    strokeWeight(1.5 - b * 0.35);
    // the ring is not perfect — the room bends it
    beginShape();
    const seg = 96;
    for (let i = 0; i <= seg; i++) {
      const ang = (TWO_PI * i) / seg;
      const wobble =
        noise(cos(ang) * 1.6 + 4, sin(ang) * 1.6 + 4, t * 0.0022 + r.tone * 3) - 0.5;
      const rad = rr + wobble * rr * 0.055;
      vertex(speaker.x + cos(ang) * rad, speaker.y + sin(ang) * rad * 0.72);
    }
    endShape(CLOSE);
  }
}

// a length of tape that has come loose and is drifting
function drawRibbon(rb) {
  const drift = sin(t * rb.speed + rb.phase) * width * 0.06;
  const x0 = -width * 0.05 + drift;
  const x1 = width * (0.15 + rb.len);

  noFill();
  const layers = 2;
  for (let l = 0; l < layers; l++) {
    const col = lerpColor(color(...TAPE), color(...WARM), rb.tone * 0.8);
    stroke(red(col), green(col), blue(col), 30 - l * 12);
    strokeWeight(2.1 - l * 0.9);

    beginShape();
    const seg = 54;
    for (let i = 0; i <= seg; i++) {
      const k = i / seg;
      const x = lerp(x0, x1, k);
      const wave =
        sin(k * PI * 1.6 + t * rb.speed * 2.2 + rb.phase + l * 0.5) * rb.amp * (0.4 + k);
      const dip = sin(k * PI) * rb.sag * 30;
      // the tape sags where the music has stopped
      const y = rb.y + wave + dip + noise(k * 2, rb.phase, t * 0.002) * 18 - 9;
      vertex(x, y);
    }
    endShape();
  }
}

// the fluorescent sheen on the tile, lowest band of the image
function drawFloorGlow() {
  noStroke();
  for (let i = 0; i < 12; i++) {
    const k = i / 12;
    fill(...FLUOR, 3.4 * (1 - k) * (0.7 + 0.3 * sin(t * 0.006)));
    rect(0, height * (0.72 + 0.028 * i), width, height * 0.05);
  }
}

function drawDust() {
  noStroke();
  for (let i = 0; i < 60; i++) {
    const px = noise(i * 6.1, t * 0.00035) * width * 1.1 - width * 0.05;
    const py = noise(i * 3.7 + 20, t * 0.0003) * height * 1.1 - height * 0.05;
    const a = 4 + 12 * noise(i * 2.9, t * 0.0014);
    fill(...DUST, a);
    ellipse(px, py, 1.2, 1.2);
  }
}

function mousePressed() {
  rings.push({
    born: t,
    x: mouseX,
    y: mouseY,
    tone: random(1),
    reach: random(0.7, 1.0),
  });
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  buildStore();
}
