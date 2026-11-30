// 2026-11-29 — "The old hull is towed to the boneyard by an old tug; even the
// last crossing is made together, slowly."
//
// Sources: the Michipicoten, a 1952 Great Lakes bulk freighter, left Superior
// under tow on 27 November 2026 for the scrapyard — pulled by Anglian Lady, a
// tug of about 1953, another old lady of the lakes; a solar coffee maker built
// from a moka pot set in mortar and cork, running on a 100W panel, because heat
// that is kept is heat that is not wasted; and a browser page that boots ITS on
// a simulated PDP-10 and types :zork, MIT's 1977 game still answering.
//
// What that becomes here: two long shapes crossing a grey lake, one ahead and
// one behind, joined by a line that sags between them. Neither hurries. The
// wake is drawn behind rather than pushed ahead — the record of where a thing
// has been, widening as it goes. A low warm sun keeps a slow column on the
// water, and the water takes its time to hold the light.
//
// Nothing is being rescued. The crossing is the point.
//
// Move the pointer to lean the current; click to drop one more ring on the water.

const SKY_TOP = [26, 30, 34];
const SKY_LOW = [58, 62, 64];
const WATER_HI = [70, 74, 74];
const WATER_LO = [30, 34, 37];
const STEEL = [96, 100, 102];
const RUST = [150, 88, 62];
const SUN = [232, 176, 116];
const WAKE = [206, 202, 190];

let t = 0;
let lead, tow, sun, ripples, wake;
let drift = 0;

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent('sketch-container');
  pixelDensity(Math.min(2, displayDensity()));
  noiseSeed(2911);
  randomSeed(2911);
  buildLake();
}

function buildLake() {
  const horizon = height * 0.46;

  lead = {
    x: width * 0.66,
    y: horizon + height * 0.16,
    len: width * 0.115,
    thick: height * 0.036,
    speed: 0.000052,
  };
  tow = {
    x: width * 0.30,
    y: horizon + height * 0.235,
    len: width * 0.20,
    thick: height * 0.062,
    speed: 0.000052,
  };

  sun = { x: width * 0.22, y: horizon - height * 0.055, r: height * 0.052 };

  ripples = [];
  wake = [];
  drift = 0;
}

function draw() {
  t += 1;
  drift += (constrain((mouseX - width * 0.5) / width, -0.5, 0.5) - drift) * 0.008;

  drawSky();
  drawSun();
  drawWater();
  drawWakeTrail();
  drawTowLine();
  drawHull(tow, RUST, 1);
  drawHull(lead, STEEL, 0.86);
  drawSunColumn();
  drawRipples();
  drawGrain();

  step();
}

function step() {
  // both bodies move at one speed, the tug simply further along the same line
  const v = max(0.02, 0.16 + drift * 0.42);
  tow.x += v;
  lead.x += v;

  if (tow.x - tow.len > width * 1.3) {
    tow.x = -tow.len * 1.2;
    lead.x = tow.x + tow.len * 1.55;
    wake = [];
  }

  // the wake is written behind the hull and kept for a while
  wake.push({ x: tow.x - tow.len * 0.5, y: tow.y + tow.thick * 0.55, born: t });
  wake = wake.filter((w) => t - w.born < 900);

  for (const r of ripples) r.age += 1;
  ripples = ripples.filter((r) => r.age < 520);
}

function drawSky() {
  noStroke();
  const steps = 26;
  const horizon = height * 0.46;
  for (let i = 0; i < steps; i++) {
    const k = i / (steps - 1);
    fill(
      lerp(SKY_TOP[0], SKY_LOW[0], k),
      lerp(SKY_TOP[1], SKY_LOW[1], k),
      lerp(SKY_TOP[2], SKY_LOW[2], k)
    );
    rect(0, (horizon / steps) * i, width, horizon / steps + 1);
  }
}

function drawSun() {
  noStroke();
  const breath = 0.86 + 0.14 * sin(t * 0.0042);
  for (let i = 16; i > 0; i--) {
    const k = i / 16;
    fill(...SUN, 2.6 * (1 - k) * breath);
    ellipse(sun.x, sun.y, sun.r * 7 * k, sun.r * 7 * k);
  }
  fill(...SUN, 92 * breath);
  ellipse(sun.x, sun.y, sun.r * 1.5, sun.r * 1.5);
  fill(...SUN, 34);
  ellipse(sun.x, sun.y, sun.r * 3.1, sun.r * 3.1);
}

function drawWater() {
  const horizon = height * 0.46;
  const steps = 34;
  for (let i = 0; i < steps; i++) {
    const k = i / (steps - 1);
    const e = pow(k, 0.9);
    fill(
      lerp(SKY_LOW[0], WATER_LO[0], e),
      lerp(SKY_LOW[1], WATER_LO[1], e),
      lerp(SKY_LOW[2], WATER_LO[2], e)
    );
    rect(0, horizon + ((height - horizon) / steps) * i, width, (height - horizon) / steps + 1);
  }

  // long, slow lines of swell — the lake is not still, only unhurried
  noFill();
  const lines = 42;
  for (let i = 0; i < lines; i++) {
    const k = i / (lines - 1);
    const y = horizon + pow(k, 1.25) * (height - horizon);
    const near = pow(k, 1.1);
    stroke(...WATER_HI, 3 + 9 * near);
    strokeWeight(0.6 + 1.5 * near);
    beginShape();
    const seg = 34;
    for (let s = 0; s <= seg; s++) {
      const u = s / seg;
      const x = u * width;
      const h =
        noise(u * 3.1 + i * 0.05, i * 0.11, t * 0.0016) - 0.5;
      const amp = 2 + 11 * near;
      vertex(x, y + h * amp * 2 + sin(u * 6 + t * 0.004 + i) * amp * 0.35);
    }
    endShape();
  }
}

