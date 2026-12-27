// 2026-12-26 — "Pebbles were gathered and laid as flowers, so the lesson
// could outlast the teacher."
//
// An ancient pebble mosaic seen close: pale flower petals set into dark stone
// inside a meander border. A slow wave of light travels outward from the
// center, ring by ring, like a lesson being remembered. Move the pointer to
// nudge the stones aside; tap to send a ripple of light across the floor.

const TAU = Math.PI * 2;

const PAL = {
  cream: [232, 222, 198],
  offwhite: [208, 196, 172],
  stone: [124, 116, 102],
  stoneDark: [78, 72, 62],
  slate: [60, 72, 86],
  slateLight: [92, 106, 122],
  brick: [152, 84, 64],
  rose: [202, 146, 122],
  ochre: [198, 152, 70],
  gold: [230, 188, 104],
  moss: [100, 108, 78],
  crumbs: [
    [102, 94, 82],
    [134, 124, 108],
    [150, 86, 66],
    [88, 96, 104],
  ],
};

// 4x4 Greek-key tile, rows from inner to outer edge
const KEY = [
  [1, 1, 1, 1],
  [0, 0, 0, 1],
  [1, 1, 1, 1],
  [1, 0, 0, 0],
];

let tiles = [];
let crumbs = [];
let motes = [];
let ripples = [];
let bg;
let shade;
let glowTex;
let R = 0;
let cx = 0;
let cy = 0;
let cell = 12;
let t0 = 0;
let lastAuto = 0;
let px = 0;
let py = 0;
let targetPx = 0;
let targetPy = 0;
let pointerOn = false;

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildScene() {
  const rng = mulberry32(20261226);
  cx = width / 2;
  cy = height / 2;
  R = Math.min(width, height) * 0.43;
  cell = Math.max(8, R / 24);

  bg = createGraphics(width, height);
  const ctx = bg.drawingContext;
  const grd = ctx.createRadialGradient(cx, cy, R * 0.3, cx, cy, Math.max(width, height) * 0.75);
  grd.addColorStop(0, "rgb(62,50,38)");
  grd.addColorStop(0.55, "rgb(38,30,24)");
  grd.addColorStop(1, "rgb(18,15,13)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, width, height);

  tiles = [];
  const petalN = 8;
  const meanR = 0.815 * R;
  const units = Math.max(8, Math.round((TAU * meanR) / (cell * 4)));

  for (let rr = cell * 0.55; rr <= R; rr += cell * 0.95) {
    const n = Math.max(5, Math.round((TAU * rr) / cell));
    const off = rng() * TAU;
    for (let i = 0; i < n; i++) {
      let a = off + (i / n) * TAU + (rng() - 0.5) * (TAU / n) * 0.45;
      a = ((a % TAU) + TAU) % TAU;
      const jr = rr + (rng() - 0.5) * cell * 0.35;
      const rn = jr / R;
      const x = cx + Math.cos(a) * jr;
      const y = cy + Math.sin(a) * jr;

      let col;
      if (rn < 0.115) {
        col = rng() < 0.4 ? PAL.ochre : PAL.gold;
      } else if (rn < 0.63) {
        const reach = 0.14 + 0.49 * Math.pow(0.5 + 0.5 * Math.cos(petalN * a), 0.8);
        if (rn < reach) {
          if (rn > reach - 0.03) col = rng() < 0.65 ? PAL.rose : PAL.brick;
          else col = rng() < 0.3 ? PAL.offwhite : PAL.cream;
        } else {
          const q = rng();
          if (q < 0.66) col = rng() < 0.5 ? PAL.slate : PAL.slateLight;
          else if (q < 0.8) col = PAL.moss;
          else if (q < 0.92) col = PAL.brick;
          else col = PAL.stone;
        }
      } else if (rn < 0.72) {
        col = rng() < 0.6 ? PAL.brick : PAL.stoneDark;
      } else if (rn < 0.91) {
        const ui = Math.floor((a / TAU) * units * 4) % 4;
        const vi = Math.min(3, Math.floor(((rn - 0.72) / 0.19) * 4));
        const on = KEY[vi][ui];
        col = on ? (rng() < 0.5 ? PAL.cream : PAL.offwhite) : rng() < 0.7 ? PAL.slate : PAL.stoneDark;
      } else if (rn < 0.95) {
        col = rng() < 0.6 ? PAL.offwhite : PAL.stone;
      } else {
        col = rng() < 0.5 ? PAL.stoneDark : PAL.stone;
      }

      tiles.push({
        x,
        y,
        rr: rn,
        d: cell * (0.84 + rng() * 0.22),
        col,
        ph: rng() * TAU,
        rate: 0.25 + rng() * 0.6,
        amp: cell * (0.02 + rng() * 0.05),
      });
    }
  }
  tiles.push({
    x: cx,
    y: cy,
    rr: 0,
    d: cell * 1.1,
    col: PAL.ochre,
    ph: rng() * TAU,
    rate: 0.3,
    amp: cell * 0.02,
  });

  crumbs = [];
  for (let i = 0; i < 340; i++) {
    const ang = rng() * TAU;
    const rad = R * (1.05 + Math.pow(rng(), 1.5) * 0.6);
    const x = cx + Math.cos(ang) * rad;
    const y = cy + Math.sin(ang) * rad;
    if (x < -30 || x > width + 30 || y < -30 || y > height + 30) continue;
    crumbs.push({
      x,
      y,
      d: cell * (0.35 + rng() * 0.55),
      col: PAL.crumbs[Math.floor(rng() * PAL.crumbs.length)],
      ph: rng() * TAU,
      a: 0.55 + rng() * 0.35,
    });
  }

  motes = [];
  for (let i = 0; i < 44; i++) {
    motes.push({
      x: cx + (rng() - 0.5) * R * 2.6,
      y: cy + (rng() - 0.5) * R * 2.2,
      r: 0.8 + rng() * 2.1,
      ph: rng() * TAU,
      sp: 0.15 + rng() * 0.35,
      a: 0.12 + rng() * 0.28,
    });
  }

  px = targetPx;
  py = targetPy;
  ripples = [];
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("sketch-container");
  c.style("touch-action", "pan-y");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  t0 = millis();

  shade = createGraphics(512, 512);
  const sctx = shade.drawingContext;
  const sg = sctx.createRadialGradient(256, 256, 0, 256, 256, 256);
  sg.addColorStop(0, "rgba(8,6,5,0.42)");
  sg.addColorStop(0.55, "rgba(8,6,5,0.20)");
  sg.addColorStop(1, "rgba(8,6,5,0)");
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 512, 512);

  glowTex = createGraphics(512, 512);
  const gctx = glowTex.drawingContext;
  const gg = gctx.createRadialGradient(256, 256, 0, 256, 256, 256);
  gg.addColorStop(0, "rgba(255,224,168,0.30)");
  gg.addColorStop(0.6, "rgba(255,224,168,0.10)");
  gg.addColorStop(1, "rgba(255,224,168,0)");
  gctx.fillStyle = gg;
  gctx.fillRect(0, 0, 512, 512);

  buildScene();
}

