// Elizabeth — flowers that grow, bloom and sway in the breeze.

const canvas = document.getElementById("garden");
const ctx = canvas.getContext("2d");

let W, H, groundY;
let flowers = [];
let fireflies = [];
let petals = [];
let butterflies = [];
let stars = [];
let wind = 0;          // current breeze strength
let targetWind = 0;    // breeze we're easing toward
let lastMouseX = null;
let time = 0;

// Colour palettes: [outer petal, inner petal, centre]
const PALETTES = [
  ["#ff6fa5", "#ffc2dc", "#ffd75e"], // pink
  ["#ff8a5b", "#ffd0a8", "#7a3b12"], // coral
  ["#b48cff", "#e6d6ff", "#ffe27a"], // lavender
  ["#ff4f6d", "#ffb3c1", "#3d1a1a"], // red
  ["#ffd84f", "#fff3b8", "#8a4b0f"], // sunflower
  ["#6fd3ff", "#d4f3ff", "#ffffff"], // ice blue
  ["#ffffff", "#ffe9f4", "#ffcf4a"], // daisy
];

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

function resize() {
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
  groundY = H * 0.86;
  stars = Array.from({ length: 160 }, () => ({
    x: Math.random() * W,
    y: Math.random() * groundY * 0.8,
    r: Math.random() * 1.3 + 0.2,
    phase: Math.random() * Math.PI * 2,
  }));
}

// ---------------------------------------------------------------- Flower
class Flower {
  constructor(x, delay = 0) {
    this.x = x;
    this.baseY = groundY + rand(0, H * 0.1);
    this.height = rand(H * 0.22, H * 0.5);
    this.palette = pick(PALETTES);
    this.petalCount = Math.floor(rand(5, 13));
    this.petalLen = rand(22, 42);
    this.petalWidth = rand(0.35, 0.6);
    this.layers = Math.random() < 0.55 ? 2 : 1;
    this.curve = rand(-60, 60);
    this.swayPhase = Math.random() * Math.PI * 2;
    this.swayAmount = rand(0.6, 1.4);
    this.spin = rand(-0.3, 0.3);
    this.growth = 0;            // 0 → 1 stem growth
    this.bloom = 0;             // 0 → 1 petal opening
    this.delay = delay;
    this.leaves = Array.from({ length: Math.floor(rand(1, 4)) }, () => ({
      t: rand(0.2, 0.7),
      side: Math.random() < 0.5 ? -1 : 1,
      size: rand(14, 28),
    }));
  }

  update(dt) {
    if (this.delay > 0) { this.delay -= dt; return; }
    if (this.growth < 1) this.growth = Math.min(1, this.growth + dt * 0.55);
    else if (this.bloom < 1) this.bloom = Math.min(1, this.bloom + dt * 0.45);

    // Fully bloomed flowers occasionally drop a petal
    if (this.bloom >= 1 && Math.random() < 0.0015) {
      const head = this.headPos();
      petals.push(new FallingPetal(head.x, head.y, this.palette[0]));
    }
  }

  // Point along the stem at t (0 = ground, 1 = head), including sway
  pointAt(t) {
    const g = easeOut(this.growth);
    const sway = (Math.sin(time * 1.3 + this.swayPhase) * 8 + wind * 40) * this.swayAmount;
    const h = this.height * g;
    const x0 = this.x, y0 = this.baseY;
    const cx = this.x + this.curve * g, cy = this.baseY - h * 0.55;
    const x1 = this.x + sway * g, y1 = this.baseY - h;
    const u = 1 - t;
    return {
      x: u * u * x0 + 2 * u * t * cx + t * t * x1,
      y: u * u * y0 + 2 * u * t * cy + t * t * y1,
    };
  }

  headPos() { return this.pointAt(1); }

