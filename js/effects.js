// Efectos: confeti, sonido (Web Audio), rasca y gana, sobre lacrado 2D y anillo de progreso.
import { el, reduced } from "./ui.js";

// ---------- confeti en pan de oro, lacre y crema ----------
export function confetti() {
  if (reduced) return;
  const c = document.getElementById("confetti"), x = c.getContext("2d"), dpr = Math.min(devicePixelRatio || 1, 2);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  const cols = ["#B48A3E", "#D9BC7A", "#8F1D27", "#B8333F", "#FBF8F1", "#E8DECB"];
  const ps = Array.from({ length: 150 }, () => ({
    x: c.width / 2, y: c.height * .42, vx: (Math.random() - .5) * 24 * dpr, vy: (-Math.random() * 20 - 6) * dpr,
    w: (5 + Math.random() * 7) * dpr, h: (3 + Math.random() * 5) * dpr, r: Math.random() * 6, vr: (Math.random() - .5) * .4,
    col: cols[Math.floor(Math.random() * cols.length)]
  }));
  const start = performance.now();
  (function loop(now) {
    const t = now - start;
    x.clearRect(0, 0, c.width, c.height);
    for (const p of ps) {
      p.vy += .5 * dpr; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.globalAlpha = Math.max(0, 1 - t / 3400);
      x.fillStyle = p.col; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      x.strokeStyle = "rgba(22,40,33,.18)"; x.lineWidth = dpr * .5; x.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
      x.restore();
    }
    if (t < 3400) requestAnimationFrame(loop); else x.clearRect(0, 0, c.width, c.height);
  })(start);
}

// ---------- sonido: sintetizador ligero, sin archivos ----------
let ac = null, soundOn = true, noiseBuf = null, lastScratch = 0;
try { soundOn = localStorage.getItem("ai-sonido") !== "off"; } catch (e) {}
export const isSoundOn = () => soundOn;
export function setSound(v) {
  soundOn = v;
  try { localStorage.setItem("ai-sonido", v ? "on" : "off"); } catch (e) {}
  if (v) sfx.tick();
}
function audio() {
  if (!soundOn) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { ac = ac || new AC(); if (ac.state === "suspended") ac.resume(); } catch (e) { return null; }
  return ac;
}
function noise(a, t, dur) {
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = a.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  s.start(t, Math.random() * .5); s.stop(t + dur);
  return s;
}
// Envolvente: sube a `peak` en `attack` s y cae en `decay` s.
function env(a, t, peak, attack, decay) {
  const g = a.createGain();
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(.0001, t + attack + decay);
  g.connect(a.destination);
  return g;
}
function filter(a, type, freq, q = 1) {
  const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f;
}
export const sfx = {
  // clic de madera suave
  tick() {
    const a = audio(); if (!a) return; const t = a.currentTime;
    const o = a.createOscillator(); o.type = "triangle";
    o.frequency.setValueAtTime(950, t); o.frequency.exponentialRampToValueAtTime(260, t + .05);
    o.connect(env(a, t, .1, .002, .07)); o.start(t); o.stop(t + .1);
  },
  // golpecito de un trozo de lacre al caer
  tap() {
    const a = audio(); if (!a) return; const t = a.currentTime;
    const o = a.createOscillator(); o.type = "triangle";
    o.frequency.setValueAtTime(700, t); o.frequency.exponentialRampToValueAtTime(220, t + .05);
    o.connect(env(a, t, .07, .002, .06)); o.start(t); o.stop(t + .1);
  },
  // crujido del lacre: tres chasquidos secos y un golpe grave
  crack() {
    const a = audio(); if (!a) return; const t = a.currentTime;
    [[0, 2600, .3], [.045, 1900, .22], [.11, 3300, .16]].forEach(([d, f, p]) => {
      const bp = filter(a, "bandpass", f, 1.4);
      noise(a, t + d, .09).connect(bp); bp.connect(env(a, t + d, p, .001, .05));
    });
    const o = a.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(55, t + .12);
    o.connect(env(a, t, .22, .002, .13)); o.start(t); o.stop(t + .2);
  },
  // roce del papel
  paper() {
    const a = audio(); if (!a) return; const t = a.currentTime;
    const bp = filter(a, "bandpass", 5200, .7);
    bp.frequency.exponentialRampToValueAtTime(1400, t + .5);
    noise(a, t, .6).connect(bp); bp.connect(env(a, t, .08, .09, .45));
  },
  // rascar la lámina (limitado para no saturar)
  scratch() {
    const now = performance.now(); if (now - lastScratch < 70) return; lastScratch = now;
    const a = audio(); if (!a) return; const t = a.currentTime;
    const hp = filter(a, "highpass", 3600 + Math.random() * 1200, .5);
    noise(a, t, .09).connect(hp); hp.connect(env(a, t, .03, .006, .06));
  },
  // campanilla al revelar
  bell() {
    const a = audio(); if (!a) return; const t = a.currentTime;
    [1318.5, 1975.5, 2637, 3951].forEach((f, i) => {
      const o = a.createOscillator(); o.frequency.value = f;
      o.connect(env(a, t, .13 / (i + 1), .004, 1.7 - i * .3)); o.start(t); o.stop(t + 2);
    });
  }
};

