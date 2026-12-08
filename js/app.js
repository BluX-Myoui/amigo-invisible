// Pantallas y navegación de la web.
import { el, show, toast, copy, share, sleep, reduced, drawLink, fmtDate, drawLabel } from "./ui.js";
import { confetti, sfx, isSoundOn, setSound, scratchCard, envelope, progressRing } from "./effects.js";
import * as store from "./firebase.js";

const root = document.documentElement;

// ---------- sonido: botón de la cabecera y clic suave en los botones ----------
const soundBtn = document.getElementById("sound");
const paintSound = () => { soundBtn.textContent = isSoundOn() ? "Quitar el sonido" : "Poner el sonido"; };
soundBtn.addEventListener("click", () => { setSound(!isSoundOn()); paintSound(); });
paintSound();
document.addEventListener("click", e => {
  const b = e.target.closest?.("button");
  if (b && b !== soundBtn && !b.disabled && !b.classList.contains("seal")) sfx.tick();
}, true);

// ---------- modo claro / oscuro ----------
const themeBtn = document.getElementById("theme");
let activeEnv = null;                             // sobre 3D en pantalla, si lo hay (cambia de luz con el modo)
function setTheme(dark, save) {
  root.dataset.theme = dark ? "dark" : "light";
  themeBtn.textContent = dark ? "Pasar a claro" : "Pasar a oscuro";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#10211B" : "#F4EEE1");
  if (activeEnv) activeEnv.setTheme(dark);
  if (save) try { localStorage.setItem("ai-tema", dark ? "oscuro" : "claro"); } catch (e) {}
}
const isDark = () => root.dataset.theme === "dark";
setTheme(isDark(), false);
themeBtn.addEventListener("click", () => setTheme(!isDark(), true));

// ---------- sobre 3D: se descarga aparte y solo si el dispositivo puede con él ----------
let webgl = null, scene3dP = null;
function canUse3D() {
  if (reduced || !window.gsap) return false;
  if (navigator.deviceMemory && navigator.deviceMemory < 4) return false;         // móviles con poca memoria: sobre 2D
  if (webgl === null) { try { webgl = !!document.createElement("canvas").getContext("webgl2"); } catch (e) { webgl = false; } }
  return webgl;
}
const load3D = () => (scene3dP = scene3dP || import("./scene3d.js").catch(e => { console.warn("Sin sobre 3D:", e); scene3dP = null; return null; }));
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- arranque ----------
const problem = (title, ...body) => show(el("div", { class: "intro" }, el("h1", { class: "q" }, title), ...body));
if (!store.isConfigured()) {
  problem("Falta conectar la base de datos",
    el("p", { class: "lead" }, "Esta web necesita un proyecto de Firebase. Abre js/config.js, pega tu firebaseConfig y vuelve a subir el archivo."));
  throw new Error("Falta firebaseConfig");
}
try {
  await store.initFirebase();
} catch (e) {
  console.error(e);
  problem("No se puede conectar",
    el("p", { class: "lead" }, "Revisa tu conexión a internet y recarga la página. Si eres quien organiza: comprueba que en Firebase está activado el inicio de sesión Anónimo y creada la base de datos Firestore."),
    el("p", { class: "note" }, "Detalle: " + (e.code || e.message)));
  throw e;
}

// ---------- navegación ----------
let unsub = null, leaveGift = () => {};
function stopWatching() { if (unsub) { unsub(); unsub = null; } }
function route() {
  stopWatching(); leaveGift();
  const id = new URLSearchParams(location.search).get("s");
  if (id) return screenDraw(id);
  if (location.hash === "#crear") return screenCreate();
  screenHome();
}
addEventListener("popstate", route);
function go(url) { history.pushState(null, "", url); route(); }
document.getElementById("brand").addEventListener("click", e => { e.preventDefault(); go(location.pathname); });

const canShare = !!navigator.share;
const shareBtn = (url, cls) => el("button", { class: cls, type: "button", onclick: () => share(url, "Enlace copiado") }, canShare ? "Compartir enlace" : "Copiar enlace");

