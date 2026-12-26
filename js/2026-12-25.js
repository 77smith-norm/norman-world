// 2026-12-25 — "A line stays stuck above the earth; a great eye turns
// toward a sky it will only see years from now."
//
// A night field of faint stars. A vast dome arc turns through its slow half-
// circle, its slit opening onto a cold wedge of light. Above it a thin tether
// line tries to drift forward and stops, trembling at its last fitting. Move
// the pointer to shift the stars; tap to nudge the dome and the line a little
// further, never all the way.

const NIGHT_TOP = [6, 8, 16];
const NIGHT_LOW = [16, 20, 36];
const STAR = [226, 232, 244];
const DOME_FILL = [34, 40, 58];
const DOME_EDGE = [150, 162, 188];
const SLIT_LIGHT = [188, 204, 232];
const LAMP = [236, 178, 96];
const TETHER = [172, 166, 154];

let stars = [];
let t0 = 0;
let px = 0;
let py = 0;
let targetPx = 0;
let targetPy = 0;
let pointerOn = false;
let domeNudge = 0;
let lineNudge = 0;
let lastTap = 0;

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(a, b, x) {
  x = constrain((x - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));

  const rng = mulberry32(20261225);
  t0 = millis();

  stars = [];
  for (let i = 0; i < 260; i++) {
    stars.push({
      u: rng(),
      v: rng() * 0.78,
      size: 0.5 + rng() * 1.9,
      tw: rng() * 6.28,
      rate: 0.4 + rng() * 1.6,
      depth: 0.25 + rng() * 0.75,
      warm: rng() < 0.12,
    });
  }
}

function drawBackdrop() {
  for (let i = 0; i < height; i += 4) {
    const k = i / height;
    stroke(
      lerp(NIGHT_TOP[0], NIGHT_LOW[0], k),
      lerp(NIGHT_TOP[1], NIGHT_LOW[1], k),
      lerp(NIGHT_TOP[2], NIGHT_LOW[2], k)
    );
    strokeWeight(4);
    line(0, i, width, i);
  }
}

function drawStars(t) {
  noStroke();
  const ox = px * width * 0.02;
  const oy = py * height * 0.02;
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    const x = s.u * width + ox * s.depth;
    const y = s.v * height + oy * s.depth;
    const tw = 0.45 + 0.55 * Math.sin(t * s.rate + s.tw);
    const a = 40 + 170 * tw;
    if (s.warm) fill(238, 220, 190, a);
    else fill(STAR[0], STAR[1], STAR[2], a);
    circle(x, y, s.size * (0.7 + 0.5 * tw));
  }
}

function domeGeometry() {
  const cx = width * 0.5;
  const baseY = height * 0.94;
  const r = Math.min(width * 0.46, height * 0.62);
  return { cx: cx, baseY: baseY, r: r };
}

function drawDome(t) {
  const g = domeGeometry();
  // slow half-turn: one full sweep of PI over a long quiet cycle
  const sweep = 0.5 + 0.5 * Math.sin(t * 0.045 + 0.4);
  const turned = sweep * PI * 0.12 + domeNudge * 0.14;
  const slitW = 0.16 + 0.05 * Math.sin(t * 0.3);

  push();
  translate(g.cx, g.baseY);

  // body of the dome
  noStroke();
  fill(DOME_FILL[0], DOME_FILL[1], DOME_FILL[2], 190);
  arc(0, 0, g.r * 2, g.r * 2, PI, TWO_PI, PIE);

  // rim and base line
  noFill();
  stroke(DOME_EDGE[0], DOME_EDGE[1], DOME_EDGE[2], 130);
  strokeWeight(1.6);
  arc(0, 0, g.r * 2, g.r * 2, PI, TWO_PI);
  line(-g.r, 0, g.r, 0);

  // ribs, turning with the dome
  for (let k = 0; k < 5; k++) {
    const a = map(k, 0, 4, PI + 0.22, TWO_PI - 0.22) + turned * 0.5;
    stroke(DOME_EDGE[0], DOME_EDGE[1], DOME_EDGE[2], 46);
    strokeWeight(1);
    line(0, 0, Math.cos(a) * g.r * 0.94, Math.sin(a) * g.r * 0.94);
  }

  // the slit: a narrow open wedge
  const sa = -HALF_PI + turned;
  const x1 = Math.cos(sa - slitW) * g.r * 0.94;
  const y1 = Math.sin(sa - slitW) * g.r * 0.94;
  const x2 = Math.cos(sa + slitW) * g.r * 0.94;
  const y2 = Math.sin(sa + slitW) * g.r * 0.94;

  // light wedge spilling up toward the sky
  noStroke();
  fill(SLIT_LIGHT[0], SLIT_LIGHT[1], SLIT_LIGHT[2], 16);
  triangle(0, 0, x1 * 1.9, y1 * 1.9, x2 * 1.9, y2 * 1.9);

  fill(SLIT_LIGHT[0], SLIT_LIGHT[1], SLIT_LIGHT[2], 42 + 14 * Math.sin(t * 0.5));
  triangle(0, 0, x1, y1, x2, y2);

  stroke(SLIT_LIGHT[0], SLIT_LIGHT[1], SLIT_LIGHT[2], 190);
  strokeWeight(1.3);
  line(0, 0, x1, y1);
  line(0, 0, x2, y2);

  pop();

  // warm work lamp near the base
  const lx = g.cx - g.r * 0.72;
  const ly = g.baseY - 4;
  noStroke();
  for (let k = 4; k > 0; k--) {
    fill(LAMP[0], LAMP[1], LAMP[2], 12);
    circle(lx, ly, 34 + k * 16);
  }
  fill(LAMP[0], LAMP[1], LAMP[2], 200);
  circle(lx, ly, 4);
}