// ---------- rasca y gana: lámina dorada sobre un <canvas> ----------
// Devuelve { reveal } para destaparlo de golpe. Llama a onDone una sola vez.
export function scratchCard(canvas, { threshold = .47, onDone, onScratch } = {}) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const W = canvas.width = Math.max(2, Math.round(canvas.offsetWidth * dpr));
  const H = canvas.height = Math.max(2, Math.round(canvas.offsetHeight * dpr));
  const x = canvas.getContext("2d");

  // lámina metálica: degradado, vetas de cepillado y motas
  const g = x.createLinearGradient(0, 0, W, H);
  [[0, "#8C6A2A"], [.18, "#D9BC7A"], [.36, "#B48A3E"], [.52, "#F1E0AA"], [.68, "#B48A3E"], [.86, "#DCC185"], [1, "#8C6A2A"]].forEach(([p, c]) => g.addColorStop(p, c));
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < H; i += 1) {
    x.fillStyle = Math.random() > .5 ? `rgba(255,255,255,${Math.random() * .09})` : `rgba(70,45,5,${Math.random() * .08})`;
    x.fillRect(0, i, W, 1);
  }
  for (let i = 0; i < W * H / 260; i++) {
    x.fillStyle = `rgba(255,250,225,${Math.random() * .5})`;
    x.fillRect(Math.random() * W, Math.random() * H, dpr, dpr);
  }
  x.strokeStyle = "rgba(70,45,5,.35)"; x.lineWidth = dpr; x.strokeRect(6 * dpr, 6 * dpr, W - 12 * dpr, H - 12 * dpr);
  x.fillStyle = "rgba(60,38,4,.62)"; x.textAlign = "center"; x.textBaseline = "middle";
  x.font = `800 ${13 * dpr}px Manrope, system-ui, sans-serif`;
  try { x.letterSpacing = `${.4 * dpr}px`; } catch (e) {}
  x.fillText("Rasca aquí", W / 2, H / 2);

  x.globalCompositeOperation = "destination-out";
  x.fillStyle = x.strokeStyle = "#000";            // opaco: borra del todo
  x.lineCap = x.lineJoin = "round"; x.lineWidth = 34 * dpr;

  let done = false, last = null;
  const point = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  const finish = () => {
    if (done) return; done = true;
    canvas.classList.add("gone");                 // el resto se desvanece (CSS)
    onDone && onDone();
  };
  // Progreso sin leer píxeles (getImageData va a tirones en iPhone): una rejilla
  // de celdas que se marcan cuando el dedo pasa por encima.
  const COLS = 30, ROWS = 10, cells = new Uint8Array(COLS * ROWS), R = x.lineWidth / 2;
  let marked = 0;
  const mark = (px, py) => {
    const c0 = Math.max(0, Math.floor((px - R) / W * COLS)), c1 = Math.min(COLS - 1, Math.floor((px + R) / W * COLS));
    const r0 = Math.max(0, Math.floor((py - R) / H * ROWS)), r1 = Math.min(ROWS - 1, Math.floor((py + R) / H * ROWS));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const i = r * COLS + c;
      if (cells[i]) continue;
      const dx = (c + .5) / COLS * W - px, dy = (r + .5) / ROWS * H - py;
      if (dx * dx + dy * dy <= R * R) { cells[i] = 1; marked++; }
    }
  };
  const markLine = (a, b) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (R / 2)));
    for (let i = 0; i <= n; i++) mark(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n);
  };
  const cleared = () => marked / cells.length;
  const rub = e => {
    if (done || !last) return;
    const p = point(e);
    x.beginPath(); x.moveTo(last[0], last[1]); x.lineTo(p[0], p[1]); x.stroke();
    markLine(last, p);
    last = p;
    onScratch && onScratch();
    if (cleared() >= threshold) finish();
  };
  canvas.addEventListener("pointerdown", e => {
    if (done) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    last = point(e);
    x.beginPath(); x.arc(last[0], last[1], x.lineWidth / 2, 0, 7); x.fill();
    mark(last[0], last[1]);
  });
  canvas.addEventListener("pointermove", rub);
  const up = () => { if (last && !done && cleared() >= threshold) finish(); last = null; };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  return { reveal: finish };
}

