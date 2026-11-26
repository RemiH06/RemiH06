// El jardín: un solo canvas fijo detrás de la página con una orquídea a la vez.
// Cada flor entra como en Zootropo: primero el trazo (líneas que se dibujan), luego la
// tinta (la superficie se llena en el orden de `aDraw`, con el borde encendido) y al
// final el volumen (luz y un vaivén lento). Las escaneadas son del Smithsonian (CC0).
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { buildTibicinis } from "./tibicinis.js";

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const css = (n) => getComputedStyle(document.body).getPropertyValue(n).trim();
const ease = (t) => 1 - Math.pow(1 - t, 3);
const LINE_REST = 0.16;

function revealMaterial(base) {
  const m = base || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
  m.side = THREE.DoubleSide;
  m.userData.uReveal = { value: 0 };
  m.userData.uInk = { value: new THREE.Color("#ececec") };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uReveal = m.userData.uReveal;
    sh.uniforms.uInk = m.userData.uInk;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aDraw;\nvarying float vDraw;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvDraw = aDraw;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uReveal;\nuniform vec3 uInk;\nvarying float vDraw;")
      .replace("#include <clipping_planes_fragment>", "if (vDraw > uReveal) discard;\n#include <clipping_planes_fragment>")
      .replace("#include <dithering_fragment>",
        "#include <dithering_fragment>\nfloat rim = smoothstep(uReveal - 0.045, uReveal, vDraw) * step(uReveal, 0.999);\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uInk, rim);");
  };
  m.customProgramCacheKey = () => "reveal";
  return m;
}

// orden de dibujo por altura, con un poco de ruido para que no sea una línea recta
function drawOrderFromHeight(geometry) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const p = geometry.attributes.position, n = p.count, a = new Float32Array(n);
  const h = max.y - min.y || 1;
  for (let i = 0; i < n; i++) {
    const y = (p.getY(i) - min.y) / h;
    const r = Math.sin(p.getX(i) * 91.7 + p.getZ(i) * 47.3) * 0.5 + 0.5;
    a[i] = Math.min(1, y * 0.92 + r * 0.06);
  }
  geometry.setAttribute("aDraw", new THREE.BufferAttribute(a, 1));
}

// trazos de una malla escaneada: aristas marcadas, ordenadas de abajo hacia arriba
function sketchLines(geometry) {
  const edges = new THREE.EdgesGeometry(geometry, 32);
  const p = edges.attributes.position.array, segs = [];
  for (let i = 0; i < p.length; i += 6) segs.push([p[i + 1] + p[i + 4], i]);
  segs.sort((a, b) => a[0] - b[0]);
  const out = new Float32Array(p.length);
  segs.forEach(([, i], k) => out.set(p.subarray(i, i + 6), k * 6));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(out, 3));
  const line = new THREE.LineSegments(g);
  line.userData.count = segs.length * 2;
  return line;
}

