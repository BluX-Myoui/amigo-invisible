// Pantallas y navegación de la web.
import { el, show, toast, copy, share, sleep, reduced, colorFor, initials, pad2, drawLink, fmtDate, drawLabel, christmasCountdown } from "./ui.js";
import { confetti, sfx, isSoundOn, setSound, scratchCard, envelope, progressRing } from "./effects.js";
import * as store from "./firebase.js";

// ---------- sonido: botón de la cabecera y clic suave en los botones ----------
const soundBtn = document.getElementById("sound");
const paintSound = () => { soundBtn.textContent = `Sonido: ${isSoundOn() ? "ON" : "OFF"}`; soundBtn.setAttribute("aria-pressed", String(isSoundOn())); };
soundBtn.addEventListener("click", () => { setSound(!isSoundOn()); paintSound(); });
paintSound();
document.addEventListener("click", e => {
  const b = e.target.closest?.("button");
  if (b && b !== soundBtn && !b.disabled && !b.classList.contains("seal")) sfx.tick();
}, true);

// ---------- arranque ----------
if (!store.isConfigured()) {
  show(el("header", { class: "hero" }, el("div", { class: "eyebrow" }, "Falta un paso"), el("h1", {}, "Conecta la base de datos"),
    el("p", { class: "lead" }, "Esta web necesita un proyecto de Firebase. Abre js/config.js, pega tu firebaseConfig y vuelve a subir el archivo.")));
  throw new Error("Falta firebaseConfig");
}
try {
  await store.initFirebase();
} catch (e) {
  console.error(e);
  show(el("header", { class: "hero" }, el("h1", {}, "No se puede ", el("em", {}, "conectar")),
    el("p", { class: "lead" }, "Revisa tu conexión a internet y recarga la página. Si eres quien organiza: comprueba que en Firebase está activado el inicio de sesión Anónimo y creada la base de datos Firestore."),
    el("p", { class: "hint" }, "Detalle: " + (e.code || e.message))));
  throw e;
}

// ---------- navegación ----------
let unsub = null;
function stopWatching() { if (unsub) { unsub(); unsub = null; } }
function route() {
  stopWatching();
  const id = new URLSearchParams(location.search).get("s");
  if (id) return screenDraw(id);
  if (location.hash === "#crear") return screenCreate();
  screenHome();
}
addEventListener("popstate", route);
function go(url) { history.pushState(null, "", url); route(); }
document.getElementById("brand").addEventListener("click", e => { e.preventDefault(); go(location.pathname); });

const canShare = !!navigator.share;
const shareBtn = (url, cls) => el("button", { class: cls, onclick: () => share(url, "Enlace copiado") }, canShare ? "Compartir enlace" : "Copiar enlace");

// Pregunta "¿Borrar?" dentro de `container`; `restore` lo deja como estaba.
function askDelete(container, restore, d, id, onDone) {
  const yes = el("button", { class: "danger sm" }, "Sí, borrar");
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
    el("div", { class: "actions" }, yes, el("button", { class: "ghost sm", onclick: restore }, "Cancelar"))));
}