// ---------- el sobre lacrado ----------
// Alternativa al sobre 3D (scene3d.js) cuando el móvil no puede con él.
// Solo construye las piezas; la coreografía (GSAP) está en screenGift().
export function envelope() {
  const svg = (cls, box, inner) => {
    const d = el("div");
    d.innerHTML = `<svg class="${cls}" viewBox="${box}" preserveAspectRatio="none" aria-hidden="true">${inner}</svg>`;
    return d.firstElementChild;
  };
  const edge = `stroke="rgba(22,40,33,.3)" stroke-width="1" vector-effect="non-scaling-stroke"`;
  const front = svg("env-front", "0 0 300 200",
    `<path d="M0 0L150 108L300 0V200H0Z" fill="#F7F1E4" ${edge}/>
     <path d="M0 200L118 85M300 200L182 85" fill="none" stroke="rgba(22,40,33,.14)" stroke-width="1" vector-effect="non-scaling-stroke"/>`);
  const fOut = svg("f-out", "0 0 300 120", `<path d="M0 0H300L150 120Z" fill="#FBF8F1" ${edge}/>`);
  const fIn = svg("f-in", "0 0 300 120", `<defs><pattern id="lin" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r="1" fill="rgba(180,138,62,.55)"/></pattern></defs>
      <path d="M0 0H300L150 120Z" fill="#1F3A30"/><path d="M0 0H300L150 120Z" fill="url(#lin)" ${edge}/>`);
  const flap = el("div", { class: "env-flap" }, fOut, fIn);
  const face = () => el("div", { class: "seal-face" }, el("i", {}, "AI"));
  const halfL = el("div", { class: "seal-half l" }, face());
  const halfR = el("div", { class: "seal-half r" }, face());
  const base = face();                             // sello entero debajo: tapa la junta entre las dos mitades hasta que se rompe
  const seal = el("button", { class: "seal", type: "button", "aria-label": "Romper el sello de lacre y abrir el sobre" }, base, halfL, halfR);
  const letter = el("div", { class: "letter", "aria-hidden": "true" });
  const env = el("div", { class: "env" }, el("div", { class: "env-back" }), letter, front, flap, seal);
  const scene = el("div", { class: "env-scene" }, env);
  return { scene, env, flap, fOut, fIn, letter, seal, base, halfL, halfR };
}

// ---------- anillo de progreso (organizador) ----------
export function progressRing(count, total) {
  const R = 26, C = 2 * Math.PI * R;
  const off = total ? C * (1 - count / total) : C;
  const s = el("div", { class: "ring", role: "img", "aria-label": `Han entrado ${count} de ${total}` });
  s.innerHTML = `<svg viewBox="0 0 64 64"><circle class="track" cx="32" cy="32" r="${R}"/><circle class="bar" cx="32" cy="32" r="${R}" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"/></svg><span>${count}/${total}</span>`;
  return s;
}
