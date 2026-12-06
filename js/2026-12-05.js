// 2026-12-05 — "Someone wrapped the wild thing in a towel, not to tame it, but
// to see whether it would live."
//
// Sources: owlsintowels.org, where wildlife rehabilitators wrap owls in fabric
// so they can be weighed, treated and fed — the towel is not a cage and not a
// comfort, it is the only way a person can hold something that would otherwise
// break itself against the walls. And Quanta on the insects that live in the
// snow and survive temperatures that should have killed them.
//
// What that becomes here: a warm small thing at the centre, and a cloth that
// keeps folding over it. The folds are not a lid; they loosen and tighten on
// their own slow breath, and the warmth shows through the seam either way.
//
// Move the pointer near the middle to open the cloth a little. Click for a
// held breath.

const COLD = [19, 24, 31];
const COLD_LOW = [27, 33, 41];
const CLOTH = [92, 104, 118];
const CLOTH_DIM = [58, 68, 80];
const CLOTH_HI = [150, 163, 178];
const WARM = [214, 154, 96];
const CORE = [236, 190, 132];
const SNOW = [214, 224, 232];

let bands = [];
let t = 0;
let gap = 0.18;
let breath = 0;
let px = -9999;
let py = -9999;
let hasPointer = false;
let bg;
let glow;

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent('sketch-container');
  c.style('touch-action', 'pan-y');
  pixelDensity(Math.min(2, displayDensity()));
  noiseSeed(1205);
  randomSeed(1205);
  layout();
}

function layout() {
  buildBackground();
  buildGlow();
  buildBands();
}

function buildBackground() {
  bg = createGraphics(width, height);
  bg.pixelDensity(1);
  const ctx = bg.drawingContext;
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, `rgb(${COLD[0]},${COLD[1]},${COLD[2]})`);
  grad.addColorStop(0.55, `rgb(${COLD_LOW[0]},${COLD_LOW[1]},${COLD_LOW[2]})`);
  grad.addColorStop(1, `rgb(${COLD[0]},${COLD[1]},${COLD[2] + 2})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // A slow diagonal of cold light, like a window high on a wall.
  bg.noStroke();
  for (let i = 0; i < 7; i++) {
    const y = height * (0.05 + i * 0.09);
    bg.fill(SNOW[0], SNOW[1], SNOW[2], 2.4);
    bg.beginShape();
    bg.vertex(0, y);
    for (let x = 0; x <= width; x += 40) {
      bg.vertex(x, y + sin(x * 0.0031 + i * 2.1) * 5);
    }
    bg.vertex(width, y + 10);
    bg.vertex(0, y + 10);
    bg.endShape(CLOSE);
  }
}

function buildGlow() {
  glow = createGraphics(ceil(width * 0.9), ceil(height * 0.9));
  glow.pixelDensity(1);
  glow.clear();
  const cx = glow.width / 2;
  const cy = glow.height / 2;
  const r = Math.min(glow.width, glow.height) * 0.5;
  const ctx = glow.drawingContext;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, `rgba(${CORE[0]},${CORE[1]},${CORE[2]},0.55)`);
  g.addColorStop(0.28, `rgba(${WARM[0]},${WARM[1]},${WARM[2]},0.26)`);
  g.addColorStop(0.62, `rgba(${WARM[0]},${WARM[1]},${WARM[2]},0.07)`);
  g.addColorStop(1, `rgba(${WARM[0]},${WARM[1]},${WARM[2]},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, glow.width, glow.height);
}

function buildBands() {
  bands = [];
  const count = constrain(floor(height / 16), 22, 54);
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    bands.push({
      u,
      // distance from the seam, 0 at the middle, 1 at the edges
      d: abs(u - 0.5) * 2,
      phase: random(0, TAU),
      speed: random(0.6, 1.4),
      wide: random(0.7, 1.3),
      tone: random(),
      fold: random(0.4, 1.6),
    });
  }
}

function draw() {
  t += 0.006;
  image(bg, 0, 0, width, height);

  // The breath: slow by default, faster if someone is close.
  let near = 0;
  if (hasPointer) {
    const dd = dist(px, py, width * 0.5, height * 0.5);
    near = constrain(1 - dd / (Math.min(width, height) * 0.55), 0, 1);
  }
  breath *= 0.955;
  const want = 0.13 + 0.1 * sin(t * 0.9) + 0.06 * (noise(t * 0.22) - 0.5) + near * 0.26 + breath * 0.4;
  gap += (want - gap) * 0.045;

  // The warmth underneath, breathing on its own.
  const beat = 0.82 + 0.18 * sin(t * 1.6);
  push();
  tint(255, 255 * beat);
  imageMode(CENTER);
  image(glow, width * 0.5, height * 0.5);
  pop();
  imageMode(CORNER);
  noTint();

  drawCloth();

  // The seam itself: a thin bright line, never fully closed.
  noStroke();
  const seamA = 40 + 30 * sin(t * 1.6);
  fill(CORE[0], CORE[1], CORE[2], seamA * 0.5);
  rect(width * 0.5 - width * 0.34, height * 0.5 - 1.2, width * 0.68, 2.4);

  drawSnow();
}

