// 2026-12-07 — "Three kilometers of cold air carry one hut's small readings
// home, five minutes apart, all winter."
//
// A single thin arc spans the dark: one cold line of air between a hut and a
// house. Every five minutes a small packet of warmth starts at one end and
// crosses, and the far end answers with one bloom of light before going quiet
// again. Snow drifts through the crossing. Move the mouse and the air bends,
// so the packet has to travel a longer path; click to send one early. Stop and
// the valley settles, and the only thing happening is the waiting.

let pulses = [];
let blooms = [];
let snow = [];
let wind = 0;
let windTarget = 0;
let lastSpawn = 0;
let arcPts = [];
let ridge = [];
let ticks = [];

const PERIOD = 5200; // one "five minutes" compressed
const TRAVEL = 4200;

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  noiseSeed(1207);
  randomSeed(1207);
  buildScene();
  lastSpawn = millis() - PERIOD * 0.55;
  windowResized();
}

function buildScene() {
  // the air between the two ends, as a bowed line
  arcPts = [];
  const ax = width * 0.13;
  const ay = height * 0.5;
  const bx = width * 0.87;
  const by = height * 0.58;
  const cx = (ax + bx) * 0.5;
  const cy = Math.min(ay, by) - height * 0.2;
  for (let i = 0; i <= 160; i++) {
    const t = i / 160;
    const u = 1 - t;
    arcPts.push({
      x: u * u * ax + 2 * u * t * cx + t * t * bx,
      y: u * u * ay + 2 * u * t * cy + t * t * by,
    });
  }

  // a low snow ridge, so the arc has ground to be above
  ridge = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    ridge.push({
      x: t * width,
      y: height * 0.8 - noise(t * 2.2, 9.1) * height * 0.16,
    });
  }

  // tally marks along the bottom: five-minute intervals, counted
  ticks = [];
  for (let i = 0; i < 48; i++) {
    ticks.push({ x: width * 0.5 + (i - 24) * 9, a: i === 0 ? 1 : 0 });
  }

  snow = [];
  const n = Math.floor((width * height) / 22000);
  for (let i = 0; i < n; i++) {
    snow.push({
      x: random(width),
      y: random(height),
      r: random(0.5, 1.7),
      vx: random(0.05, 0.35),
      vy: random(0.12, 0.55),
      ph: random(TWO_PI),
    });
  }
}

function pointOnArc(t) {
  const i = constrain(t, 0, 1) * (arcPts.length - 1);
  const a = arcPts[Math.floor(i)];
  const b = arcPts[Math.min(arcPts.length - 1, Math.ceil(i))];
  const f = i - Math.floor(i);
  return { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f) };
}

function sendPulse(early) {
  pulses.push({
    born: millis(),
    life: early ? TRAVEL * 0.72 : TRAVEL,
    wob: random(TWO_PI),
  });
}

function draw() {
  // night over snow
  const g = drawingContext.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, color(9, 14, 24).toString());
  g.addColorStop(0.62, color(15, 22, 34).toString());
  g.addColorStop(1, color(20, 27, 40).toString());
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, 0, width, height);

  windTarget = map(mouseX || width * 0.5, 0, width, 1, -1, true) * 26;
  wind = lerp(wind, windTarget, 0.03);

  drawSnow();
  drawRidge();
  drawAir();
  drawTicks();
  drawEnds();
  drawPulses();
  drawBlooms();

  if (millis() - lastSpawn > PERIOD) {
    sendPulse(false);
    lastSpawn = millis();
  }
}

function drawAir() {
  noFill();
  for (let i = 0; i < arcPts.length - 1; i++) {
    const p = arcPts[i];
    const bend = sin(i * 0.09 + frameCount * 0.006) * 1.6 + wind * (i / arcPts.length);
    stroke(140, 172, 210, 26 + 14 * sin(i * 0.05 - frameCount * 0.01));
    strokeWeight(1);
    point(p.x, p.y + bend);
  }
}