// ---------- inicio ----------
async function screenHome() {
  const mine = el("div", { class: "stack" }, el("div", { class: "spinner" }));
  const count = el("span", { class: "count", hidden: true });
  const step = (n, t, d) => el("li", {}, el("span", { class: "num" }, n), el("div", {}, el("strong", {}, t), el("span", { class: "hint" }, d)));
  show(
    el("header", { class: "hero" },
      el("span", { class: "badge" }, christmasCountdown()),
      el("h1", { class: "title" }, "Amigo ", el("em", {}, "Invisible")),
      el("p", { class: "lead" }, "Crea un sorteo, manda el enlace al grupo y cada uno descubre a quién le regala. Nadie más puede verlo.")),
    el("div", { class: "actions" },
      el("button", { class: "primary big", onclick: () => go(location.pathname + "#crear") }, "Crear nuevo sorteo")),
    el("ol", { class: "steps" },
      step("01", "Añade los nombres", "Solo hace falta escribirlos."),
      step("02", "Comparte el enlace", "Uno para todo el grupo."),
      step("03", "Rompe el sello", "Abre tu sobre y rasca para descubrir a quién le regalas.")),
    el("div", { class: "rule", "aria-hidden": "true" }, "✦"),
    el("section", { class: "card" }, el("div", { class: "card-head" }, el("h2", {}, "Tus sorteos"), count), mine)
  );

  let items;
  try { items = await store.listMyDraws(); }
  catch (e) { console.error(e); mine.replaceChildren(el("p", { class: "err" }, "No se han podido cargar tus sorteos.")); return; }

  const renderList = () => {
    count.hidden = !items.length; count.textContent = pad2(items.length);
    if (!items.length) { mine.replaceChildren(el("p", { class: "hint" }, "Aún no has creado ninguno en este navegador.")); return; }
    mine.replaceChildren(el("ul", { class: "list" }, items.map(row)));
  };
  const row = d => {
    const li = el("li");
    const normal = () => li.replaceChildren(
      el("div", { class: "info" },
        el("span", { class: "who" }, drawLabel(d)),
        el("span", { class: "mono" }, `${d.people.length} personas` + (fmtDate(d.createdAt) ? ` · ${fmtDate(d.createdAt)}` : ""))),
      el("div", { class: "actions" },
        el("button", { class: "ghost sm", onclick: () => copy(drawLink(d.id), "Enlace copiado") }, "Copiar enlace"),
        el("button", { class: "ghost sm", onclick: () => go("?s=" + d.id) }, "Abrir"),
        el("button", { class: "danger sm", "aria-label": "Borrar sorteo", onclick: () => askDelete(li, normal, d, d.id, () => { items = items.filter(x => x !== d); renderList(); }) }, "Borrar")));
    normal();
    return li;
  };
  renderList();
}

// ---------- crear: solo nombres ----------
const form = { names: [] };
function screenCreate() {
  const input = el("input", { id: "name", placeholder: "Escribe un nombre y pulsa Intro", autocomplete: "off", enterkeyhint: "done", "aria-label": "Nombre del participante" });
  const chips = el("ul", { class: "chips" });
  const countEl = el("span", { class: "count" });
  const errEl = el("p", { class: "err", hidden: true });
  const empty = el("p", { class: "hint" }, "Puedes pegar varios separados por comas.");
  const need = el("p", { class: "hint" });
  const goBtn = el("button", { class: "primary big", onclick: () => doCreate() }, "Hacer el sorteo");

  const renderChips = (added = []) => {
    chips.replaceChildren(...form.names.map(n => {
      const li = el("li", { class: added.includes(n) ? "new" : "" },
        el("i", { class: "dot", style: `--c:${colorFor(n)}` }), n,
        el("button", { "aria-label": `Quitar a ${n}`, onclick: () => {
          if (li.classList.contains("out")) return;
          li.classList.add("out");
          setTimeout(() => { const i = form.names.indexOf(n); if (i >= 0) form.names.splice(i, 1); errEl.hidden = true; renderChips(); }, reduced ? 0 : 200);
        } }, "×"));
      return li;
    }));
    const n = form.names.length, enough = n >= 3;
    countEl.textContent = pad2(n);
    chips.hidden = !n; empty.hidden = !!n;
    goBtn.disabled = !enough;
    need.hidden = enough; need.textContent = `Hacen falta al menos 3 personas (${n} de 3).`;
  };

  const add = () => {
    const parts = input.value.split(/[,;\n]/).map(v => v.trim().replace(/\s+/g, " ").slice(0, 40)).filter(Boolean);
    if (!parts.length) return;
    const added = []; let error = "";
    for (const v of parts) {
      if (form.names.some(n => n.toLowerCase() === v.toLowerCase())) { error = `"${v}" ya está en la lista. Añade un apellido para distinguirlos.`; continue; }
      if (form.names.length >= 60) { error = "Máximo 60 personas."; break; }
      form.names.push(v); added.push(v);
    }
    errEl.hidden = !error; errEl.textContent = error;
    if (error && !added.length && !reduced) input.animate([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(0)" }], { duration: 260 });
    input.value = "";
    renderChips(added);
    input.focus();
  };
  input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); add(); } });

  const screen = show(
    el("header", { class: "hero" },
      el("div", { class: "eyebrow" }, "Nuevo sorteo"),
      el("h1", {}, "¿Quién ", el("em", {}, "participa"), "?")),
    el("div", { class: "card" },
      el("div", { class: "card-head" }, el("h2", {}, "Participantes"), countEl),
      el("div", { class: "row" }, input, el("button", { class: "ghost add", onclick: add, "aria-label": "Añadir" }, "+ Añadir")),
      errEl, chips, empty,
      el("div", { class: "divider" }),
      el("div", { class: "actions" }, goBtn, el("button", { class: "ghost", onclick: () => go(location.pathname) }, "Cancelar")),
      need)
  );
  renderChips();
  screen.ready.then(() => input.focus());
}

