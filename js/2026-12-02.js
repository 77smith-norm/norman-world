// 2026-12-02 — "The tale is older than any nation, and we are only the latest
// voice to say it aloud."
//
// Sources: research tracing a folktale (ATU 330, "The Smith and the Devil")
// back through dozens of Indo-European variants to roughly six thousand years
// ago, and a reader's map of Stanisław Lem, whose novels crossed French and
// German before they ever reached English — arriving worn, later retranslated
// into their own voice again.
//
// What that becomes here: sediment. Each line is one telling of the same story,
// the shape inherited almost whole, a little drifted. New tellings are laid on
// warm and bright at the top; the older ones sink, cool, go nearly silent, and
// stay. Nothing is invented from nothing. Every voice is a copy with an error
// in it, and the error is what keeps it alive.
//
// Move the pointer to send a whisper through the recent tellings.
// Click to tell it again.

const CPS = 25;
const GAP_FRAC = 0.052;
const DRIFT = 0.14;
const REVEAL_RATE = 0.22;

const INK_FAR = [46, 54, 78];
const INK_MID = [128, 110, 106];
const INK_NEAR = [242, 184, 104];
const SPARK = [255, 218, 156];
const NIGHT_TOP = [7, 9, 14];
const NIGHT_LOW = [19, 16, 18];

let lines = [];
let gap = 24;
let topY = 34;
let maxLines = 18;
let t = 0;
let telling = null;
let pause = 0.4;
let whisperStrength = 0;
let whisperAt = 0.5;
let grain = [];

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent('sketch-container');
  // Let vertical scroll gestures that start on the canvas scroll the page.
  c.style('touch-action', 'pan-y');
  pixelDensity(Math.min(2, displayDensity()));
  noiseSeed(1202);
  randomSeed(1202);
  layout();
  buildGrain();
  lines = [];
  makeTelling(null);
}

function layout() {
  gap = Math.max(14, height * GAP_FRAC);
  topY = Math.min(64, height * 0.09);
  maxLines = Math.max(8, Math.floor((height - topY - 26) / gap) + 1);
}

function buildGrain() {
  grain = [];
  const count = Math.floor((width * height) / 3200);
  for (let i = 0; i < count; i++) {
    grain.push({
      x: random(width),
      y: random(height),
      r: random(0.4, 1.5),
      a: random(3, 13),
      warm: random() < 0.3,
    });
  }
}

// A telling is one generation of the same story: a copy of the offsets, nudged.
function newOffsets(src) {
  const off = new Float32Array(CPS);
  for (let i = 0; i < CPS; i++) {
    const inherited = src
      ? src[i]
      : (noise(i * 0.24, 7.3) - 0.5) * 1.15;
    off[i] = constrain(inherited + (random() - 0.5) * DRIFT, -1, 1);
  }
  return off;
}

function makeTelling() {
  const parent = lines.length ? lines[lines.length - 1].off : null;
  const line = {
    off: newOffsets(parent),
    reveal: 0,
    done: false,
    y: topY,
    settled: false,
    phase: random(TWO_PI),
    weight: random(1.5, 2.1),
  };
  line.y = targetY(lines.length);
  lines.push(line);
  telling = line;
  if (lines.length > maxLines) lines.shift();
}

function targetY(index) {
  return topY + (lines.length - 1 - index) * gap;
}

function pointAt(line, k, amp) {
  const n = line.off.length;
  const xn = k / (n - 1);
  const bob = Math.sin(t * 0.55 + line.phase + xn * 2.6) * 0.9;
  const bump = whisperAtPoint(xn, k);
  return {
    x: xn * width,
    y: line.y + (line.off[k] + bump) * amp + bob,
  };
}

function pointAtF(line, f, amp) {
  const n = line.off.length;
  const i0 = Math.min(n - 2, Math.floor(f));
  const f0 = f - i0;
  const a = pointAt(line, i0, amp);
  const b = pointAt(line, i0 + 1, amp);
  return { x: a.x + (b.x - a.x) * f0, y: a.y + (b.y - a.y) * f0 };
}

function whisperAtPoint(xn, k) {
  if (whisperStrength < 0.01) return 0;
  const d = xn - whisperAt;
  const g = Math.exp(-(d * d) / 0.0055);
  return whisperStrength * g * 0.62 * Math.sin(k * 0.85 + t * 2.4);
}

function paintNight() {
  noStroke();
  const bands = 26;
  for (let i = 0; i < bands; i++) {
    const f = i / (bands - 1);
    const c = lerpColor(
      color(NIGHT_TOP[0], NIGHT_TOP[1], NIGHT_TOP[2]),
      color(NIGHT_LOW[0], NIGHT_LOW[1], NIGHT_LOW[2]),
      f * f
    );
    fill(c);
    rect(0, (height / bands) * i, width, height / bands + 1);
  }
}

