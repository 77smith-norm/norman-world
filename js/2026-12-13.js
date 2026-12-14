// 2026-12-13 — "A daughter asks if she can walk to her grandparents' house,
// and a whole town has to be built to hold the way there."
//
// An empty lattice of town blocks in winter dusk. One path draws itself from
// edge to edge, and every block it passes through takes a little light — the
// town assembling itself behind a walk nobody has taken yet. At the far end one
// window is already amber, waiting. Move the pointer and nearby blocks warm
// early; click to push the walk forward by hand.

let blocks = [];
let path = [];
let flakes = [];
let progress = 0;
let phase = 0; // 0 walking, 1 holding, 2 fading
let holdStart = 0;
let fade = 1;
let pointer = { x: -9999, y: -9999 };
let usingPointer = false;
let speed = 1;

const GROUND = [12, 17, 26];
const LATTICE = [40, 52, 66];
const SNOW = [126, 144, 166];
const AMBER = [232, 178, 112];
const IVORY = [228, 230, 224];

const WALK_SECONDS = 19;
const HOLD_MS = 4200;
const FADE_MS = 2400;

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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
  build();
  pointer.x = constrain(pointer.x, 0, width);
  pointer.y = constrain(pointer.y, 0, height);
}

function build() {
  const rnd = mulberry32(20261213);
  const step = Math.max(30, Math.min(width, height) * 0.082);
  const marginX = width * 0.07;
  const marginY = height * 0.11;

  // the walk: one slow diagonal through the town, meandering but never lost
  path = [];
  const samples = 240;
  const y0 = height * 0.5 + (rnd() - 0.5) * height * 0.18;
  const y1 = height * 0.5 + (rnd() - 0.5) * height * 0.18;
  const amp = Math.min(height * 0.09, step * 2.1);
  const f1 = 1.7 + rnd() * 0.9;
  const f2 = 3.9 + rnd() * 1.6;
  const ph1 = rnd() * Math.PI * 2;
  const ph2 = rnd() * Math.PI * 2;
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const x = lerp(marginX, width - marginX, u);
    const base = lerp(y0, y1, u);
    const wobble =
      Math.sin(u * Math.PI * f1 + ph1) * amp * Math.sin(u * Math.PI) +
      Math.sin(u * Math.PI * f2 + ph2) * amp * 0.35 * Math.sin(u * Math.PI);
    path.push({ x: x, y: base + wobble, u: u });
  }

  // the town: blocks laid out around the walk, denser where the walk passes
  blocks = [];
  const cols = Math.max(3, Math.floor((width - marginX * 2) / step));
  const rows = Math.max(3, Math.floor((height - marginY * 2) / step));
  const ox = (width - (cols - 1) * step) * 0.5;
  const oy = (height - (rows - 1) * step) * 0.5;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = ox + c * step;
      const y = oy + r * step;
      let nearest = 0;
      let bestD = Infinity;
      for (let i = 0; i < path.length; i += 3) {
        const d = Math.hypot(path[i].x - x, path[i].y - y);
        if (d < bestD) {
          bestD = d;
          nearest = path[i].u;
        }
      }
      const w = step * (0.42 + rnd() * 0.16);
      blocks.push({
        x: x,
        y: y,
        w: w,
        d: bestD,
        u: nearest,
        seed: rnd(),
        corridor: bestD < step * 1.15,
        glow: 0,
        phase: rnd() * Math.PI * 2,
      });
    }
  }

  // the one window already lit, at the far end of the walk
  const end = path[path.length - 1];
  blocks.push({
    x: end.x - step * 0.15,
    y: end.y,
    w: step * 0.3,
    d: 0,
    u: 1,
    seed: 0.5,
    corridor: true,
    glow: 0,
    phase: 0,
    window: true,
  });

  flakes = [];
  const count = Math.round((width * height) / 26000);
  for (let i = 0; i < count; i++) {
    flakes.push({
      x: rnd() * width,
      y: rnd() * height,
      r: 0.5 + rnd() * 1.3,
      v: 6 + rnd() * 16,
      drift: (rnd() - 0.5) * 8,
      a: 0.06 + rnd() * 0.16,
      p: rnd() * Math.PI * 2,
    });
  }

  progress = 0;
  phase = 0;
  fade = 1;
}

function draw() {
  background(GROUND[0], GROUND[1], GROUND[2]);
  const t = millis() * 0.001;
  const dt = Math.min(64, deltaTime) / 1000;

  speed = usingPointer ? 1.5 : 1;
  advance(dt);

  drawLattice(t);
  drawFootprints(t);
  drawSnow(t, dt);
  drawVignette();
}

function advance(dt) {
  if (phase === 0) {
    progress += (dt / WALK_SECONDS) * speed;
    if (progress >= 1) {
      progress = 1;
      phase = 1;
      holdStart = millis();
    }
  } else if (phase === 1) {
    fade = 1;
    if (millis() - holdStart > HOLD_MS) {
      phase = 2;
      holdStart = millis();
    }
  } else {
    fade = 1 - (millis() - holdStart) / FADE_MS;
    if (fade <= 0) {
      progress = 0;
      phase = 0;
      fade = 1;
    }
  }
}