// the record of the crossing: thin lines widening behind, never in front
function drawWakeTrail() {
  noFill();
  for (let i = 0; i < wake.length; i += 2) {
    const w = wake[i];
    const age = t - w.born;
    const k = age / 900;
    const fade = pow(1 - k, 1.9);
    const spread = 6 + 120 * k;
    const lift = 4 + 26 * k;
    stroke(...WAKE, 20 * fade);
    strokeWeight(0.8);
    line(w.x, w.y - lift * 0.35, w.x + spread * 0.6, w.y + lift * 0.25);
    stroke(...WAKE, 11 * fade);
    line(w.x, w.y + lift * 0.5, w.x + spread * 0.45, w.y - lift * 0.15);
  }
}

// the line between them, sagging, taking the strain without complaint
function drawTowLine() {
  const ax = tow.x + tow.len * 0.44;
  const ay = tow.y - tow.thick * 0.34;
  const bx = lead.x - lead.len * 0.5;
  const by = lead.y + lead.thick * 0.1;

  noFill();
  stroke(...WAKE, 30);
  strokeWeight(1.1);
  beginShape();
  const seg = 26;
  for (let i = 0; i <= seg; i++) {
    const k = i / seg;
    const x = lerp(ax, bx, k);
    const sag = sin(k * PI) * (height * 0.055);
    const wob = sin(k * PI * 2.2 + t * 0.012) * 1.8;
    vertex(x, lerp(ay, by, k) + sag + wob);
  }
  endShape();
}

// a long low hull: not a character, just a body in the water
function drawHull(h, col, scale) {
  const y = h.y + sin(t * 0.006 + (scale < 1 ? 1.2 : 0)) * 1.6;
  noStroke();

  // shadow it casts on the water
  fill(12, 16, 18, 70);
  ellipse(h.x, y + h.thick * 0.62, h.len * 1.02, h.thick * 0.5);

  // hull body
  fill(...col, 216);
  beginShape();
  vertex(h.x - h.len * 0.5, y - h.thick * 0.18);
  vertex(h.x + h.len * 0.34, y - h.thick * 0.18);
  vertex(h.x + h.len * 0.5, y - h.thick * 0.02);
  vertex(h.x + h.len * 0.44, y + h.thick * 0.3);
  vertex(h.x - h.len * 0.46, y + h.thick * 0.3);
  vertex(h.x - h.len * 0.5, y + h.thick * 0.08);
  endShape(CLOSE);

  // the pale band of the deck line
  fill(...WAKE, 34);
  rect(h.x - h.len * 0.46, y - h.thick * 0.24, h.len * 0.78, h.thick * 0.07);

  // rust bleeding down the flank
  for (let i = 0; i < 7; i++) {
    const u = noise(i * 3.3, scale * 10) * 0.8 + 0.08;
    const px = h.x - h.len * 0.42 + u * h.len * 0.8;
    const len = h.thick * (0.1 + noise(i * 1.7, 4) * 0.24);
    fill(...RUST, 16 + 12 * noise(i * 2.1, t * 0.0008));
    rect(px, y - h.thick * 0.1, h.len * 0.012, len);
  }

  // the reflection, broken and doubled
  fill(...col, 26);
  beginShape();
  vertex(h.x - h.len * 0.44, y + h.thick * 0.36);
  vertex(h.x + h.len * 0.42, y + h.thick * 0.36);
  vertex(h.x + h.len * 0.36, y + h.thick * 0.36 + h.thick * 0.5);
  vertex(h.x - h.len * 0.38, y + h.thick * 0.36 + h.thick * 0.42);
  endShape(CLOSE);
}

// the sun's column on the water: light arriving slowly, staying a while
function drawSunColumn() {
  noStroke();
  const horizon = height * 0.46;
  for (let i = 0; i < 26; i++) {
    const k = i / 26;
    const y = horizon + pow(k, 1.35) * (height - horizon) * 0.9;
    const flick = 0.55 + 0.45 * noise(i * 0.7, t * 0.0035);
    const w = sun.r * (1.1 + 2.6 * k) * (0.72 + 0.28 * flick);
    fill(...SUN, 7 + 13 * (1 - k) * flick);
    rect(sun.x - w * 0.5 + sin(t * 0.006 + i * 0.4) * 6, y, w, height * 0.012);
  }
}

function drawRipples() {
  noFill();
  for (const r of ripples) {
    const k = r.age / 520;
    const fade = pow(1 - k, 1.6);
    const rad = pow(k, 0.7) * max(width, height) * 0.22;
    stroke(...WAKE, 26 * fade);
    strokeWeight(1);
    ellipse(r.x, r.y, rad * 2.4, rad * 0.7);
    stroke(...SUN, 14 * fade);
    ellipse(r.x, r.y, rad * 1.7, rad * 0.5);
  }
}

function drawGrain() {
  noStroke();
  for (let i = 0; i < 220; i++) {
    const x = noise(i * 1.7, t * 0.0004) * width;
    const y = noise(i * 2.9 + 30, t * 0.00035) * height;
    fill(...WAKE, 2 + 5 * noise(i * 0.9, t * 0.002));
    rect(x, y, 1.1, 1.1);
  }
}

function mousePressed() {
  ripples.push({ x: mouseX, y: mouseY, age: 0 });
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  buildLake();
}
