// 2026-12-12 — "The same photograph filed twice under two names, and a small
// machine someone soldered still blinking after he's gone."
//
// A field of quiet plates, each holding a faint pattern of its own. Now and
// then one plate borrows another's pattern outright, and for a few seconds the
// two look exactly alike — the same picture, filed twice, both of them sure of
// themselves. The borrowing spreads slowly, on its own, and nothing marks which
// one came first. Off in the top corner a single small plate keeps blinking at
// its own unhurried rate, indifferent to the copying, indifferent to whether
// anyone is in the room. Click or touch to make a copy happen by hand.

let plates = [];
let blinks = [];
let pointer = { x: -9999, y: -9999 };
let usingPointer = false;
let nextCopy = 0;
let holdTarget = 0;
let hold = 0;

const GROUND = [16, 16, 19];
const PLATE = [38, 38, 44];
const IVORY = [226, 220, 204];
const AMBER = [214, 158, 92];
const COOL = [166, 182, 196];

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makePattern(seed) {
  const rnd = mulberry32(seed * 7919 + 13);
  const n = 6 + Math.floor(rnd() * 5);
  const marks = [];
  for (let i = 0; i < n; i++) {
    marks.push({
      x: rnd(),
      y: rnd(),
      r: 0.08 + rnd() * 0.3,
      a: 0.25 + rnd() * 0.75,
      wobble: rnd() * Math.PI * 2,
    });
  }
  // one darker corner, so the plates read as photographs rather than noise
  marks.push({ x: rnd(), y: rnd(), r: 0.45 + rnd() * 0.35, a: -0.5, wobble: 0 });
  return marks;
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  windowResized();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  buildPlates();
  buildBlink();
  pointer.x = constrain(pointer.x, 0, width);
  pointer.y = constrain(pointer.y, 0, height);
}

function buildPlates() {
  plates = [];
  const step = Math.max(26, Math.min(width, height) * 0.075);
  const w = step * 0.68;
  const cols = Math.floor((width - step * 0.6) / step);
  const rows = Math.floor((height - step * 0.6) / step);
  const ox = (width - (cols - 1) * step) * 0.5;
  const oy = (height - (rows - 1) * step) * 0.5;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const seed = 1 + r * cols + col;
      plates.push({
        x: ox + col * step,
        y: oy + r * step,
        w: w,
        seed: seed,
        pattern: makePattern(seed),
        glow: 0,
        copiedAt: -99999,
        phase: (r * 1.7 + col * 2.3) % (Math.PI * 2),
      });
    }
  }
}

function buildBlink() {
  const step = Math.max(26, Math.min(width, height) * 0.075);
  blinks = [
    {
      x: width - step * 0.9,
      y: step * 0.9,
      w: step * 0.34,
      period: 2870,
      onFor: 260,
      offset: 640,
    },
  ];
}

function copyInto(targetIdx, sourceIdx) {
  const a = plates[sourceIdx];
  const b = plates[targetIdx];
  if (!a || !b || a === b) return;
  b.pattern = a.pattern;
  b.glow = 1;
  b.copiedAt = millis();
  a.glow = Math.max(a.glow, 0.55);
}

function nearestPlate(x, y) {
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < plates.length; i++) {
    const d = Math.hypot(plates[i].x - x, plates[i].y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function neighbourOf(idx) {
  const cols = Math.max(1, Math.round(Math.sqrt(plates.length)));
  const r = Math.floor(idx / cols);
  const c = idx % cols;
  const options = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nr = r + dr;
      const nc = c + dc;
      const nidx = nr * cols + nc;
      if (nidx >= 0 && nidx < plates.length && nc >= 0) options.push(nidx);
    }
  }
  if (!options.length) return (idx + 1) % plates.length;
  return options[Math.floor(Math.random() * options.length)];
}

function draw() {
  background(GROUND[0], GROUND[1], GROUND[2]);

  const t = millis() * 0.001;
  hold += (holdTarget - hold) * 0.06;

  if (millis() > nextCopy) {
    nextCopy = millis() + 1500 + Math.random() * 2600;
    const source = Math.floor(Math.random() * plates.length);
    copyInto(neighbourOf(source), source);
  }

  drawPlates(t);
  drawBlink(t);
  drawVignette();
}