function drawLattice(t) {
  noStroke();
  for (const b of blocks) {
    const travelled = progress - b.u;

    let target = 0;
    if (b.corridor && travelled > 0) {
      target = constrain(travelled / 0.06, 0, 1); // light arrives, then stays
      target *= 0.92;
    }
    let damp = 1 - (1 - fade) * 0.85;
    target *= damp;

    // the pointer warms what it passes over, ahead of the walk
    if (usingPointer) {
      const d = Math.hypot(b.x - pointer.x, b.y - pointer.y);
      const near = 1 - constrain(d / (Math.min(width, height) * 0.24), 0, 1);
      target = Math.max(target, near * near * 0.55 * damp);
    }

    b.glow += (target - b.glow) * 0.08;

    const breathe = 0.5 + 0.5 * Math.sin(t * 0.3 + b.phase);
    const base = 0.1 + breathe * 0.05;
    const g = Math.max(base, b.glow);

    const warm = b.corridor ? 0.55 : 0.16;
    const col = [
      lerp(LATTICE[0], lerp(SNOW[0], AMBER[0], warm), g),
      lerp(LATTICE[1], lerp(SNOW[1], AMBER[1], warm), g),
      lerp(LATTICE[2], lerp(SNOW[2], AMBER[2], warm), g),
    ];

    fill(col[0], col[1], col[2], 255 * (0.55 + g * 0.45));
    rect(b.x - b.w * 0.5, b.y - b.w * 0.5, b.w, b.w, b.w * 0.14);

    // roofs: a faint line sitting on each block, the town's only detail
    stroke(col[0], col[1], col[2], 90 + g * 120);
    strokeWeight(0.6);
    line(b.x - b.w * 0.5, b.y - b.w * 0.5 - 1, b.x + b.w * 0.5, b.y - b.w * 0.5 - 1);
    noStroke();
  }

  // the lit window, amber from the start, rising as the walk arrives
  for (const b of blocks) {
    if (!b.window) continue;
    const arrive = constrain((progress - 0.82) / 0.14, 0, 1);
    const p = (0.5 + arrive * 0.5) * (b.glow * 0.8 + 0.35) * (0.4 + 0.6 * fade);
    fill(AMBER[0], AMBER[1], AMBER[2], 20 * p);
    ellipse(b.x, b.y, b.w * 9, b.w * 9);
    fill(AMBER[0], AMBER[1], AMBER[2], 46 * p);
    ellipse(b.x, b.y, b.w * 3.6, b.w * 3.6);
    fill(255, 236, 200, 120 + 135 * p);
    rect(b.x - b.w * 0.5, b.y - b.w * 0.5, b.w, b.w, 1);
    // the spill of it on the snow
    noStroke();
    fill(AMBER[0], AMBER[1], AMBER[2], 16 * p);
    ellipse(b.x, b.y + b.w * 1.3, b.w * 5, b.w * 1.4);
  }
}

function drawFootprints(t) {
  if (progress <= 0) return;
  const stepIdx = 4;
  for (let i = 0; i < path.length; i += stepIdx) {
    const p = path[i];
    if (p.u > progress) break;

    const age = progress - p.u;
    const fresh = 1 - constrain(age / 0.22, 0, 1);
    const a = (0.1 + fresh * 0.5) * fade;
    const side = i % (stepIdx * 2) === 0 ? 1 : -1;
    const dx = Math.sin(p.u * Math.PI * 6) * 3.2 * side;
    const dy = 4.4 * side;

    noStroke();
    fill(SNOW[0], SNOW[1], SNOW[2], 190 * a);
    ellipse(p.x + dx, p.y + dy, 2.6, 3.6);
  }

  // the line the walk is drawing, pale and thin, only as far as it has gone
  noFill();
  stroke(IVORY[0], IVORY[1], IVORY[2], 26 * fade);
  strokeWeight(0.7);
  beginShape();
  for (let i = 0; i < path.length; i += 2) {
    if (path[i].u > progress) break;
    vertex(path[i].x, path[i].y);
  }
  endShape();

  // a small mark at the head of the walk
  const head = path[Math.min(path.length - 1, Math.floor(progress * (path.length - 1)))];
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
  noStroke();
  fill(255, 236, 200, (60 + pulse * 90) * fade);
  ellipse(head.x, head.y, 5 + pulse * 3, 5 + pulse * 3);
}

function drawSnow(t, dt) {
  noStroke();
  for (const f of flakes) {
    f.y += f.v * dt * 6;
    f.x += Math.sin(t * 0.6 + f.p) * f.drift * dt;
    if (f.y > height + 4) {
      f.y = -4;
      f.x = Math.random() * width;
    }
    if (f.x < -4) f.x = width + 4;
    if (f.x > width + 4) f.x = -4;
    fill(SNOW[0], SNOW[1], SNOW[2], f.a * 255);
    ellipse(f.x, f.y, f.r * 2, f.r * 2);
  }
}

function drawVignette() {
  noStroke();
  const g = drawingContext.createRadialGradient(
    width * 0.5, height * 0.5, Math.min(width, height) * 0.18,
    width * 0.5, height * 0.5, Math.max(width, height) * 0.82
  );
  g.addColorStop(0, "rgba(12,17,26,0)");
  g.addColorStop(1, "rgba(6,9,15,0.9)");
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, 0, width, height);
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
  if (phase === 2) {
    progress = 0;
    phase = 0;
    fade = 1;
  }
  progress = min(1, progress + 0.12);
}

function mouseReleased() {}

function touchStarted() {
  mousePressed();
}

function touchMoved() {
  pointer.x = mouseX;
  pointer.y = mouseY;
}

function touchEnded() {}