// Pregunta "¿Borrar?" dentro de `container`; `restore` lo deja como estaba.
function askDelete(container, restore, d, id, onDone) {
  const yes = el("button", { class: "btn sm", type: "button" }, "Sí, borrar");
  yes.addEventListener("click", async () => {
    yes.disabled = true; yes.textContent = "Borrando…";
    try { await store.deleteDraw(id, d.people.length); toast("Sorteo borrado"); onDone(); }
    catch (e) {
      console.error(e);
      toast(e.code === "permission-denied" ? "Sin permiso para borrar. Publica las reglas nuevas de Firestore." : "No se ha podido borrar");
      restore();
    }
  });
  container.replaceChildren(el("div", { class: "confirm" },
    el("p", {}, "¿Borrar el sorteo de ", el("strong", {}, drawLabel(d)), "? El enlace dejará de funcionar para todos y no se puede deshacer."),
    el("div", { class: "acts" }, yes, el("button", { class: "quiet", type: "button", onclick: restore }, "Cancelar"))));
}

// Sello de correos con matasellos (fecha de hoy). Es decoración: va oculto a los lectores de pantalla.
function postage() {
  const now = new Date(), M = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
  const day = String(now.getDate()).padStart(2, "0") + " " + M[now.getMonth()];
  const p = el("div", { class: "postage", "aria-hidden": "true" });
  p.innerHTML = `<div class="stamp"><div class="stamp-in"><em>Correo secreto</em>
      <svg viewBox="0 0 46 32" fill="none" stroke="#FBF3E4" stroke-width="1.6" stroke-linejoin="round"><rect x="1" y="1" width="44" height="30" rx="1.5"/><path d="M1 2l22 16L45 2"/><circle cx="23" cy="19" r="5.2" fill="#C9A45C" stroke="none"/></svg>
      <strong>25<small>dic</small></strong></div></div>
    <svg class="postmark" viewBox="0 0 220 124" fill="none" stroke="currentColor">
      <defs><path id="ring" d="M62 23a39 39 0 1 1-.01 0"/></defs>
      <circle cx="62" cy="62" r="52" stroke-width="2.2"/><circle cx="62" cy="62" r="30" stroke-width="1.4"/>
      <text stroke="none"><textPath href="#ring" textLength="238" lengthAdjust="spacing">AMIGO INVISIBLE ★ CORREO SECRETO ★</textPath></text>
      <text class="d1" x="62" y="64" text-anchor="middle" stroke="none">${day}</text>
      <text class="d2" x="62" y="77" text-anchor="middle" stroke="none">${now.getFullYear()}</text>
      <g stroke-width="2.2" stroke-linecap="round"><path d="M122 34q12-9 24 0t24 0 24 0 22 0"/><path d="M122 48q12-9 24 0t24 0 24 0 22 0"/><path d="M122 62q12-9 24 0t24 0 24 0 22 0"/><path d="M122 76q12-9 24 0t24 0 24 0 22 0"/><path d="M122 90q12-9 24 0t24 0 24 0 22 0"/></g>
    </svg>`;
  return p;
}
// Renglón "Entrega" de la portada: días que faltan para el 25 de diciembre.
function deliveryText() {
  const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((new Date(now.getFullYear(), 11, 25) - today) / 864e5);
  if (days > 1) return `antes del 25, faltan ${days} días`;
  if (days === 1) return "mañana es Navidad";
  if (days === 0) return "hoy, es Navidad";
  return "antes del 25 de diciembre";
}