function drawPlates(t) {
  const glowDecay = 0.985 - hold * 0.002;

  for (const p of plates) {
    p.glow *= glowDecay;

    let near = 0;
    if (usingPointer) {
      const d = Math.hypot(p.x - pointer.x, p.y - pointer.y);
      near = 1 - constrain(d / (Math.min(width, height) * 0.3), 0, 1);
      near *= near;
    }

    const breathe = 0.5 + 0.5 * Math.sin(t * 0.22 + p.phase);
    const base = 0.1 + breathe * 0.06;
    const lift = Math.min(1, p.glow * 0.85 + near * 0.4);

    // the plate itself: a card slightly lighter than the ground
    noStroke();
    fill(
      lerp(PLATE[0], IVORY[0], lift * 0.16),
      lerp(PLATE[1], IVORY[1], lift * 0.16),
      lerp(PLATE[2], IVORY[2], lift * 0.16),
      255
    );
    rect(p.x - p.w * 0.5, p.y - p.w * 0.5, p.w, p.w, 1.5);

    // the pattern inside: this is the "photograph"
    for (const m of p.pattern) {
      const px = p.x - p.w * 0.38 + m.x * p.w * 0.76;
      const py = p.y - p.w * 0.38 + m.y * p.w * 0.76;
      const r = m.r * p.w * 0.5;
      const wob = 1 + 0.06 * Math.sin(t * 0.7 + m.wobble);
      if (m.a < 0) {
        fill(GROUND[0], GROUND[1], GROUND[2], Math.min(200, -m.a * 255));
      } else {
        const c = p.seed % 3 === 0 ? AMBER : p.seed % 3 === 1 ? COOL : IVORY;
        const a = (base + lift * 0.75) * m.a * 210;
        fill(c[0], c[1], c[2], Math.min(235, a));
      }
      ellipse(px, py, r * 2 * wob, r * 2 * wob);
    }

    // the moment after copying: a pale edge, then it fades
    if (p.glow > 0.01) {
      noFill();
      stroke(IVORY[0], IVORY[1], IVORY[2], p.glow * 120);
      strokeWeight(0.7);
      rect(p.x - p.w * 0.5 - 1.5, p.y - p.w * 0.5 - 1.5, p.w + 3, p.w + 3, 1.5);
    }
  }
}

// one small plate somewhere else entirely, blinking at its own rate
function drawBlink(t) {
  noStroke();
  for (const b of blinks) {
    const ms = (millis() + b.offset) % b.period;
    let on = 0;
    if (ms < b.onFor) on = 1 - Math.pow(ms / b.onFor, 2.2);
    else on = Math.max(0, 0.16 - (ms - b.onFor) / b.period) * 1.6;

    const halo = 0.12 + on * 0.9;
    fill(AMBER[0], AMBER[1], AMBER[2], 26 * halo);
    ellipse(b.x, b.y, b.w * 6, b.w * 6);
    fill(AMBER[0], AMBER[1], AMBER[2], 60 * halo);
    ellipse(b.x, b.y, b.w * 2.6, b.w * 2.6);
    fill(255, 238, 208, 60 + 195 * on);
    rect(b.x - b.w * 0.5, b.y - b.w * 0.5, b.w, b.w, 1);

    // the faint wire it still hangs on
    stroke(120, 118, 112, 26);
    strokeWeight(0.6);
    line(b.x, 0, b.x, b.y - b.w);
    noStroke();
  }
}

function drawVignette() {
  noStroke();
  const g = drawingContext.createRadialGradient(
    width * 0.5, height * 0.52, Math.min(width, height) * 0.2,
    width * 0.5, height * 0.52, Math.max(width, height) * 0.85
  );
  g.addColorStop(0, "rgba(16,16,19,0)");
  g.addColorStop(1, "rgba(6,6,8,0.86)");
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, 0, width, height);
}

function copyAt(x, y) {
  const i = nearestPlate(x, y);
  if (i < 0) return;
  copyInto(neighbourOf(i), i);
}

function mouseMoved() {
  usingPointer = true;
  pointer.x = mouseX;
  pointer.y = mouseY;
}

function mouseDragged() {
  usingPointer = true;
  pointer.x = mouseX;
  pointer.y = mouseY;
}

function mousePressed() {
  usingPointer = true;
  pointer.x = mouseX;
  pointer.y = mouseY;
  holdTarget = 1;
  copyAt(mouseX, mouseY);
}

function mouseReleased() {
  holdTarget = 0;
}

function touchStarted() {
  usingPointer = true;
  pointer.x = mouseX;
  pointer.y = mouseY;
  holdTarget = 1;
  copyAt(mouseX, mouseY);
}

function touchMoved() {
  pointer.x = mouseX;
  pointer.y = mouseY;
}

function touchEnded() {
  holdTarget = 0;
}