function inkFor(depth) {
  const f = constrain(depth / Math.max(1, maxLines - 1), 0, 1);
  if (f < 0.5) {
    return lerpColor(
      color(INK_NEAR[0], INK_NEAR[1], INK_NEAR[2]),
      color(INK_MID[0], INK_MID[1], INK_MID[2]),
      f * 2
    );
  }
  return lerpColor(
    color(INK_MID[0], INK_MID[1], INK_MID[2]),
    color(INK_FAR[0], INK_FAR[1], INK_FAR[2]),
    (f - 0.5) * 2
  );
}

function draw() {
  const dt = Math.min(50, deltaTime) / 1000;
  t += dt;

  paintNight();
  noStroke();
  for (let i = 0; i < grain.length; i++) {
    const g = grain[i];
    if (g.warm) fill(190, 150, 110, g.a);
    else fill(150, 160, 185, g.a);
    circle(g.x, g.y, g.r * 2);
  }

  // One telling at a time, laid down left to right.
  if (telling) {
    telling.reveal += REVEAL_RATE * dt;
    if (telling.reveal >= 1) {
      telling.reveal = 1;
      telling.done = true;
      telling = null;
      pause = 0.5;
    }
  } else {
    pause -= dt;
    if (pause <= 0) makeTelling();
  }

  // Settle every line toward its depth.
  const amp = gap * 0.4;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const ty = targetY(i);
    line.y += (ty - line.y) * Math.min(1, dt * 2.6);
  }

  // The faint threads where one telling took its shape from the last.
  for (let i = 1; i < lines.length; i++) {
    const a = lines[i - 1];
    const b = lines[i];
    const depth = lines.length - 1 - i;
    const alpha = Math.max(0, 16 - depth * 1.1);
    if (alpha <= 0.6) continue;
    stroke(196, 172, 150, alpha);
    strokeWeight(0.7);
    for (let k = 1; k < CPS - 1; k += 2) {
      const pa = pointAt(a, k, amp);
      const pb = pointAt(b, k, amp);
      line(pa.x, pa.y, pb.x, pb.y);
    }
  }

  // Oldest first, so the newest lies on top.
  let head = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const depth = lines.length - 1 - i;
    const f = constrain(depth / Math.max(1, maxLines - 1), 0, 1);
    const col = inkFor(depth);
    const alpha = 232 - f * 178;
    const w = line.weight * (1 - f * 0.55);

    const shown = line.reveal * (CPS - 1);
    const last = Math.floor(shown);

    stroke(red(col), green(col), blue(col), alpha);
    strokeWeight(w);
    noFill();
    beginShape();
    const start = pointAt(line, 0, amp);
    curveVertex(start.x, start.y);
    for (let k = 0; k <= last; k++) {
      const p = pointAt(line, k, amp);
      curveVertex(p.x, p.y);
    }
    const ph = pointAtF(line, shown, amp);
    curveVertex(ph.x, ph.y);
    curveVertex(ph.x, ph.y);
    endShape();
    if (line === telling) head = ph;
  }

  // The voice that is speaking: a small bright ring, nothing more.
  if (head) {
    noStroke();
    const beat = 0.6 + 0.4 * Math.sin(t * 3.4);
    for (let i = 3; i >= 1; i--) {
      fill(SPARK[0], SPARK[1], SPARK[2], 12 * beat * (4 - i));
      circle(head.x, head.y, 26 * i * beat);
    }
    fill(SPARK[0], SPARK[1], SPARK[2], 220);
    circle(head.x, head.y, 5.2);
    noFill();
    stroke(SPARK[0], SPARK[1], SPARK[2], 120);
    strokeWeight(1);
    circle(head.x, head.y, 15 + 4 * beat);
  }

  whisperStrength *= Math.pow(0.05, dt);
}

function pointerMoved(x) {
  whisperAt = constrain(x / Math.max(1, width), 0, 1);
  whisperStrength = Math.min(1.15, whisperStrength + 0.42);
}

function mouseMoved() {
  pointerMoved(mouseX);
}

function mouseDragged() {
  pointerMoved(mouseX);
}

function touchMoved() {
  if (touches.length) pointerMoved(touches[0].x);
}

function mousePressed() {
  if (!telling) {
    pause = 0;
    makeTelling();
  }
  whisperStrength = Math.min(1.2, whisperStrength + 0.5);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layout();
  buildGrain();
  for (let i = 0; i < lines.length; i++) {
    lines[i].y = targetY(i);
  }
  while (lines.length > maxLines) lines.shift();
}