function drawRidge() {
  noStroke();
  fill(28, 36, 52);
  beginShape();
  vertex(0, height);
  for (const p of ridge) vertex(p.x, p.y);
  vertex(width, height);
  endShape(CLOSE);

  // a single far light: the house that listens
  const hx = width * 0.87;
  const hy = height * 0.58 + height * 0.2;
  const breathe = 0.45 + 0.25 * sin(frameCount * 0.017);
  noStroke();
  fill(246, 186, 122, 40 * breathe);
  ellipse(hx, hy, 40, 40);
  fill(246, 196, 136, 150 * breathe);
  ellipse(hx, hy, 4.2, 4.2);
}

function drawEnds() {
  const a = pointOnArc(0);
  const b = pointOnArc(1);
  noStroke();
  fill(120, 150, 190, 90);
  ellipse(a.x, a.y, 3, 3);
  fill(190, 210, 235, 120);
  ellipse(b.x, b.y, 2.4, 2.4);
}

function drawPulses() {
  noStroke();
  for (let i = pulses.length - 1; i >= 0; i--) {
    const p = pulses[i];
    const age = millis() - p.born;
    const t = age / p.life;
    if (t >= 1) {
      blooms.push({ x: pointOnArc(1).x, y: pointOnArc(1).y, born: millis() });
      pulses.splice(i, 1);
      continue;
    }
    const base = pointOnArc(t);
    const lift = sin(t * PI) * 1.0;
    const x = base.x;
    const y = base.y + wind * sin(t * PI) * (1 - t) + sin(age * 0.004 + p.wob) * lift;

    // trail
    for (let k = 1; k <= 7; k++) {
      const tt = t - k * 0.012;
      if (tt < 0) continue;
      const q = pointOnArc(tt);
      fill(242, 176, 106, 60 / k);
      ellipse(q.x, q.y + wind * sin(tt * PI) * (1 - tt), 2.6 / k + 0.6, 2.6 / k + 0.6);
    }
    fill(255, 208, 150, 220);
    ellipse(x, y, 3.6, 3.6);
    fill(255, 226, 186, 60);
    ellipse(x, y, 16, 16);
  }
}

function drawBlooms() {
  noFill();
  for (let i = blooms.length - 1; i >= 0; i--) {
    const b = blooms[i];
    const age = millis() - b.born;
    const t = age / 1900;
    if (t >= 1) {
      blooms.splice(i, 1);
      continue;
    }
    for (let k = 0; k < 2; k++) {
      const tt = constrain(t - k * 0.18, 0, 1);
      stroke(246, 190, 130, 90 * (1 - tt) * (1 - tt));
      strokeWeight(1);
      ellipse(b.x, b.y, 12 + tt * 90, 12 + tt * 90);
    }
  }
}

function drawSnow() {
  noStroke();
  for (const s of snow) {
    s.x += s.vx + wind * 0.09 + sin(frameCount * 0.01 + s.ph) * 0.12;
    s.y += s.vy;
    if (s.y > height + 4) {
      s.y = -4;
      s.x = random(width);
    }
    if (s.x > width + 4) s.x = -4;
    if (s.x < -4) s.x = width + 4;
    fill(200, 216, 236, 30 + 40 * sin(frameCount * 0.02 + s.ph));
    ellipse(s.x, s.y, s.r, s.r);
  }
}

function drawTicks() {
  // five minutes, over and over, all winter
  noStroke();
  for (let i = 0; i < ticks.length; i++) {
    const t = ticks[i];
    const near = pulses.length > 0 ? 0 : 1;
    const lit = i % 12 === 0 ? 0.5 : 0.18;
    fill(180, 200, 225, 255 * lit * near * 0.4);
    rect(t.x, height * 0.93, 1, i % 12 === 0 ? 9 : 5);
  }
}

function mousePressed() {
  sendPulse(true);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  buildScene();
}
