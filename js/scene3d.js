// Sobre lacrado en 3D (Three.js). Este archivo solo se carga al llegar a la pantalla del sobre;
// si falla o el móvil no puede con él, app.js usa el sobre 2D de effects.js.
//
// El sobre está tumbado sobre la "mesa" (plano XZ) y la cámara lo mira desde arriba, algo
// inclinada. Unidades: el sobre mide 3 × 2.
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";

export function createEnvelope3D(host, { sfx = {}, dark = false } = {}) {
  const G = window.gsap;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });   // lanza un error si no hay WebGL
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 40);
  const camDir = new THREE.Vector3(0, .88, .47).normalize();
  const view = { tz: 0, span: 1.2, hw: 1.62 };  // a dónde mira la cámara y cuánto alto/ancho debe caber
  const target = new THREE.Vector3();
  function frame() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(view.hw / (t * camera.aspect), view.span / t);
    target.set(0, 0, view.tz);
    camera.position.copy(target).addScaledVector(camDir, dist); camera.lookAt(target);
  }

  // luz cálida lateral + relleno suave
  const hemi = new THREE.HemisphereLight(0xffffff, 0xf0e9db, 1.6); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff5e8, 1.75); sun.position.set(-3.2, 6, 2.4); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 5; sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 16 });
  scene.add(sun);

  // la mesa solo recoge sombras: se ve el papel de la página
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: .2 }));
  desk.rotation.x = -Math.PI / 2; desk.receiveShadow = true; scene.add(desk);

  const tex = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const paper = hex => new THREE.MeshStandardMaterial({ color: hex, roughness: .93 });
  const ink = op => new THREE.LineBasicMaterial({ color: 0x162821, transparent: true, opacity: op });
  const flat = g => { g.rotateX(-Math.PI / 2); return g; };       // de plano XY a tumbado (y → −z)
  const shape = pts => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); return s; };
  const line = (pts, op, y) => new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(([x, z]) => new THREE.Vector3(x, y, -z))), ink(op));

  const env3 = new THREE.Group(); scene.add(env3);

  // dorso + forro verde con motas doradas
  const back = new THREE.Mesh(new THREE.BoxGeometry(3, .03, 2), paper(0xEFE7D6)); back.position.y = .015; back.castShadow = back.receiveShadow = true; env3.add(back);
  const dots = tex(256, 256, (x, w) => { x.fillStyle = "#1F3A30"; x.fillRect(0, 0, w, w); x.fillStyle = "rgba(196,154,78,.75)"; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.beginPath(); x.arc(32 + i * 64, 32 + j * 64, 5, 0, 7); x.fill(); } });
  dots.wrapS = dots.wrapT = THREE.RepeatWrapping; dots.repeat.set(5, 3.4);
  const lining = new THREE.Mesh(flat(new THREE.PlaneGeometry(2.96, 1.96)), new THREE.MeshStandardMaterial({ map: dots, roughness: .85 })); lining.position.y = .032; lining.receiveShadow = true; env3.add(lining);

  // la tarjeta que sale del sobre
  const letterTex = tex(1024, 664, (x, w, h) => { x.fillStyle = "#FBF8F1"; x.fillRect(0, 0, w, h); x.strokeStyle = "rgba(22,40,33,.22)"; x.lineWidth = 2; x.strokeRect(26, 26, w - 52, h - 52); });
  const letter = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.75), new THREE.MeshStandardMaterial({ map: letterTex, roughness: .9, side: THREE.DoubleSide }));
  letter.rotation.x = -Math.PI / 2; letter.position.set(0, .04, 0); letter.castShadow = letter.receiveShadow = true; env3.add(letter);

  // bolsillo delantero (con la "V") y sus dobleces
  const front = new THREE.Mesh(flat(new THREE.ShapeGeometry(shape([[-1.5, -1], [1.5, -1], [1.5, 1], [0, -.05], [-1.5, 1]]))), paper(0xF4EDDF));
  front.position.y = .05; front.receiveShadow = true; env3.add(front);
  env3.add(line([[-1.5, 1], [0, -.05], [1.5, 1], [1.5, -1], [-1.5, -1], [-1.5, 1]], .3, .052));
  env3.add(line([[-1.5, -1], [-.4, .23]], .16, .052), line([[1.5, -1], [.4, .23]], .16, .052));

  // solapa con bisagra en el borde superior; por fuera papel, por dentro forro
  const pivot = new THREE.Group(); pivot.position.set(0, .06, -1); env3.add(pivot);
  const flapGeo = flat(new THREE.ShapeGeometry(shape([[-1.5, 0], [0, -1.2], [1.5, 0]])));
  { const p = flapGeo.attributes.position, uv = flapGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 3 + .5, p.getZ(i) / 2); }
  const flapOut = new THREE.Mesh(flapGeo, paper(0xFBF8F1)); flapOut.castShadow = flapOut.receiveShadow = true;
  const flapIn = new THREE.Mesh(flapGeo, new THREE.MeshStandardMaterial({ map: dots, roughness: .85, side: THREE.BackSide }));
  pivot.add(flapOut, flapIn, line([[-1.5, 0], [0, -1.2], [1.5, 0]], .3, .002));

  // ----- sello de lacre -----
  const sealPos = new THREE.Vector3(0, .066, .2);
  const prof = [[0, .055], [.2, .055], [.23, .06], [.26, .084], [.3, .095], [.35, .086], [.4, .052], [.43, .016], [.42, 0], [0, 0]].map(([r, y]) => new THREE.Vector2(r, y));
  // borde irregular, como cera derramada: depende solo del ángulo, así el sello entero y sus trozos coinciden
  const wobble = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); if (r > .3) { const a = Math.atan2(z, x), k = 1 + (r - .3) / .13 * (.075 * Math.sin(3 * a + 1) + .05 * Math.sin(5 * a + .4) + .03 * Math.sin(9 * a)); p.setX(i, x * k); p.setZ(i, z * k); } } g.computeVertexNormals(); return g; };
  const waxMat = new THREE.MeshPhysicalMaterial({ color: 0x8F1D27, roughness: .36, clearcoat: .75, clearcoatRoughness: .28 });
  const breakMat = new THREE.MeshStandardMaterial({ color: 0x6E141D, roughness: .85, side: THREE.DoubleSide });   // cara rota, mate
  const monoTex = tex(256, 256, (x, w) => { x.clearRect(0, 0, w, w); x.fillStyle = "#4d0a11"; x.font = "italic 800 150px Georgia, serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("AI", w / 2, w / 2 + 8); });
  const monoMat = new THREE.MeshStandardMaterial({ map: monoTex, transparent: true, roughness: .5, depthWrite: false });
  const mono = (t0, len) => { const m = new THREE.Mesh(flat(new THREE.CircleGeometry(.19, 40, t0, len)), monoMat); m.position.y = .0562; return m; };

  const seal = new THREE.Group(); seal.position.copy(sealPos); env3.add(seal);
  { const w = new THREE.Mesh(wobble(new THREE.LatheGeometry(prof, 80)), waxMat); w.castShadow = true; seal.add(w, mono(0, Math.PI * 2)); }
  const hitArea = new THREE.Mesh(flat(new THREE.CircleGeometry(.75, 24)), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  hitArea.position.copy(sealPos); hitArea.position.y = .12; env3.add(hitArea);   // zona de toque generosa para el dedo

  // tres trozos macizos: cada uno es una cuña del mismo perfil, con sus dos caras de rotura
  const deg = THREE.MathUtils.degToRad;
  const capShape = new THREE.Shape(prof);
  const cap = phi => { const g = new THREE.ShapeGeometry(capShape), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const r = p.getX(i), y = p.getY(i); p.setXYZ(i, r * Math.sin(phi), y, r * Math.cos(phi)); } return new THREE.Mesh(wobble(g), breakMat); };
  const frags = [[-62, 58, [.06, .32]], [58, 182, [1.02, .5]], [182, 298, [-1.0, .42]]].map(([a, b, to]) => {
    const A = deg(a), B = deg(b), M = (A + B) / 2;
    const c = new THREE.Vector3(.24 * Math.sin(M), 0, .24 * Math.cos(M));         // centro del trozo: gira sobre sí mismo
    const inner = new THREE.Group(); inner.position.copy(c).negate();
    const w = new THREE.Mesh(wobble(new THREE.LatheGeometry(prof, 28, A, B - A)), waxMat); w.castShadow = true;
    inner.add(w, cap(A), cap(B), mono(A - Math.PI / 2, B - A));
    const g = new THREE.Group(); g.add(inner); g.visible = false; g.position.copy(sealPos).add(c); env3.add(g);
    return { g, to };
  });

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const render = () => renderer.render(scene, camera);
  const ro = new ResizeObserver(() => { frame(); render(); }); ro.observe(host);

  let tl = null, idle = null, opened = false, dead = false;

  function setTheme(isDark) {                     // de noche: menos luz ambiente y una lámpara más cálida
    hemi.intensity = isDark ? 1.15 : 1.6;
    sun.intensity = isDark ? 2.2 : 1.75; sun.color.set(isDark ? 0xffe2b8 : 0xfff5e8);
    desk.material.opacity = isDark ? .55 : .2;
    if (!dead) render();
  }

  // ¿El toque ha caído sobre el sello?
  function hit(e) {
    const r = host.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObject(hitArea).length > 0;
  }

  // Rompe el sello, abre la solapa y saca la tarjeta. Devuelve una promesa que se cumple al terminar.
  function open() {
    if (opened) return Promise.resolve();
    opened = true;
    if (idle) idle.kill();
    return new Promise(resolve => {
      tl = G.timeline({ onComplete: resolve });
      // 1 · el lacre cede y salta en tres trozos que caen sobre el sobre
      tl.to(seal.scale, { x: .94, y: .8, z: .94, duration: .08 })
        .add(() => { seal.visible = false; frags.forEach(f => (f.g.visible = true)); });
      frags.forEach((f, i) => {
        const x = f.g.position.x + f.to[0], z = f.g.position.z + f.to[1];
        const onEnv = Math.abs(x) < 1.3 && Math.abs(z) < .85, rest = onEnv ? .056 : .002;
        const at = .08 + i * .02, d = .62 + i * .05, spin = (i % 2 ? -1 : 1);
        tl.to(f.g.position, { x, z, duration: d, ease: "power2.out" }, at)
          .to(f.g.position, { y: .55 + i * .08, duration: d * .42, ease: "power2.out" }, at)
          .to(f.g.position, { y: rest, duration: d * .58, ease: "bounce.out" }, at + d * .42)
          .to(f.g.rotation, { x: spin * Math.PI * 2, y: spin * (1.1 + i * .5), duration: d * .9, ease: "power1.out" }, at)
          .add(() => sfx.tap && sfx.tap(), at + d * .62);
      });
      // 2 · la solapa gira sobre su bisagra y acaba apoyada en la mesa; la cámara acompaña
      tl.to(pivot.rotation, { x: -Math.PI, duration: 1.15, ease: "power2.inOut", onStart: () => sfx.paper && sfx.paper() }, .5)
        .to(pivot.position, { y: .012, duration: .45, ease: "power2.in" }, 1.2)
        .to(view, { tz: -.62, span: 1.85, hw: 1.8, duration: 1.15, ease: "power2.inOut", onUpdate: frame }, .5);
      // 3 · la tarjeta sale por arriba (por debajo del bolsillo y por encima de la solapa)…
      tl.to(letter.position, { z: -1.32, duration: .8, ease: "power3.out", onStart: () => sfx.paper && sfx.paper() }, 1.7);
      // 4 · …se levanta y se pone de cara a la cámara
      const q0 = new THREE.Quaternion(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), k = { t: 0 };
      tl.add(() => { q0.copy(letter.quaternion); p0.copy(letter.position); }, 2.55)
        .to(k, { t: 1, duration: .95, ease: "power2.inOut", onUpdate() {
          const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
          const fit = (2.7 / 2 / .86) / (tan * camera.aspect);                   // distancia a la que la tarjeta llena el ancho
          p1.copy(camera.position).addScaledVector(camDir, -fit);
          letter.position.lerpVectors(p0, p1, k.t);
          letter.quaternion.slerpQuaternions(q0, camera.quaternion, k.t);
        } }, 2.55)
        .to(host, { opacity: 0, duration: .3, ease: "power1.in" }, 3.35);
    });
  }

  // Libera la memoria de la tarjeta gráfica al salir de la pantalla.
  function dispose() {
    if (dead) return; dead = true;
    if (tl) tl.kill(); if (idle) idle.kill();
    G.ticker.remove(render); ro.disconnect();
    scene.traverse(o => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) { if (m.map) m.map.dispose(); m.dispose(); } });
    renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) {}
    renderer.domElement.remove();
  }

  setTheme(dark);
  frame();
  idle = G.to(seal.scale, { x: 1.045, y: 1.045, z: 1.045, duration: 1.3, yoyo: true, repeat: -1, ease: "sine.inOut" });
  G.ticker.add(render);
  render();
  return { hit, open, setTheme, dispose };
}