export function mountGarden(canvas, { models }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0, 7);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x1a1a1a, 1.6);
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2.5, 3, 4);
  const rim = new THREE.DirectionalLight(0xffffff, 2.4); rim.position.set(-3, 1.5, -3);
  scene.add(hemi, key, rim);

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const cache = new Map(); // nombre -> Promise<{ root, mats, lines }>

  const lineMat = new THREE.LineBasicMaterial({ color: 0xececec, transparent: true, opacity: 0.9, depthWrite: false });

  function prepareObject(root, meshes, lines) {
    const mats = [];
    for (const m of meshes) { m.material = revealMaterial(m.material?.isMeshStandardMaterial ? m.material : null); mats.push(m.material); }
    for (const l of lines) { l.material = lineMat.clone(); l.geometry.setDrawRange(0, 0); }
    return { root, mats, lines };
  }

  function load(name) {
    if (cache.has(name)) return cache.get(name);
    let pr;
    if (name === "tibicinis") {
      const { group, meshes, lines } = buildTibicinis();
      // mismo alto que las escaneadas: 2.2 unidades, centrada
      const box = new THREE.Box3().setFromObject(group), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
      const s = 2.4 / Math.max(size.x, size.y);
      group.position.sub(c);
      const holder = new THREE.Group(); holder.add(group); holder.scale.setScalar(s);
      const obj = prepareObject(holder, meshes, lines);
      // pétalos carnosos: un poco de luz propia para que el revés no quede negro
      for (const m of obj.mats) { m.emissive = new THREE.Color("#3a1622"); m.roughness = 0.5; }
      pr = Promise.resolve(obj);
    } else {
      pr = loader.loadAsync(models[name]).then((gltf) => {
        const root = gltf.scene;
        // centrar y llevar a un alto común de 2.2 unidades
        const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
        const s = 2.2 / Math.max(size.x, size.y, size.z);
        const holder = new THREE.Group();
        root.position.sub(c);
        holder.add(root);
        holder.scale.setScalar(s);
        const meshes = [], lines = [];
        root.traverse((o) => { if (o.isMesh) meshes.push(o); });
        for (const m of meshes) {
          drawOrderFromHeight(m.geometry);
          const l = sketchLines(m.geometry);
          m.parent.add(l); l.position.copy(m.position); l.quaternion.copy(m.quaternion); l.scale.copy(m.scale);
          lines.push(l);
        }
        return prepareObject(holder, meshes, lines);
      });
    }
    cache.set(name, pr);
    return pr;
  }

  // ---------- coreografía ----------
  // Cada flor es una "planta" anclada a su sección: se mueve con ella al hacer scroll,
  // así nunca queda flotando fuera de lugar. Su avance p va de 0 a 2 (0-1 trazo, 1-2 tinta)
  // y se puede invertir a medio camino: un scroll rápido no hace cola.
  const plants = new Map(); // nombre -> { obj, stage, sway, section, lay, p, dir }
  const IN_LINES = 1 / 1.3, IN_FILL = 1 / 1.5, OUT = 2 / 0.45; // unidades de p por segundo
  let wanted = "none";

  function setProgress(obj, p) {
    const lines01 = ease(Math.min(Math.max(p, 0), 1)), fill01 = ease(Math.min(Math.max(p - 1, 0), 1));
    for (const l of obj.lines) {
      l.geometry.setDrawRange(0, Math.floor(l.userData.count * lines01));
      l.material.opacity = THREE.MathUtils.lerp(0.9, LINE_REST, fill01);
    }
    for (const m of obj.mats) m.userData.uReveal.value = fill01 <= 0 ? -1 : fill01;
  }

  function show(name, lay, section) {
    wanted = name || "none";
    for (const [n, pl] of plants) if (n !== wanted) pl.dir = -1; // las demás se borran
    if (wanted === "none") return kick();
    const pl = plants.get(wanted);
    if (pl) { pl.dir = 1; pl.section = section; pl.lay = lay; return kick(); }
    load(wanted).then((obj) => {
      if (wanted !== name || plants.has(name)) return;
      const stage = new THREE.Group(), sway = new THREE.Group();
      stage.add(sway); sway.add(obj.root); scene.add(stage);
      const plant = { obj, stage, sway, section, lay, p: reduced() ? 2 : 0, dir: 1 };
      plants.set(name, plant);
      setProgress(obj, plant.p);
      place(plant, true);
      tint();
    }).catch((e) => console.warn("orquídea no cargó", name, e));
  }

  // ---------- color del entorno ----------
  const ink = new THREE.Color(), acc = new THREE.Color(), acc2 = new THREE.Color();
  function tint() {
    acc.set(css("--acento") || "#ececec");
    acc2.set(css("--acento2") || "#ececec");
    ink.set(css("--tinta") || "#ececec");
    hemi.color.copy(acc).lerp(new THREE.Color(0xffffff), 0.55);
    rim.color.copy(acc2);
    for (const { obj } of plants.values()) {
      for (const l of obj.lines) l.material.color.copy(acc);
      for (const m of obj.mats) m.userData.uInk.value.copy(acc).lerp(ink, 0.35);
    }
    kick();
  }

  // ---------- encuadre: la flor sigue a su sección ----------
  let halfH = 1, halfW = 1, narrow = false;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    halfW = halfH * camera.aspect;
    narrow = w < 760;
    kick();
  }
  new ResizeObserver(resize).observe(canvas);

  function place(plant, snap = false) {
    const { section, lay } = plant;
    const vh = innerHeight;
    const r = section ? section.getBoundingClientRect() : { top: 0, height: vh };
    // en vertical la flor va en la parte de arriba de su sección; en horizontal, al centro y a un lado
    const anchorY = narrow ? r.top + vh * 0.27 : r.top + Math.min(r.height, vh) / 2;
    const y = -((anchorY - vh / 2) / vh) * 2 * halfH;
    const x = narrow ? 0 : (lay?.x ?? 0.26) * 2 * halfW;
    const fit = Math.min(halfH * (narrow ? 0.44 : 0.74), halfW * (narrow ? 0.8 : 0.44)) / 1.1;
    const sc = fit * (narrow ? 1 : lay?.s ?? 1);
    // vertical: pegada al scroll (sin retraso); horizontal y escala: con suavidad
    plant.stage.position.y = y;
    if (snap) { plant.stage.position.x = x; plant.stage.scale.setScalar(sc); return false; }
    plant.stage.position.x += (x - plant.stage.position.x) * 0.08;
    plant.stage.scale.setScalar(plant.stage.scale.x + (sc - plant.stage.scale.x) * 0.08);
    return Math.abs(x - plant.stage.position.x) + Math.abs(sc - plant.stage.scale.x) > 1e-3;
  }

  // ---------- cursor ----------
  const pointer = { x: 0, y: 0 }, look = { x: 0, y: 0 };
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = (e.clientY / innerHeight) * 2 - 1;
    kick();
  }, { passive: true });
  addEventListener("scroll", () => kick(), { passive: true });

  // ---------- bucle ----------
  let running = false, last = 0;
  function kick() {
    if (running || document.hidden) return;
    running = true; last = 0;
    requestAnimationFrame(loop);
  }
  function loop(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    const still = reduced();
    look.x += (pointer.x - look.x) * 0.05;
    look.y += (pointer.y - look.y) * 0.05;
    const tsec = now / 1000;
    let busy = false;
    for (const [name, pl] of plants) {
      if (still) pl.p = pl.dir > 0 ? 2 : 0;
      else if (pl.dir > 0 && pl.p < 2) pl.p = Math.min(2, pl.p + dt * (pl.p < 1 ? IN_LINES : IN_FILL));
      else if (pl.dir < 0) pl.p = Math.max(0, pl.p - dt * OUT);
      setProgress(pl.obj, pl.p);
      if (pl.dir < 0 && pl.p <= 0) { scene.remove(pl.stage); pl.sway.remove(pl.obj.root); plants.delete(name); continue; }
      if (place(pl)) busy = true;
      if ((pl.dir > 0 && pl.p < 2) || pl.dir < 0) busy = true;
      pl.sway.rotation.y = still ? 0 : look.x * 0.35 + Math.sin(tsec * 0.4) * 0.12;
      pl.sway.rotation.x = still ? 0 : look.y * 0.18 + Math.sin(tsec * 0.33) * 0.05;
      pl.sway.rotation.z = still ? 0 : Math.sin(tsec * 0.27) * 0.03;
    }
    renderer.render(scene, camera);
    const moving = busy || (!still && plants.size) || Math.abs(pointer.x - look.x) > 1e-3;
    if (moving && !document.hidden) requestAnimationFrame(loop);
    else running = false;
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) kick(); });

  resize();
  return {
    show,
    preload(name) { if (name && name !== "none") load(name).catch(() => {}); },
    tint,
  };
}
