// Utilidades de interfaz: crear elementos, cambiar de pantalla, avisos, colores...

export const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

export const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "style") n.style.cssText = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  kids.flat().forEach(c => {
    if (c == null || c === "" || c === false) return;
    n.append(c instanceof Node ? c : document.createTextNode(String(c)));
  });
  return n;
};

const app = document.getElementById("app");

// Cambia la pantalla con una transición suave (View Transitions API) si el navegador la soporta.
// Devuelve la pantalla; `screen.ready` se resuelve cuando ya está en el documento.
let showToken = 0;
export function show(...nodes) {
  const screen = el("div", { class: "screen" }, ...nodes);
  [...screen.children].forEach((c, i) => c.style.setProperty("--n", i));
  const token = ++showToken;
  document.documentElement.classList.remove("lock");   // por si la pantalla anterior había fijado el scroll
  const swap = () => {
    if (token !== showToken) return;              // ya se ha pedido otra pantalla más nueva
    app.replaceChildren(screen);
    window.scrollTo({ top: 0, behavior: "auto" });
  };
  const loading = nodes.length === 1 && nodes[0]?.classList?.contains("spinner");
  if (document.startViewTransition && !reduced && !loading) {
    try {
      const vt = document.startViewTransition(swap);
      vt.ready.catch(() => {}); vt.finished.catch(() => {});
      screen.ready = vt.updateCallbackDone.catch(() => {});
      return screen;
    } catch (e) { /* sigue sin transición */ }
  }
  swap();
  screen.ready = Promise.resolve();
  return screen;
}

let toastT;
export function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.hidden = false;
  t.classList.remove("in"); void t.offsetWidth; t.classList.add("in");
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), 2600);
}

// Abre el menú de compartir del móvil (WhatsApp, etc.). Si no existe, copia el enlace.
export async function share(url, okMsg) {
  if (navigator.share) {
    try { await navigator.share({ title: "Amigo Invisible", text: "Entra y descubre a quién le regalas:", url }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  copy(url, okMsg);
}

export async function copy(text, okMsg) {
  try { await navigator.clipboard.writeText(text); toast(okMsg); }
  catch (e) { prompt("Copia este enlace:", text); }
}

export const sleep = ms => new Promise(r => setTimeout(r, reduced ? 0 : ms));

const PALETTE = ["#8F1D27", "#B48A3E", "#2F5D4A", "#3F5873", "#6B4A6E", "#A0552D", "#2E6B6B", "#8A3A5C"];
export const colorFor = name => PALETTE[[...name].reduce((a, c) => a + c.codePointAt(0), 0) % PALETTE.length];
export const pad2 = n => String(n).padStart(2, "0");
export const initials = n => n.split(" ").filter(Boolean).slice(0, 2).map(w => [...w][0].toUpperCase()).join("");

export const shuffled = arr => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

export const drawLink = id => location.origin + location.pathname + "?s=" + encodeURIComponent(id);
export const fmtDate = ts => ts && ts.toDate ? ts.toDate().toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" }) : "";
export const namesPreview = people => people.slice(0, 3).join(", ") + (people.length > 3 ? ` y ${people.length - 3} más` : "");
export const drawLabel = d => d.title || namesPreview(d.people);

export function christmasCountdown() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let xmas = new Date(now.getFullYear(), 11, 25);
  if (today > xmas) xmas = new Date(now.getFullYear() + 1, 11, 25);
  const days = Math.round((xmas - today) / 864e5);
  if (days === 0) return "¡Hoy es Navidad!";
  if (days === 1) return "Mañana es Navidad";
  return `Faltan ${days} días para Navidad`;
}