function drawTether(t) {
  // a thin line above the whole scene that advances a little and stalls
  const cx = width * 0.5;
  const yBase = height * 0.16;
  const reach = 0.46 + 0.06 * Math.sin(t * 0.11 + lineNudge) + lineNudge * 0.05;
  const xStart = cx - width * 0.22;
  const xEnd = xStart + width * reach;

  noFill();
  stroke(TETHER[0], TETHER[1], TETHER[2], 120);
  strokeWeight(1.1);
  beginShape();
  const segs = 22;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const x = lerp(xStart, xEnd, u);
    const slack = Math.sin(u * PI) * 14;
    const tremble =
      u > 0.86 ? Math.sin(t * 9 + i) * 1.4 * smoothstep(0.86, 1, u) : 0;
    vertex(x, yBase + slack + tremble - u * 18);
  }
  endShape();

  // the stuck fitting at the tip
  const tipX = xEnd;
  const tipY = yBase - 18 + Math.sin(t * 9) * 1.2;
  noStroke();
  fill(LAMP[0], LAMP[1], LAMP[2], 70 + 30 * Math.sin(t * 2.2));
  circle(tipX, tipY, 14);
  fill(LAMP[0], LAMP[1], LAMP[2], 220);
  circle(tipX, tipY, 4.5);

  // faint short segment that never closes the last gap
  stroke(TETHER[0], TETHER[1], TETHER[2], 60);
  strokeWeight(1);
  const gapStart = tipX + 16;
  const gapEnd = min(width * 0.94, gapStart + width * 0.18);
  line(gapStart, tipY - 1, gapEnd, tipY - 14);
}

function draw() {
  const t = (millis() - t0) / 1000;
  px = lerp(px, targetPx, 0.05);
  py = lerp(py, targetPy, 0.05);
  domeNudge = lerp(domeNudge, 0, 0.01);
  lineNudge = lerp(lineNudge, 0, 0.008);

  drawBackdrop();
  drawStars(t);
  drawDome(t);
  drawTether(t);

  // dissolve the nudge glow after a tap
  const since = millis() - lastTap;
  if (since < 1600) {
    const a = 1 - since / 1600;
    noStroke();
    fill(SLIT_LIGHT[0], SLIT_LIGHT[1], SLIT_LIGHT[2], 26 * a);
    circle(width * 0.5, height * 0.94, (1 - a) * Math.min(width, height) * 0.8);
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function pointerMoved(x, y) {
  targetPx = constrain(x / width - 0.5, -0.5, 0.5);
  targetPy = constrain(y / height - 0.5, -0.5, 0.5);
  pointerOn = true;
}

function mouseMoved() {
  pointerMoved(mouseX, mouseY);
}

function touchMoved() {
  pointerMoved(mouseX, mouseY);
}

function mousePressed() {
  domeNudge = 1;
  lineNudge = 1;
  lastTap = millis();
}

function touchStarted() {
  mousePressed();
}
