// 2026-12-27 — "Writing is not the record of thinking; it is thinking,
// made slowly visible by a tired hand."
//
// A single page of handwriting writes itself, line by line, at the uneven
// pace of a tired hand: it hurries, it pauses, it drags. The newest ink is
// still wet and dark; the lines behind it dry to a paler blue. Nothing on
// the page resolves into a readable word — only into the fact that thinking
// is happening, one letter at a time, in public.
//
// Move the pointer to bring a warm lamp over the page. Tap to wake the hand.

const TAU = Math.PI * 2;

const PAPER = [241, 233, 216];
const PAPER_DARK = [214, 201, 176];
const INK = [46, 57, 73];
const INK_DRY = [104, 114, 128];
const INK_WET = [15, 22, 33];
const WARM = [255, 213, 148];

let paperG;
let glowG;
let vignetteG;

let pts = [];
let cum = [];
let totalLen = 0;
let flecks = [];
let bleeds = [];
let rowBases = [];

let progress = 0;
let speedBoost = 0;
let lineSeed = 20261227;
let doneAt = 0;
let t0 = 0;

let px = 0;
let py = 0;
let pointerOn = false;

let scaleF = 1;
let marginL = 0;
let marginR = 0;

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildPaper() {
  paperG = createGraphics(width, height);
  const g = paperG.drawingContext;

  const bg = g.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "rgb(246,238,222)");
  bg.addColorStop(0.5, "rgb(238,229,211)");
  bg.addColorStop(1, "rgb(226,215,194)");
  g.fillStyle = bg;
  g.fillRect(0, 0, width, height);

  // fibre grain
  const rng = mulberry32(770707);
  for (let i = 0; i < 2600; i++) {
    const x = rng() * width;
    const y = rng() * height;
    const l = 3 + rng() * 22;
    const a = (rng() - 0.5) * 0.9;
    g.strokeStyle = `rgba(${rng() < 0.5 ? "255,255,255" : "120,100,70"},${(0.03 + rng() * 0.05).toFixed(3)})`;
    g.lineWidth = 0.6 + rng() * 0.8;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }

  // faint ruled lines at each baseline
  for (const b of rowBases) {
    g.strokeStyle = "rgba(126,140,156,0.16)";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(marginL * 0.72, b + scaleF * 5);
    g.lineTo(width - marginR * 0.72, b + scaleF * 5);
    g.stroke();
  }

  vignetteG = createGraphics(512, 512);
  const vctx = vignetteG.drawingContext;
  const vg = vctx.createRadialGradient(256, 256, 60, 256, 256, 256);
  vg.addColorStop(0, "rgba(70,52,28,0)");
  vg.addColorStop(0.62, "rgba(70,52,28,0.07)");
  vg.addColorStop(1, "rgba(48,36,20,0.30)");
  vctx.fillStyle = vg;
  vctx.fillRect(0, 0, 512, 512);

  glowG = createGraphics(512, 512);
  const gctx = glowG.drawingContext;
  const gg = gctx.createRadialGradient(256, 256, 0, 256, 256, 256);
  gg.addColorStop(0, "rgba(255,226,172,0.55)");
  gg.addColorStop(0.4, "rgba(255,214,150,0.22)");
  gg.addColorStop(1, "rgba(255,204,130,0)");
  gctx.fillStyle = gg;
  gctx.fillRect(0, 0, 512, 512);
}