// Horizontal folds, pulled from above and below, leaving a seam in the middle.
function drawCloth() {
  const seamY = height * 0.5;
  const openPx = gap * Math.min(height * 0.42, width * 0.3);

  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    const side = b.u < 0.5 ? -1 : 1;
    const base = side < 0
      ? lerp(-height * 0.12, seamY - openPx, b.d)
      : lerp(seamY + openPx, height * 1.12, b.d);

    // Each fold settles differently; the cloth is not symmetrical.
    const wob = sin(t * b.speed + b.phase) * 7 * b.fold;
    const settle = (noise(b.u * 4.2, t * 0.35) - 0.5) * 22 * b.wide;
    const y = base + wob + settle;

    const thick = lerp(6, 26, noise(b.u * 2.6)) * b.wide;
    const alpha = lerp(150, 232, b.tone) * (1 - 0.35 * abs(b.u - 0.5));
    const col = b.tone > 0.62 ? CLOTH : CLOTH_DIM;

    // A soft band: several stacked strokes rather than one hard edge.
    noFill();
    for (let k = 0; k < 3; k++) {
      const off = (k - 1) * thick * 0.42;
      const a = alpha * (k === 1 ? 1 : 0.42);
      stroke(col[0], col[1], col[2], a);
      strokeWeight(thick * (k === 1 ? 0.62 : 0.3));
      beginShape();
      for (let x = -40; x <= width + 40; x += 32) {
        const yy =
          y +
          off +
          sin(x * 0.0072 + b.phase * 2.3 + t * b.speed) * 12 * b.fold +
          (noise(x * 0.0016, b.u * 3.1, t * 0.18) - 0.5) * 26;
        curveVertex(x, yy);
      }
      endShape();
    }

    // Fold crests catch the cold light from above.
    if (b.tone > 0.5) {
      stroke(CLOTH_HI[0], CLOTH_HI[1], CLOTH_HI[2], 26);
      strokeWeight(0.7);
      beginShape();
      for (let x = -40; x <= width + 40; x += 32) {
        const yy =
          y -
          thick * 0.5 +
          sin(x * 0.0072 + b.phase * 2.3 + t * b.speed) * 12 * b.fold +
          (noise(x * 0.0016, b.u * 3.1, t * 0.18) - 0.5) * 26;
        curveVertex(x, yy);
      }
      endShape();
    }
  }

  // Where the seam edges are lifted, the cloth thins and lets the warmth through.
  noStroke();
  for (let s = 0; s < 2; s++) {
    const dir = s === 0 ? -1 : 1;
    for (let k = 0; k < 5; k++) {
      const a = 10 - k * 2;
      if (a <= 0) continue;
      fill(WARM[0], WARM[1], WARM[2], a);
      rect(0, seamY + dir * (openPx + k * 4), width, 3 + k);
    }
  }
}

// Cold dust, falling the way snow falls when there is no wind.
function drawSnow() {
  noStroke();
  for (let i = 0; i < 46; i++) {
    const drift = (noise(i * 9.7, t * 0.05) * (height + 120) + t * 7 * (0.4 + (i % 4) * 0.3)) % (height + 40);
    const x = (noise(i * 4.3, t * 0.06) * (width + 120) + sin(t * 0.3 + i) * 10) % (width + 40);
    const a = 8 + 12 * noise(i * 2.1, t * 0.3);
    fill(SNOW[0], SNOW[1], SNOW[2], a);
    ellipse(x - 20, drift - 20, 1.2, 1.2);
  }
}

function mouseMoved() {
  px = mouseX;
  py = mouseY;
  hasPointer = true;
}

function mouseDragged() {
  px = mouseX;
  py = mouseY;
  hasPointer = true;
}

function touchMoved() {
  // No return value: returning false would preventDefault and cancel page scroll.
  if (touches.length) {
    px = touches[0].x;
    py = touches[0].y;
    hasPointer = true;
  }
}

function mousePressed() {
  breath = 1;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layout();
}