// ---------- inicio ----------
async function screenHome() {
  const mine = el("div", { class: "slips" }, el("div", { class: "spinner" }));
  const line = (dt, dd) => el("div", {}, el("dt", {}, dt), el("dd", { class: "hand" }, dd));
  const stop = (t, d) => el("li", {}, el("strong", {}, t), el("span", {}, d));
  show(
    el("div", { class: "front" },
      postage(),
      el("h1", { class: "name" }, "Amigo", el("br"), "invisible"),
      el("dl", { class: "address" }, line("Para", "todo el grupo"), line("De", "quien organiza"), line("Entrega", deliveryText())),
      el("p", { class: "lead" }, "Escribe los nombres, manda un enlace al grupo y cada persona abre un sobre con el nombre de a quién le regala. Nadie más lo ve, tampoco quien organiza."),
      el("div", { class: "acts" }, el("button", { class: "btn", type: "button", onclick: () => go(location.pathname + "#crear") }, "Crear un sorteo"))),
    el("div", { class: "route" },
      el("h2", {}, "El recorrido de un sorteo"),
      el("ol", {},
        stop("Escribes los nombres", "Con tres personas ya se puede sortear."),
        stop("Mandas un enlace al grupo", "El mismo para todos, por WhatsApp o como quieras."),
        stop("Cada uno rompe su sello", "Abre su sobre y rasca para ver a quién le regala."))),
    el("div", {}, el("h2", {}, "Tus sorteos"), mine)
  );

  let items;
  try { items = await store.listMyDraws(); }
  catch (e) { console.error(e); mine.replaceChildren(el("p", { class: "err" }, "No se han podido cargar tus sorteos.")); return; }

  const renderList = () => {
    if (!items.length) { mine.replaceChildren(el("p", { class: "note" }, "Aún no has creado ninguno en este navegador.")); return; }
    mine.replaceChildren(...items.map(slip));
  };
  const slip = d => {
    const box = el("div", { class: "slip" });
    const normal = () => box.replaceChildren(
      el("span", { class: "r", "aria-hidden": "true" }, "R"),
      el("span", { class: "hand" }, drawLabel(d)),
      el("span", { class: "meta" }, `${d.people.length} personas.` + (fmtDate(d.createdAt) ? ` Creado el ${fmtDate(d.createdAt)}.` : "")),
      el("div", { class: "acts" },
        el("button", { class: "quiet", type: "button", onclick: () => go("?s=" + d.id) }, "Abrir"),
        el("button", { class: "quiet", type: "button", onclick: () => copy(drawLink(d.id), "Enlace copiado") }, "Copiar enlace"),
        el("button", { class: "quiet danger", type: "button", onclick: () => askDelete(box, normal, d, d.id, () => { items = items.filter(x => x !== d); renderList(); }) }, "Borrar")));
    normal();
    return box;
  };
  renderList();
}

// ---------- crear: solo nombres ----------
const form = { names: [] };
function screenCreate() {
  const input = el("input", { id: "name", placeholder: "Escribe un nombre", autocomplete: "off", enterkeyhint: "done", "aria-label": "Nombre del participante" });
  const ledger = el("ul", { class: "ledger" });
  const errEl = el("p", { class: "err", hidden: true });
  const need = el("p", { class: "note" });
  const goBtn = el("button", { class: "btn", type: "button", onclick: () => doCreate() }, "Hacer el sorteo");

  const renderNames = (added = []) => {
    ledger.replaceChildren(...form.names.map(n => el("li", { class: added.includes(n) ? "new" : "" },
      el("div", { class: "rowb" },
        el("span", { class: "hand" }, n),
        el("button", { class: "quiet sm", type: "button", "aria-label": `Quitar a ${n}`, onclick: () => {
          const i = form.names.indexOf(n); if (i >= 0) form.names.splice(i, 1);
          errEl.hidden = true; renderNames();
        } }, "Quitar")))));
    const n = form.names.length;
    ledger.hidden = !n;
    goBtn.disabled = n < 3;
    need.textContent = n >= 3 ? `${n} personas en el sorteo.` : n ? `Hacen falta al menos 3 personas, llevas ${n}.` : "Puedes pegar varios nombres separados por comas. Hacen falta al menos 3.";
  };

  const add = () => {
    const parts = input.value.split(/[,;\n]/).map(v => v.trim().replace(/\s+/g, " ").slice(0, 40)).filter(Boolean);
    if (!parts.length) return;
    const added = []; let error = "";
    for (const v of parts) {
      if (form.names.some(n => n.toLowerCase() === v.toLowerCase())) { error = `"${v}" ya está en la lista. Añade un apellido para distinguirlos.`; continue; }
      if (form.names.length >= 60) { error = "El máximo son 60 personas."; break; }
      form.names.push(v); added.push(v);
    }
    errEl.hidden = !error; errEl.textContent = error;
    input.value = "";
    renderNames(added);
    input.focus();
  };
  input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); add(); } });

  const screen = show(
    el("div", { class: "intro" },
      el("h1", { class: "q" }, "¿Quién participa?"),
      el("p", { class: "lead" }, "Escribe el nombre de cada persona del grupo, tú incluido.")),
    el("div", { class: "intro" },
      el("div", { class: "field" }, input, el("button", { class: "btn", type: "button", onclick: add }, "Añadir")),
      errEl),
    ledger,
    el("div", { class: "intro" },
      el("div", { class: "acts" }, goBtn, el("button", { class: "quiet", type: "button", onclick: () => go(location.pathname) }, "Cancelar")),
      need)
  );
  renderNames();
  screen.ready.then(() => input.focus());
}