function buildPath() {
  const rng = mulberry32(lineSeed);

  scaleF = Math.min(width, height) / 900;
  scaleF = Math.max(0.55, Math.min(1.35, scaleF));
  marginL = width * 0.12;
  marginR = width * 0.12;

  const topY = height * 0.2;
  const botY = height * 0.84;
  const rowCount = Math.max(3, Math.min(6, Math.round((botY - topY) / (height * 0.135))));
  const gap = (botY - topY) / rowCount;

  rowBases = [];
  pts = [];
  flecks = [];
  bleeds = [];
  totalLen = 0;
  cum = [];

  const letterH = scaleF * (7 + rng() * 4);

  let acc = 0;

  for (let r = 0; r < rowCount; r++) {
    const base = topY + gap * r;
    rowBases.push(base);

    // slowly drifting baseline, the way a hand drifts across the page
    const drift = rng() * TAU;
    const driftAmp = scaleF * (2.5 + rng() * 4);

    let x = marginL + (rng() - 0.5) * scaleF * 6;
    const right = width - marginR - rng() * scaleF * 20;

    while (x < right) {
      // a word: 2-6 letters
      const letters = 2 + Math.floor(rng() * 5);
      for (let li = 0; li < letters; li++) {
        const adv = scaleF * (7 + rng() * 11);
        const h = letterH * (0.7 + rng() * 0.7);
        const tall = rng() < 0.16;
        const desc = !tall && rng() < 0.12;
        const amp = tall ? h * 2.5 : desc ? h * 1.7 : h;
        const sign = desc ? 1 : -1;
        const curl = (rng() - 0.5) * adv * 0.5;

        const steps = 6;
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const wob = Math.sin(t * Math.PI);
          const px0 = x + adv * t + curl * Math.sin(t * TAU) * 0.35;
          const by = base + Math.sin(drift + x * 0.0022) * driftAmp;
          const py0 = by + sign * amp * wob - h * 0.12;

          const j = scaleF * 0.9;
          const qx = px0 + (rng() - 0.5) * j;
          const qy = py0 + (rng() - 0.5) * j;

          if (pts.length) {
            const lp = pts[pts.length - 1];
            acc += Math.hypot(qx - lp.x, qy - lp.y);
          }
          pts.push({
            x: qx,
            y: qy,
            p: 0.55 + rng() * 0.45,
          });
          cum.push(acc);
        }
        x += adv + scaleF * (0.6 + rng() * 1.1);
      }
      x += scaleF * (8 + rng() * 12); // word gap
      if (rng() < 0.1) x += scaleF * 14; // a longer pause
    }

    // a long tired trailing stroke at the end of the line
    const endY = base + Math.sin(drift + x * 0.0022) * driftAmp - letterH * 0.1;
    const trail = scaleF * (24 + rng() * 26);
    for (let k = 1; k <= 4; k++) {
      const t = k / 4;
      const qx = Math.min(width - marginR * 0.4, x + trail * t);
      const qy = endY - Math.sin(t * Math.PI * 0.5) * scaleF * 3 + (rng() - 0.5) * scaleF;
      const lp = pts[pts.length - 1];
      acc += Math.hypot(qx - lp.x, qy - lp.y);
      pts.push({ x: qx, y: qy, p: 0.4 + rng() * 0.3 });
      cum.push(acc);
    }
    // jump to the next line: no ink across the gap
    pts[pts.length - 1].breakAfter = true;
  }

  totalLen = acc;

  // ink flecks: tiny specks that appear just after the nib passes
  const fleckCount = Math.floor(totalLen / (scaleF * 26));
  for (let i = 0; i < fleckCount; i++) {
    const idx = Math.floor(rng() * pts.length);
    const q = pts[idx];
    const ang = rng() * TAU;
    const rad = scaleF * (2 + rng() * 12);
    flecks.push({
      i: idx,
      x: q.x + Math.cos(ang) * rad,
      y: q.y + Math.sin(ang) * rad + scaleF * 2,
      r: scaleF * (0.5 + rng() * 1.3),
      a: 0.1 + rng() * 0.35,
    });
  }

  // occasional ink bleeds, where the nib rested
  const bleedCount = Math.max(4, Math.floor(totalLen / (scaleF * 320)));
  for (let i = 0; i < bleedCount; i++) {
    const idx = Math.floor(rng() * pts.length);
    bleeds.push({ i: idx, x: pts[idx].x, y: pts[idx].y, r: scaleF * (3 + rng() * 6), a: 0.05 + rng() * 0.07 });
  }
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));

  buildPath();
  buildPaper();
  progress = 0;
  t0 = millis();
  px = width * 0.5;
  py = height * 0.5;
}

function speedAt(ts) {
  // the hand is tired: it hurries, it slows almost to nothing, it hurries again
  const slow = 0.5 + 0.5 * Math.sin(ts * 0.19 - 0.8);
  const deeper = 0.5 + 0.5 * Math.sin(ts * 0.071 + 2.1);
  const f = 0.16 + 0.7 * Math.pow(slow, 1.35) * (0.55 + 0.45 * deeper);
  return f * (1 + speedBoost * 1.6);
}