async function doCreate() {
  const people = form.names.slice();
  const box = el("div", { class: "shuffle" });
  const tags = people.map(n => { const t = el("div", { class: "tag" }, n); box.append(t); return t; });
  await show(el("div", { class: "card center" }, el("div", { class: "eyebrow" }, "Sorteando"), el("h2", {}, "Mezclando papelitos…"), box)).ready;
  const saving = store.createDraw(people);
  saving.catch(() => {});                          // el error se trata más abajo
  for (let r = 0; r < 5; r++) {
    tags.forEach(t => {
      const a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 80;
      t.style.transform = `translate(calc(-50% + ${Math.cos(a) * d * 1.6}px), calc(-50% + ${Math.sin(a) * d * .7}px)) rotate(${(Math.random() - .5) * 34}deg)`;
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
      el("header", { class: "hero" },
        el("div", { class: "eyebrow" }, "Sorteo hecho"),
        el("h1", {}, "Manda este ", el("em", {}, "enlace"), " al grupo")),
      el("div", { class: "card" },
        el("div", { class: "linkbox" }, url),
        el("div", { class: "actions" },
          shareBtn(url, "primary big"),
          canShare && el("button", { class: "ghost", onclick: () => copy(url, "Enlace copiado") }, "Copiar"),
          el("button", { class: "ghost", onclick: () => go("?s=" + id) }, "Abrir el sorteo")),
        el("p", { class: "hint" }, "Cada persona entra, toca su nombre y abre su sobre. Ese nombre queda bloqueado para los demás. Nadie, tampoco tú, puede ver lo que les ha tocado a los otros."))
    );
  } catch (e) {
    console.error(e);
    show(el("div", { class: "card" }, el("h2", {}, "No se ha podido guardar el sorteo"),
      el("p", { class: "lead" }, "Comprueba tu conexión y vuelve a intentarlo."),
      el("p", { class: "hint" }, "Detalle: " + (e.code || e.message)),
      el("div", { class: "actions" }, el("button", { class: "primary", onclick: () => { form.names = people; screenCreate(); } }, "Volver"))));
  }
}

// ---------- un sorteo: ¿quién eres? ----------
async function screenDraw(id) {
  show(el("div", { class: "spinner" }));
  let d = null;
  try { d = await store.getDraw(id); } catch (e) { console.error(e); }
  if (!d) {
    return show(el("header", { class: "hero" }, el("h1", {}, "Sorteo no ", el("em", {}, "encontrado")),
      el("p", { class: "lead" }, "El enlace está incompleto o el sorteo se ha borrado. Pide a quien lo organizó que te lo vuelva a mandar.")));
  }
  const isOwner = d.ownerUid === store.uid;
  let claims = {};
  const roster = el("ul", { class: "roster" });
  const ownerBox = el("div");
  const meta = [d.budget && `Presupuesto: ${d.budget}`, d.date && `Intercambio: ${d.date}`].filter(Boolean);

  // zona de borrar del organizador (se conserva aunque el panel se repinte)
  const delBox = el("div");
  const delNormal = () => delBox.replaceChildren(el("button", { class: "danger sm", onclick: () => askDelete(delBox, delNormal, d, id, () => go(location.pathname)) }, "Borrar sorteo"));
  delNormal();

  show(
    el("header", { class: "hero" },
      el("div", { class: "eyebrow" }, d.title || "Amigo Invisible"),
      el("h1", {}, "¿Quién ", el("em", {}, "eres"), "?"),
      el("p", { class: "lead" }, "Toca tu nombre. Al entrar, tu nombre se bloquea y nadie más podrá abrirlo."),
      meta.length > 0 && el("div", { class: "meta" }, meta.map(m => el("span", { class: "pill" }, m)))),
    roster, ownerBox
  );

  const render = () => {
    roster.replaceChildren(...d.people.map((n, i) => {
      const c = claims[String(i)], mine = c && c.uid === store.uid, taken = c && !mine;
      return el("li", {}, el("button", {
        class: "person" + (taken ? " taken" : "") + (mine ? " mine" : ""), "aria-disabled": taken ? "true" : null,
        onclick: () => taken ? toast(`${n} ya ha entrado. Si eres tú, avisa a quien organiza.`) : mine ? screenGift(id, d, String(i)) : screenConfirm(id, d, String(i))
      },
        el("span", { class: "num" }, pad2(i + 1)), el("span", { class: "nm" }, n),
        mine ? el("small", {}, "✦ Eres tú") : taken ? el("small", {}, "Ya ha entrado") : el("small", {}, "Soy yo →")));
    }));
    if (isOwner) renderOwner();
  };

  const renderOwner = () => {
    const count = Object.keys(claims).length;
    ownerBox.replaceChildren(el("div", { class: "card" },
      el("div", { class: "owner-head" },
        progressRing(count, d.people.length),
        el("div", { class: "stack", style: "gap:4px" },
          el("div", { class: "mono" }, "Solo lo ves tú"),
          el("h2", {}, `Han entrado ${count} de ${d.people.length}`))),
      el("div", { class: "actions" },
        shareBtn(drawLink(id), "primary sm"),
        el("button", { class: "ghost sm", onclick: () => go(location.pathname) }, "Mis sorteos")),
      el("ul", { class: "list" }, d.people.map((n, i) => {
        const k = String(i), c = claims[k];
        const li = el("li", {}, el("span", { class: "who" }, el("span", { class: "num" }, pad2(i + 1)), n));
        if (!c) { li.append(el("span", { class: "status out" }, "Sin entrar")); return li; }
        const free = el("button", { class: "ghost sm" }, "Liberar");
        free.addEventListener("click", () => {
          li.replaceChildren(el("span", { class: "hint", style: "flex:1 1 200px" }, `¿Liberar a ${n}? Úsalo solo si ${n} no ha podido entrar o si otra persona entró por error.`),
            el("div", { class: "actions" },
              el("button", { class: "primary sm", onclick: async () => { try { await store.freeClaim(id, k); toast(`${n} liberado`); } catch (e) { toast("No se ha podido liberar"); } } }, "Liberar"),
              el("button", { class: "ghost sm", onclick: render }, "Cancelar")));
        });
        li.append(el("div", { class: "actions" }, el("span", { class: "status in" }, c.uid === store.uid ? "Eres tú" : "Ha entrado"), free));
        return li;
      })),
      el("div", { class: "divider" }),
      delBox
    ));
  };

  render();
  unsub = store.watchClaims(id, c => { claims = c; render(); });
}

function screenConfirm(id, d, key) {
  stopWatching();
  const name = d.people[Number(key)];
  const yes = el("button", { class: "primary big" }, "Sí, soy yo");
  const err = el("p", { class: "err", hidden: true });
  yes.addEventListener("click", async () => {
    yes.disabled = true; yes.textContent = "Entrando…";
    try { await store.claim(id, key); screenGift(id, d, key); }
    catch (e) {
      console.error(e);
      yes.disabled = false; yes.textContent = "Sí, soy yo";
      err.hidden = false;
      err.textContent = (e.code === "taken" || e.code === "permission-denied")
        ? `Alguien ya ha entrado como ${name}. Si eres tú, avisa a quien organiza para que lo libere.`
        : "No se ha podido entrar. Comprueba tu conexión y vuelve a intentarlo.";
    }
  });
  show(el("div", { class: "card center", style: "padding:40px 22px" },
    el("div", { class: "monogram", style: `--c:${colorFor(name)}` }, initials(name)),
    el("h1", {}, "¿Eres ", el("em", {}, name), "?"),
    el("p", { class: "lead" }, `Al confirmar, el nombre ${name} quedará bloqueado en este móvil u ordenador. Nadie más podrá abrirlo.`),
    err,
    el("div", { class: "actions" }, yes, el("button", { class: "ghost", onclick: () => screenDraw(id) }, "No, volver"))));
}

// ---------- el sobre lacrado y el rasca y gana ----------
async function screenGift(id, d, key) {
  stopWatching();
  const giver = d.people[Number(key)];
  // El nombre se pide en segundo plano: el sobre aparece al momento, sin pantalla de carga.
  let receiver = null;
  const secret = store.readSecret(id, key).then(r => (receiver = r), e => { console.error(e); return null; });

  const G = reduced ? null : window.gsap;          // sin GSAP o con movimiento reducido: directo a la tarjeta
  const E = envelope();
  const hint = el("p", { class: "mono" }, "Pulsa el sello de lacre para abrir tu sobre");
  const name = el("div", { class: "name", "aria-hidden": "true" });
  const foil = el("canvas", { role: "img", "aria-label": "Lámina dorada. Frótala para descubrir el nombre, o usa el botón Revelar de golpe." });
  const live = el("p", { class: "sr", "aria-live": "polite" });
  const ticket = el("div", { class: "ticket", hidden: true },
    el("span", { class: "mono" }, "Te ha tocado regalar a"),
    el("div", { class: "scratch" }, name, foil),
    el("span", { class: "mono" }, `Nº ${pad2(Number(key) + 1)} / ${pad2(d.people.length)} · Confidencial`));
  const skip = el("button", { class: "link", hidden: true }, "Revelar de golpe");
  const after = el("div", { class: "center stack", hidden: true },
    el("div", { class: "meta" }, d.budget && el("span", { class: "pill" }, `Presupuesto: ${d.budget}`), d.date && el("span", { class: "pill" }, `Intercambio: ${d.date}`)),
    el("p", { class: "hint" }, "Es secreto. Puedes volver a verlo desde este mismo móvil u ordenador."),
    el("div", { class: "actions" }, el("button", { class: "ghost", onclick: () => screenDraw(id) }, "Volver")));
  const stage = el("div", { class: "stage" },
    el("div", { class: "eyebrow" }, d.title || "Amigo Invisible"),
    el("h1", {}, "Hola, ", el("em", {}, giver)),
    hint, E.scene, ticket, skip, live, after);

  let state = "sealed", tl = null, card = null;   // sealed → opening → ticket → done

  const revealed = () => {
    if (state === "done") return; state = "done";
    name.removeAttribute("aria-hidden");
    live.textContent = `Te ha tocado regalar a ${receiver}`;
    hint.textContent = "Guárdalo en secreto";
    skip.hidden = true; after.hidden = false;
    document.documentElement.classList.remove("lock");
    if (!stage.isConnected) return;
    sfx.bell(); confetti(); navigator.vibrate?.(30);
  };

  const showTicket = () => {
    if (state === "ticket" || state === "done" || !stage.isConnected) return;
    state = "ticket";
    E.scene.hidden = true; ticket.hidden = false; skip.hidden = false;
    hint.textContent = "Frota la lámina dorada con el dedo";
    card = scratchCard(foil, { onDone: revealed, onScratch: () => sfx.scratch() });
    // Mientras se rasca, la pantalla queda fija (solo si todo cabe sin desplazarse).
    if (skip.getBoundingClientRect().bottom + scrollY <= innerHeight) { scrollTo(0, 0); document.documentElement.classList.add("lock"); }
    if (G) G.from(ticket, { y: 36, opacity: 0, rotation: -1.5, duration: .6, ease: "power3.out", clearProps: "all" });
  };
  skip.addEventListener("click", () => card && card.reveal());

  // Paso A: se rompe el lacre, se abre la solapa en 3D y sube la tarjeta.
  E.seal.addEventListener("click", async () => {
    if (state !== "sealed") return;
    state = "opening";
    E.seal.disabled = true;
    E.base.style.visibility = "hidden";
    navigator.vibrate?.([20, 35, 15]);
    sfx.crack();
    if (!receiver) { hint.textContent = "Un momento…"; await secret; if (!receiver || !stage.isConnected) return; }
    if (!G) return showTicket();
    hint.textContent = "Toca para saltar la animación";
    tl = G.timeline({ onComplete: showTicket })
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
  // Cualquier toque durante la apertura la termina al momento.
  stage.addEventListener("click", e => { if (state === "opening" && tl && !E.seal.contains(e.target)) tl.progress(1); });

  const screen = show(stage);
  screen.ready.then(() => secret).then(r => {
    if (!stage.isConnected) return;
    if (!r) return show(el("div", { class: "card" }, el("h2", {}, "No se puede abrir tu sobre"),
      el("p", { class: "lead" }, "Este nombre está bloqueado en otro móvil u ordenador, o el sorteo se ha borrado. Si eres tú, pide a quien organiza que lo libere y vuelve a entrar."),
      el("div", { class: "actions" }, el("button", { class: "ghost", onclick: () => screenDraw(id) }, "Volver"))));
    name.textContent = r;
    if (r.length > 14) name.classList.add("long");
  });
}

route();