async function doCreate() {
  const people = form.names.slice();
  const box = el("div", { class: "shuffle" });
  const tags = people.map(n => { const t = el("div", { class: "tag" }, n); box.append(t); return t; });
  await show(el("div", { class: "intro" }, el("h1", { class: "q" }, "Mezclando los sobres")), box).ready;
  const saving = store.createDraw(people);
  saving.catch(() => {});                          // el error se trata más abajo
  for (let r = 0; r < 5; r++) {
    tags.forEach(t => {
      const a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 80;
      t.style.transform = `translate(calc(-50% + ${Math.cos(a) * d * 1.5}px), calc(-50% + ${Math.sin(a) * d * .7}px)) rotate(${(Math.random() - .5) * 34}deg)`;
    });
    if (!reduced) sfx.paper();
    await sleep(420);
  }
  tags.forEach(t => (t.style.transform = "translate(-50%,-50%) scale(.6)"));
  try {
    const id = await saving;
    form.names = [];
    confetti();
    const url = drawLink(id);
    show(
      el("div", { class: "intro" },
        el("h1", { class: "q" }, "Manda este enlace al grupo"),
        el("p", { class: "lead" }, "Cada persona entra, toca su nombre y abre su sobre. Ese nombre queda reservado para ella. Nadie, tampoco tú, puede ver lo que les ha tocado a los demás.")),
      el("div", { class: "linkbox" }, url),
      el("div", { class: "acts" },
        shareBtn(url, "btn"),
        canShare && el("button", { class: "quiet", type: "button", onclick: () => copy(url, "Enlace copiado") }, "Copiar enlace"),
        el("button", { class: "quiet", type: "button", onclick: () => go("?s=" + id) }, "Abrir el sorteo"))
    );
  } catch (e) {
    console.error(e);
    problem("No se ha podido guardar el sorteo",
      el("p", { class: "lead" }, "Comprueba tu conexión y vuelve a intentarlo. Los nombres se conservan."),
      el("p", { class: "note" }, "Detalle: " + (e.code || e.message)),
      el("div", { class: "acts" }, el("button", { class: "btn", type: "button", onclick: () => { form.names = people; screenCreate(); } }, "Volver a los nombres")));
  }
}