function draw() {
  const ts = (millis() - t0) / 1000;

  image(paperG, 0, 0);
  image(vignetteG, 0, 0, width, height);

  // the lamp: follows the pointer, drifts on its own if the pointer is idle
  let lampX = pointerOn ? mouseX : width * (0.42 + 0.16 * Math.sin(ts * 0.05));
  let lampY = pointerOn ? mouseY : height * (0.46 + 0.12 * Math.cos(ts * 0.041));
  px = lerp(px, lampX, 0.06);
  py = lerp(py, lampY, 0.06);

  const gw = Math.min(width, height) * 1.15;
  blendMode(SCREEN);
  image(glowG, px - gw / 2, py - gw / 2, gw, gw);
  blendMode(BLEND);

  if (progress >= totalLen) {
    if (!doneAt) doneAt = ts;
    if (ts - doneAt > 2.4) {
      lineSeed += 1;
      buildPath();
      buildPaper();
      progress = 0;
      doneAt = 0;
    }
  } else {
    progress = Math.min(totalLen, progress + totalLen / 78 * speedAt(ts) * (deltaTime / 1000));
  }
  speedBoost = Math.max(0, speedBoost - deltaTime / 1000 / 3.5);

  // find the revealed point count
  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cum[mid] <= progress) lo = mid;
    else hi = mid - 1;
  }
  const n = progress >= totalLen ? cum.length - 1 : lo;

  noFill();
  strokeCap(ROUND);
  strokeJoin(ROUND);

  // dry ink behind
  for (let i = 1; i <= n; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (a.breakAfter) continue;

    const age = n - i; // how many points ago the nib passed here
    const wet = Math.max(0, 1 - age / 26);
    const dry = Math.max(0, Math.min(1, (age - 30) / 120));

    const r = INK[0] + (INK_DRY[0] - INK[0]) * dry * 0.75;
    const g = INK[1] + (INK_DRY[1] - INK[1]) * dry * 0.75;
    const bl = INK[2] + (INK_DRY[2] - INK[2]) * dry * 0.75;

    const cr = r + (INK_WET[0] - r) * wet;
    const cg = g + (INK_WET[1] - g) * wet;
    const cb = bl + (INK_WET[2] - bl) * wet;

    const alpha = 168 + 72 * dry - 20 * wet;
    stroke(cr, cg, cb, alpha);

    const w = scaleF * (1.05 + 0.85 * (a.p + b.p) * 0.5);
    strokeWeight(w * (1 + 0.55 * wet));
    line(a.x, a.y, b.x, b.y);
  }

  // ink bleeds where the nib rested
  noStroke();
  for (const f of bleeds) {
    if (f.i <= n) {
      fill(42, 52, 68, 255 * f.a * 4);
      circle(f.x, f.y, f.r * 2);
    }
  }

  // flecks
  for (const f of flecks) {
    if (f.i <= n) {
      const life = Math.min(1, (n - f.i) / 30);
      fill(38, 48, 62, 255 * f.a * life);
      circle(f.x, f.y, f.r * 2);
    }
  }

  // the wet nib
  if (progress < totalLen && n > 0) {
    const t = pts[n];
    const flick = 0.75 + 0.25 * Math.sin(ts * 9.1);
    noStroke();
    fill(255, 250, 236, 90 * flick);
    circle(t.x, t.y, scaleF * 15);
    fill(15, 22, 33, 235);
    circle(t.x, t.y, scaleF * 3.6);
  }
}

function windowResized() {
  const frac = totalLen > 0 ? progress / totalLen : 0;
  resizeCanvas(windowWidth, windowHeight);
  buildPath();
  buildPaper();
  progress = frac * totalLen;
}

function mouseMoved() {
  pointerOn = true;
}

function touchMoved() {
  pointerOn = true;
}

function mousePressed() {
  speedBoost = Math.min(1.4, speedBoost + 0.75);
  pointerOn = true;
}

function touchStarted() {
  speedBoost = Math.min(1.4, speedBoost + 0.75);
  pointerOn = true;
}