function draw() {
  const ts = (millis() - t0) / 1000;
  image(bg, 0, 0);

  const sw = R * 3.6;
  const sx = cx + Math.cos(ts * 0.045 + 0.6) * R * 0.9;
  const sy = cy + Math.sin(ts * 0.036) * R * 0.6;
  image(shade, sx - sw / 2, sy - sw / 2, sw, sw);

  const gw = R * 2.6;
  const gx = cx + Math.cos(ts * 0.028 + 3.1) * R * 0.8;
  const gy = cy + Math.sin(ts * 0.024 + 1.2) * R * 0.55;
  blendMode(SCREEN);
  image(glowTex, gx - gw / 2, gy - gw / 2, gw, gw);
  blendMode(BLEND);

  px = lerp(px, targetPx, 0.12);
  py = lerp(py, targetPy, 0.12);

  if (ts - lastAuto > 9.5) {
    lastAuto = ts;
    const aa = ts * 0.7;
    ripples.push({
      x: cx + Math.cos(aa) * R * 0.34,
      y: cy + Math.sin(aa) * R * 0.34,
      t0: ts,
    });
  }
  ripples = ripples.filter((rp) => ts - rp.t0 < 7);

  noStroke();

  fill(14, 12, 10, 140);
  circle(cx, cy, R * 2.06);

  for (const c of crumbs) {
    const wob = Math.sin(ts * 0.4 + c.ph) * 0.5;
    fill(c.col[0], c.col[1], c.col[2], 255 * c.a);
    circle(c.x + wob, c.y, c.d);
  }

  const pr = cell * 5.5;
  const tgt = [252, 240, 212];

  for (const q of tiles) {
    let x = q.x + Math.sin(ts * q.rate + q.ph) * q.amp;
    let y = q.y + Math.cos(ts * q.rate * 0.83 + q.ph * 1.7) * q.amp * 0.7;

    let lift = 0;
    if (pointerOn) {
      const dx = x - px;
      const dy = y - py;
      const d = Math.hypot(dx, dy);
      if (d < pr && d > 0.001) {
        const k = 1 - d / pr;
        const push = k * k * cell * 1.3;
        x += (dx / d) * push;
        y += (dy / d) * push;
        lift += k * k * 0.35;
      }
    }

    for (const rp of ripples) {
      const age = ts - rp.t0;
      const rad = age * R * 0.68;
      const dr = Math.abs(Math.hypot(q.x - rp.x, q.y - rp.y) - rad);
      const w = cell * 2.4;
      if (dr < w) {
        lift += (1 - dr / w) * Math.exp(-age * 0.45) * 0.85;
      }
    }

    const crest = 0.5 + 0.5 * Math.sin(ts * 0.55 - q.rr * 10.5);
    lift += Math.pow(crest, 7) * 0.22;

    lift = Math.min(1, lift);
    const cr = q.col[0] + (tgt[0] - q.col[0]) * lift * 0.62;
    const cg = q.col[1] + (tgt[1] - q.col[1]) * lift * 0.62;
    const cb = q.col[2] + (tgt[2] - q.col[2]) * lift * 0.62;

    const size = q.d * (1 + 0.03 * Math.sin(ts * q.rate * 0.7 + q.ph) + lift * 0.28);
    fill(cr, cg, cb);
    circle(x, y, size);
  }

  for (const m of motes) {
    const mx = m.x + Math.sin(ts * m.sp + m.ph) * R * 0.16;
    const my = m.y + Math.cos(ts * m.sp * 0.8 + m.ph) * R * 0.12;
    const tw = 0.6 + 0.4 * Math.sin(ts * 0.8 + m.ph * 2.0);
    fill(250, 236, 204, 255 * m.a * tw);
    circle(mx, my, m.r * 2);
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  buildScene();
}

function pointerMoved(x, y) {
  targetPx = x;
  targetPy = y;
  pointerOn = true;
}

function mouseMoved() {
  pointerMoved(mouseX, mouseY);
}

function touchMoved() {
  pointerMoved(mouseX, mouseY);
}

function mousePressed() {
  ripples.push({ x: mouseX, y: mouseY, t0: (millis() - t0) / 1000 });
  pointerOn = true;
  targetPx = mouseX;
  targetPy = mouseY;
}

function touchStarted() {
  mousePressed();
}