// ---------- un sorteo: ¿quién eres? ----------
async function screenDraw(id) {
  stopWatching(); leaveGift();
  show(el("div", { class: "spinner" }));
  let d = null;
  try { d = await store.getDraw(id); } catch (e) { console.error(e); }
  if (!d) {
    return problem("No encontramos este sorteo",
      el("p", { class: "lead" }, "El enlace está incompleto o el sorteo se ha borrado. Pide a quien lo organizó que te lo vuelva a mandar."),
      el("div", { class: "acts" }, el("button", { class: "quiet", type: "button", onclick: () => go(location.pathname) }, "Ir a la portada")));
  }
  if (canUse3D()) load3D();                         // se va descargando mientras eliges tu nombre
  const isOwner = d.ownerUid === store.uid;
  let claims = {}, asking = null, askNode = null;
  const ledger = el("ul", { class: "ledger" });
  const ownerBox = el("div");
  const facts = [d.budget && `Presupuesto: ${d.budget}.`, d.date && `Intercambio: ${d.date}.`].filter(Boolean).join(" ");

  // zona de borrar del organizador (se conserva aunque el panel se repinte)
  const delBox = el("div");
  const delNormal = () => delBox.replaceChildren(el("button", { class: "quiet danger", type: "button", onclick: () => askDelete(delBox, delNormal, d, id, () => go(location.pathname)) }, "Borrar este sorteo"));
  delNormal();

  show(
    el("div", { class: "intro" },
      el("h1", { class: "q" }, "¿Quién eres?"),
      el("p", { class: "lead" }, "Toca tu nombre. Queda reservado para ti y nadie más podrá abrir tu sobre."),
      (d.title || facts) && el("p", { class: "note" }, [d.title, facts].filter(Boolean).join(". "))),
    ledger, ownerBox
  );

  // Confirmación en el propio renglón. Se construye una vez para que no se pierda al repintar la lista.
  const buildAsk = key => {
    const name = d.people[Number(key)];
    const yes = el("button", { class: "btn", type: "button" }, "Sí, soy yo");
    const no = el("button", { class: "quiet", type: "button", onclick: () => { asking = askNode = null; render(); } }, "No, volver");
    const err = el("p", { class: "err", hidden: true });
    yes.addEventListener("click", async () => {
      yes.disabled = no.disabled = true; yes.textContent = "Entrando…";
      try { await store.claim(id, key); screenGift(id, d, key); }
      catch (e) {
        console.error(e);
        yes.disabled = no.disabled = false; yes.textContent = "Sí, soy yo";
        err.hidden = false;
        err.textContent = (e.code === "taken" || e.code === "permission-denied")
          ? `Alguien ya ha entrado como ${name}. Si eres tú, avisa a quien organiza para que lo libere.`
          : "No se ha podido entrar. Comprueba tu conexión y vuelve a intentarlo.";
      }
    });
    return el("div", { class: "ask" },
      el("span", { class: "hand" }, `¿Eres ${name}?`),
      el("p", { class: "note" }, "Al confirmar, este nombre queda reservado en este móvil u ordenador."),
      err, el("div", { class: "acts" }, yes, no));
  };

  const render = () => {
    ledger.replaceChildren(...d.people.map((n, i) => {
      const key = String(i), c = claims[key], mine = c && c.uid === store.uid, taken = c && !mine;
      if (key === asking && !c) return el("li", {}, askNode);
      return el("li", {}, el("button", {
        class: "rowb", type: "button", "aria-disabled": taken ? "true" : null,
        onclick: () => {
          if (taken) return toast(`${n} ya ha abierto su sobre. Si eres tú, avisa a quien organiza.`);
          if (mine) return screenGift(id, d, key);
          asking = key; askNode = buildAsk(key); render();
        }
      },
        el("span", { class: "hand" }, n),
        mine ? el("b", { class: "rub mine" }, "Tu sobre") : taken ? el("b", { class: "rub" }, "Entregado") : el("span", { class: "state" }, "Soy yo")));
    }));
    if (isOwner) renderOwner();
  };

  const renderOwner = () => {
    const count = Object.keys(claims).length;
    ownerBox.replaceChildren(el("div", { class: "owner" },
      el("div", { class: "owner-head" },
        progressRing(count, d.people.length),
        el("div", {},
          el("h2", {}, `Han abierto su sobre ${count} de ${d.people.length}`),
          el("p", { class: "note" }, "Esta parte solo la ves tú, que organizas."))),
      el("div", { class: "acts" },
        shareBtn(drawLink(id), "btn sm"),
        el("button", { class: "quiet", type: "button", onclick: () => go(location.pathname) }, "Mis sorteos")),
      el("ul", { class: "list" }, d.people.map((n, i) => {
        const k = String(i), c = claims[k];
        const li = el("li", {}, el("span", { class: "hand" }, n));
        if (!c) { li.append(el("span", { class: "status" }, "Sin entrar")); return li; }
        const free = el("button", { class: "quiet sm", type: "button" }, "Liberar");
        free.addEventListener("click", () => {
          li.replaceChildren(el("span", { class: "note", style: "flex:1 1 200px" }, `¿Liberar a ${n}? Úsalo solo si ${n} no ha podido entrar o si otra persona entró por error.`),
            el("div", { class: "acts" },
              el("button", { class: "btn sm", type: "button", onclick: async () => { try { await store.freeClaim(id, k); toast(`${n} liberado`); } catch (e) { toast("No se ha podido liberar"); } } }, "Liberar"),
              el("button", { class: "quiet", type: "button", onclick: render }, "Cancelar")));
        });
        li.append(el("div", { class: "acts" }, el("span", { class: "status" }, c.uid === store.uid ? "Eres tú" : "Ha entrado"), free));
        return li;
      })),
      delBox
    ));
  };

  render();
  unsub = store.watchClaims(id, c => { claims = c; render(); });
}