  draw() {
    if (this.delay > 0) return;

    // Stem
    ctx.lineCap = "round";
    ctx.strokeStyle = "#2f7a4a";
    ctx.lineWidth = 4;
    ctx.beginPath();
    const p0 = this.pointAt(0);
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i <= 24; i++) {
      const p = this.pointAt(i / 24);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    // Leaves
    for (const leaf of this.leaves) {
      if (this.growth < leaf.t + 0.1) continue;
      const grow = Math.min(1, (this.growth - leaf.t) * 3);
      const p = this.pointAt(leaf.t);
      const q = this.pointAt(leaf.t + 0.02);
      const angle = Math.atan2(q.y - p.y, q.x - p.x);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(angle + leaf.side * 1.1 + Math.sin(time * 2 + leaf.t * 10) * 0.08);
      const s = leaf.size * grow;
      const grad = ctx.createLinearGradient(0, 0, s * 2, 0);
      grad.addColorStop(0, "#2f7a4a");
      grad.addColorStop(1, "#6fcf7f");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(s, -s * 0.6, s * 2, 0);
      ctx.quadraticCurveTo(s, s * 0.6, 0, 0);
      ctx.fill();
      ctx.restore();
    }

    if (this.growth < 1) {
      // Little bud at the tip while growing
      const head = this.headPos();
      ctx.fillStyle = "#3f9a5c";
      ctx.beginPath();
      ctx.ellipse(head.x, head.y, 5, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    this.drawHead();
  }

  drawHead() {
    const head = this.headPos();
    const b = easeOut(this.bloom);
    const [outer, inner, centre] = this.palette;

    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(time * this.spin * 0.2 + wind * 0.3);

    // Soft glow behind the bloom
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, this.petalLen * 2.2);
    glow.addColorStop(0, outer + "55");
    glow.addColorStop(1, outer + "00");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, this.petalLen * 2.2 * b, 0, Math.PI * 2);
    ctx.fill();

    for (let layer = 0; layer < this.layers; layer++) {
      const len = this.petalLen * b * (layer === 0 ? 1 : 0.62);
      const offset = layer * (Math.PI / this.petalCount);
      for (let i = 0; i < this.petalCount; i++) {
        const a = (i / this.petalCount) * Math.PI * 2 + offset;
        ctx.save();
        ctx.rotate(a);
        const grad = ctx.createLinearGradient(0, 0, len, 0);
        grad.addColorStop(0, inner);
        grad.addColorStop(1, layer === 0 ? outer : inner);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        const w = len * this.petalWidth;
        ctx.bezierCurveTo(len * 0.3, -w, len * 0.95, -w * 0.7, len, 0);
        ctx.bezierCurveTo(len * 0.95, w * 0.7, len * 0.3, w, 0, 0);
        ctx.fill();
        // Delicate vein
        ctx.strokeStyle = "rgba(255,255,255,0.25)";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(len * 0.15, 0);
        ctx.lineTo(len * 0.8, 0);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Centre with little seed dots
    const cr = this.petalLen * 0.28 * b;
    const cg = ctx.createRadialGradient(-cr * 0.3, -cr * 0.3, 0, 0, 0, cr);
    cg.addColorStop(0, "#fff6c9");
    cg.addColorStop(1, centre);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, cr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4;
      const r = Math.sqrt(i / 10) * cr * 0.8;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, cr * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- Falling petal
class FallingPetal {
  constructor(x, y, color) {
    this.x = x; this.y = y; this.color = color;
    this.vx = rand(-0.5, 0.5); this.vy = rand(0.3, 0.8);
    this.rot = Math.random() * Math.PI * 2; this.vr = rand(-0.05, 0.05);
    this.size = rand(6, 11); this.life = 1;
  }
  update() {
    this.vx += wind * 0.04 + Math.sin(time * 2 + this.y * 0.02) * 0.02;
    this.vx *= 0.98;
    this.x += this.vx; this.y += this.vy;
    this.rot += this.vr;
    if (this.y > groundY + 20) this.life -= 0.01;
  }
  draw() {
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.life);
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    ctx.scale(1, Math.abs(Math.sin(time * 3 + this.size)) * 0.6 + 0.4);
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, this.size, this.size * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ---------------------------------------------------------------- Firefly
class Firefly {
  constructor() {
    this.x = Math.random() * W;
    this.y = rand(groundY * 0.35, groundY);
    this.phase = Math.random() * Math.PI * 2;
    this.speed = rand(0.2, 0.6);
    this.angle = Math.random() * Math.PI * 2;
  }
  update() {
    this.angle += rand(-0.15, 0.15);
    this.x += Math.cos(this.angle) * this.speed + wind * 0.5;
    this.y += Math.sin(this.angle) * this.speed * 0.6;
    if (this.x < -20) this.x = W + 20;
    if (this.x > W + 20) this.x = -20;
    this.y = Math.min(groundY, Math.max(groundY * 0.3, this.y));
  }
  draw() {
    const glow = (Math.sin(time * 2.5 + this.phase) + 1) / 2;
    const r = 14 * glow + 2;
    const g = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, r);
    g.addColorStop(0, `rgba(255, 245, 160, ${0.9 * glow + 0.1})`);
    g.addColorStop(1, "rgba(255, 245, 160, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------------------------------------------------------------- Butterfly
// Wing colours: [main, edge, spot]
const WING_COLOURS = [
  ["#ff9a3c", "#2b1408", "#fff2d6"], // monarch
  ["#4fc3ff", "#0b2a4a", "#e6fbff"], // morpho blue
  ["#ff7ad1", "#4a0f3a", "#ffe6f7"], // pink
  ["#c7a6ff", "#2a1650", "#fff7c2"], // violet
  ["#ffe066", "#3a2a05", "#ffffff"], // lemon
  ["#7dffb0", "#0d3a24", "#f0fff5"], // mint
];

class Butterfly {
  constructor(x, y) {
    this.x = x ?? rand(0, W);
    this.y = y ?? rand(H * 0.2, groundY * 0.7);
    this.colours = pick(WING_COLOURS);
    this.size = rand(12, 20);
    this.flap = Math.random() * Math.PI * 2;
    this.heading = 0;
    this.vx = 0; this.vy = 0;
    this.target = null;   // a Flower we're heading to
    this.restTime = 0;    // seconds left resting on a flower
    this.wanderTime = rand(1, 4);
  }

  pickTarget() {
    const open = flowers.filter((f) => f.bloom > 0.8);
    this.target = open.length && Math.random() < 0.75 ? pick(open) : null;
    this.wanderTime = rand(2, 5);
  }

  update(dt) {
    // Resting on a flower: stay on its (swaying) head, flap slowly
    if (this.restTime > 0) {
      this.restTime -= dt;
      const head = this.target.headPos();
      this.x = head.x; this.y = head.y - 4;
      this.flap += dt * 2.5;
      if (this.restTime <= 0) { this.target = null; this.vy = -2; this.wanderTime = rand(1, 3); }
      return;
    }

    let goalX, goalY;
    if (this.target && flowers.includes(this.target)) {
      const head = this.target.headPos();
      goalX = head.x; goalY = head.y - 4;
      if (Math.hypot(goalX - this.x, goalY - this.y) < 8) {
        this.restTime = rand(2, 6);
        return;
      }
    } else {
      this.target = null;
      this.wanderTime -= dt;
      if (this.wanderTime <= 0) this.pickTarget();
      goalX = this.x + Math.cos(time + this.flap) * 80;
      goalY = this.y + Math.sin(time * 0.7 + this.flap) * 50;
    }

    // Steer toward the goal with a fluttery, bobbing path
    const dx = goalX - this.x, dy = goalY - this.y;
    const d = Math.hypot(dx, dy) || 1;
    this.vx += (dx / d) * 0.12 + wind * 0.03;
    this.vy += (dy / d) * 0.12 + Math.sin(this.flap * 0.5) * 0.15;
    this.vx *= 0.94; this.vy *= 0.94;
    this.x += this.vx; this.y += this.vy;
    this.flap += dt * 14;

    // Keep inside the sky
    if (this.x < -30) this.x = W + 30;
    if (this.x > W + 30) this.x = -30;
    this.y = Math.max(40, Math.min(groundY, this.y));

    // Lean gently into the direction of travel
    this.heading += (Math.max(-0.5, Math.min(0.5, this.vx * 0.15)) - this.heading) * 0.1;
  }

  drawWing(side, open) {
    const [main, edge, spot] = this.colours;
    const s = this.size;
    ctx.save();
    ctx.scale(side * open, 1);

    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 1.6);
    grad.addColorStop(0, spot);
    grad.addColorStop(0.35, main);
    grad.addColorStop(0.9, main);
    grad.addColorStop(1, edge);
    ctx.fillStyle = grad;
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.2;

    // Upper wing
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.bezierCurveTo(s * 0.6, -s * 1.6, s * 1.8, -s * 1.3, s * 1.4, -s * 0.2);
    ctx.bezierCurveTo(s * 1.2, s * 0.2, s * 0.4, s * 0.1, 0, 0);
    ctx.fill(); ctx.stroke();

    // Lower wing
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.bezierCurveTo(s * 0.9, s * 0.1, s * 1.3, s * 0.9, s * 0.7, s * 1.2);
    ctx.bezierCurveTo(s * 0.3, s * 1.3, s * 0.1, s * 0.6, 0, 1);
    ctx.fill(); ctx.stroke();

    // Little white spots near the wing tip
    ctx.fillStyle = spot;
    ctx.beginPath(); ctx.arc(s * 1.15, -s * 0.75, s * 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(s * 1.3, -s * 0.4, s * 0.07, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  draw() {
    // Wings "open" from 0.15 to 1 as they flap (seen from above)
    const open = 0.15 + 0.85 * Math.abs(Math.cos(this.flap));
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.heading);

    // Soft glow so they show up against the night sky
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, this.size * 2.2);
    glow.addColorStop(0, this.colours[0] + "40");
    glow.addColorStop(1, this.colours[0] + "00");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, this.size * 2.2, 0, Math.PI * 2); ctx.fill();

    this.drawWing(-1, open);
    this.drawWing(1, open);

    // Body
    ctx.fillStyle = "#1a1020";
    ctx.beginPath();
    ctx.ellipse(0, 0, this.size * 0.12, this.size * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Antennae
    ctx.strokeStyle = "#1a1020";
    ctx.lineWidth = 1;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -this.size * 0.7);
      ctx.quadraticCurveTo(side * this.size * 0.2, -this.size * 1.2, side * this.size * 0.45, -this.size * 1.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(side * this.size * 0.45, -this.size * 1.4, 1.6, 0, Math.PI * 2);
      ctx.fillStyle = "#1a1020";
      ctx.fill();
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- Scene
function drawSky() {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#0b0820");
  sky.addColorStop(0.45, "#2a1748");
  sky.addColorStop(0.75, "#6b2f63");
  sky.addColorStop(1, "#d9767a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  for (const s of stars) {
    const a = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.8 + s.phase));
    ctx.fillStyle = `rgba(255,255,255,${a * 0.8})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Moon
  const mx = W * 0.82, my = H * 0.2, mr = Math.min(W, H) * 0.06;
  const halo = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 4);
  halo.addColorStop(0, "rgba(255, 230, 240, 0.35)");
  halo.addColorStop(1, "rgba(255, 230, 240, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(mx, my, mr * 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff1f5";
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.fill();
}

function drawHills() {
  const layers = [
    { y: groundY - H * 0.08, color: "#2b1b40", amp: 40, freq: 0.004 },
    { y: groundY - H * 0.02, color: "#1f2a3d", amp: 25, freq: 0.007 },
  ];
  for (const l of layers) {
    ctx.fillStyle = l.color;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 10) {
      ctx.lineTo(x, l.y + Math.sin(x * l.freq) * l.amp + Math.sin(x * l.freq * 2.3) * l.amp * 0.4);
    }
    ctx.lineTo(W, H);
    ctx.fill();
  }
}

function drawGround() {
  const g = ctx.createLinearGradient(0, groundY, 0, H);
  g.addColorStop(0, "#1d4630");
  g.addColorStop(1, "#0c2118");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 10) ctx.lineTo(x, groundY + Math.sin(x * 0.01) * 6);
  ctx.lineTo(W, H);
  ctx.fill();
}

function plantMeadow(count) {
  for (let i = 0; i < count; i++) {
    flowers.push(new Flower(rand(W * 0.03, W * 0.97), rand(0, 2.5)));
  }
  flowers.sort((a, b) => a.baseY - b.baseY); // back to front
}

// ---------------------------------------------------------------- Loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;

  targetWind *= 0.97;
  wind += (targetWind - wind) * 0.05;

  drawSky();
  drawHills();
  drawGround();

  for (const f of flowers) { f.update(dt); f.draw(); }
  for (const p of petals) { p.update(); p.draw(); }
  petals = petals.filter((p) => p.life > 0);
  for (const ff of fireflies) { ff.update(); ff.draw(); }
  for (const b of butterflies) { b.update(dt); b.draw(); }

  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- Interaction
canvas.addEventListener("click", (e) => {
  const f = new Flower(e.clientX);
  f.baseY = Math.max(groundY, e.clientY);
  flowers.push(f);
  flowers.sort((a, b) => a.baseY - b.baseY);
  if (window.gardenMusic) window.gardenMusic.chime(); // sparkle sound (music.js)
});

// Pointer events cover mouse, finger and pen, so swiping on a phone makes a breeze too
window.addEventListener("pointerdown", (e) => { lastMouseX = e.clientX; });
window.addEventListener("pointermove", (e) => {
  if (lastMouseX !== null) {
    targetWind += (e.clientX - lastMouseX) * 0.004;
    targetWind = Math.max(-1.5, Math.min(1.5, targetWind));
  }
  lastMouseX = e.clientX;
});

document.getElementById("bloomBtn").addEventListener("click", () => plantMeadow(8));
document.getElementById("butterflyBtn").addEventListener("click", () => {
  for (let i = 0; i < 3; i++) butterflies.push(new Butterfly(rand(0, W), -20));
});
document.getElementById("clearBtn").addEventListener("click", () => {
  flowers = []; petals = [];
  plantMeadow(Math.floor(W / 70));
});

window.addEventListener("resize", () => {
  resize();
  flowers = [];
  plantMeadow(Math.floor(W / 70));
});

// ---------------------------------------------------------------- Start
resize();
plantMeadow(Math.floor(W / 70));
fireflies = Array.from({ length: 28 }, () => new Firefly());
butterflies = Array.from({ length: 7 }, () => new Butterfly());
requestAnimationFrame(frame);