// ---------- el sobre lacrado y el rasca y gana ----------
async function screenGift(id, d, key) {
  stopWatching(); leaveGift();
  const giver = d.people[Number(key)];
  // El nombre se pide en segundo plano: el sobre aparece al momento, sin pantalla de carga.
  let receiver = null;
  const secret = store.readSecret(id, key).then(r => (receiver = r), e => { console.error(e); return null; });

  const G = reduced ? null : window.gsap;          // sin GSAP o con movimiento reducido: directo a la tarjeta
  const hint = el("p", { class: "hintline" }, "Preparando tu sobre…");
  const host = el("div", { class: "scene" });
  const name = el("div", { class: "hand", "aria-hidden": "true" });
  const foil = el("canvas", { role: "img", "aria-label": "Lámina dorada. Frótala para descubrir el nombre, o usa el botón Revelar de golpe." });
  const live = el("p", { class: "sr", "aria-live": "polite" });
  const ticket = el("div", { class: "ticket", hidden: true },
    el("b", { class: "rub", "aria-hidden": "true" }, "Confidencial"),
    el("span", {}, "Te ha tocado regalar a"),
    el("div", { class: "scratch" }, name, foil),
    el("span", {}, `Sobre ${Number(key) + 1} de ${d.people.length}. No lo enseñes.`));
  const skip = el("button", { class: "quiet", type: "button", hidden: true }, "Revelar de golpe");
  const after = el("div", { class: "after", hidden: true },
    (d.budget || d.date) && el("p", { class: "note" }, [d.budget && `Presupuesto: ${d.budget}.`, d.date && `Intercambio: ${d.date}.`].filter(Boolean).join(" ")),
    el("p", { class: "note" }, "Puedes volver a verlo desde este mismo móvil u ordenador."),
    el("button", { class: "quiet", type: "button", onclick: () => screenDraw(id) }, "Volver a la lista"));
  const stage = el("div", { class: "stage" },
    el("p", { class: "to" }, el("span", {}, "Para"), el("span", { class: "hand" }, giver)),
    hint, host, ticket, skip, live, after);

  let state = "loading", card = null, env3 = null, alive = true, opener = null;   // loading → sealed → opening → ticket → done
  const drop3D = () => { if (env3) { env3.dispose(); env3 = null; } activeEnv = null; };
  leaveGift = () => { alive = false; drop3D(); leaveGift = () => {}; };

  const revealed = () => {
    if (state === "done") return; state = "done";
    name.removeAttribute("aria-hidden");
    live.textContent = `Te ha tocado regalar a ${receiver}`;
    hint.textContent = "Guárdalo en secreto";
    skip.hidden = true; after.hidden = false;
    root.classList.remove("lock");
    if (!stage.isConnected) return;
    sfx.bell(); confetti(); navigator.vibrate?.(30);
  };

  const showTicket = () => {
    if (state === "ticket" || state === "done" || !stage.isConnected) return;
    state = "ticket";
    drop3D();
    host.hidden = true; ticket.hidden = false; skip.hidden = false;
    hint.textContent = "Frota la lámina dorada con el dedo";
    card = scratchCard(foil, { onDone: revealed, onScratch: () => sfx.scratch() });
    // Mientras se rasca, la pantalla queda fija (solo si todo cabe sin desplazarse).
    if (skip.getBoundingClientRect().bottom + scrollY <= innerHeight) { scrollTo(0, 0); root.classList.add("lock"); }
    if (G) G.from(ticket, { y: 24, opacity: 0, duration: .5, ease: "power3.out", clearProps: "all" });
  };
  skip.addEventListener("click", () => card && card.reveal());

  // Una vez empieza, la apertura no se puede saltar.
  async function start() {
    if (state !== "sealed") return;
    state = "opening";
    navigator.vibrate?.([20, 35, 15]);
    sfx.crack();
    hint.textContent = "Abriendo tu sobre…";
    if (!receiver) { await secret; if (!receiver) return; }
    if (!alive) return;
    await opener();
    if (alive) showTicket();
  }

  const screen = show(stage);
  screen.ready.then(() => secret).then(r => {
    if (!alive || !stage.isConnected) return;
    if (!r) {
      leaveGift();
      return problem("No se puede abrir tu sobre",
        el("p", { class: "lead" }, "Este nombre está reservado en otro móvil u ordenador, o el sorteo se ha borrado. Si eres tú, pide a quien organiza que lo libere y vuelve a entrar."),
        el("div", { class: "acts" }, el("button", { class: "quiet", type: "button", onclick: () => screenDraw(id) }, "Volver a la lista")));
    }
    name.textContent = r;
    if (r.length > 12) name.classList.add("long");
  });
  await screen.ready;
  if (!alive) return;

  // Sobre 3D si el dispositivo puede; si tarda más de 4 s en descargarse o falla, sobre 2D.
  if (G && canUse3D()) {
    const mod = await Promise.race([load3D(), wait(4000).then(() => null)]);
    if (!alive || !stage.isConnected) return;
    if (mod) {
      try {
        host.classList.add("scene3d");
        env3 = activeEnv = mod.createEnvelope3D(host, { sfx, dark: isDark() });
        host.tabIndex = 0; host.setAttribute("role", "button"); host.setAttribute("aria-label", "Romper el sello de lacre y abrir el sobre");
        host.addEventListener("click", e => { if (env3 && env3.hit(e)) start(); });
        host.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); start(); } });
        const scene = env3;
        opener = () => scene.open();
      } catch (e) {
        console.warn("Sin sobre 3D:", e);
        drop3D(); host.classList.remove("scene3d"); host.replaceChildren(); host.removeAttribute("role"); host.removeAttribute("tabindex");
      }
    }
  }
  if (!opener) {
    const E = envelope();
    host.append(E.scene);
    E.seal.addEventListener("click", start);
    opener = () => new Promise(resolve => {
      E.seal.disabled = true; E.base.style.visibility = "hidden";
      if (!G) return resolve();
      G.timeline({ onComplete: resolve })
        .to(E.seal, { scale: .9, duration: .07 })
        .to(E.seal, { scale: 1, duration: .12, ease: "back.out(3)" })
        .to(E.halfL, { x: -16, y: 250, rotation: -55, opacity: 0, duration: .8, ease: "power2.in" }, "<")
        .to(E.halfR, { x: 22, y: 270, rotation: 70, opacity: 0, duration: .85, ease: "power2.in" }, "<.04")
        .to(E.env, { y: 70, duration: .9, ease: "power2.inOut" }, "-=.45")
        .to(E.flap, { rotateX: 180, duration: .9, ease: "power2.inOut", onStart: () => sfx.paper() }, "<")
        .set(E.flap, { zIndex: 1 }, "<.45")           // a medio giro (de canto) pasa por detrás de la tarjeta…
        .set(E.fOut, { visibility: "hidden" }, "<")   // …y se cambia la cara exterior por el forro
        .set(E.fIn, { visibility: "visible" }, "<")
        .to(E.letter, { yPercent: -58, duration: .75, ease: "power3.out", onStart: () => sfx.paper() })
        .to(E.scene, { y: 30, opacity: 0, duration: .35, ease: "power2.in" }, "+=.15");
    });
  }
  state = "sealed";
  hint.textContent = "Pulsa el sello de lacre para abrir tu sobre";
}

route();
