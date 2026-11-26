// Constelaciones: cada libro es un grupo de estrellas en 3D; las redes, un asterismo aparte.
// Solo estructura de los libros (títulos de partes, número de palabras), nunca su contenido.
// Brillo con sprites aditivos y destello en cruz; color por temperatura de estrella, teñido por libro.
import * as THREE from "three";

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// generador determinista: el cielo es el mismo en cada visita
function rng(seed) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const EXTRACTOS = ["Taro", "Rhubarb", "Vanilla", "Blueberry", "Cinnamon", "Dragonfruit", "Cherry", "Mint"];
const PALABRAS = [20150, 14290, 14600, 8620, 23800, 12070];

export function buildCatalog(L, redes) {
  const r = rng(15);
  const groups = [];
  // Axiomas: tamaño por palabras; aristas: sociedad sale de poder y capital, realidad aplica los cuatro, futuro construye sobre realidad
  groups.push({
    id: "adusi", name: L.adusi, color: "#ff9a76", center: [-2.5, 0.9, -0.3],
    stars: L.axiomas.map((t, i) => ({ label: `${t} · ${new Intl.NumberFormat().format(PALABRAS[i])} ${L.palabras}`, size: 0.55 + (PALABRAS[i] / 23800) * 0.9 })),
    pos: [[-1.6, 1.2, 0.3], [0.2, 1.7, -0.4], [-0.6, 0.3, 0.6], [1.5, 0.6, 0.2], [0.4, -0.9, -0.2], [1.8, -1.6, 0.5]],
    edges: [[0, 2], [1, 2], [0, 4], [1, 4], [2, 4], [3, 4], [4, 5]],
  });
  // 100: de la raíz a la hoja, como una planta
  groups.push({
    id: "cien", name: L.cien, color: "#c8e07a", center: [2.7, 0.3, -0.6],
    stars: EXTRACTOS.map((n, i) => ({ label: `${n} Extract · ${L.partes[i]}`, size: 0.8 })),
    pos: [[0, -2.2, 0], [0.1, -1.3, 0.2], [0.9, 1.9, 0.1], [1.3, 0.6, -0.3], [-0.3, -0.5, 0.3], [-1.2, 0.2, -0.2], [1.6, 1.1, 0.4], [-1.0, 1.4, 0.2]],
    edges: [[0, 1], [1, 4], [4, 5], [4, 3], [3, 6], [3, 2], [5, 7]],
  });
  // Anhelo y Plétora queda fuera hasta que Remi decida publicarlo (2026-11-26)
  // redes: asterismo pequeño, abajo
  groups.push({
    id: "redes", name: L.redes, color: "#7fdcf0", center: [0.1, -2.6, 0.4], link: true,
    stars: redes.map((n) => ({ label: n.label, href: n.href, size: 1.0 })),
    pos: redes.map((_, i) => [(i - (redes.length - 1) / 2) * 0.95, Math.sin(i * 1.7) * 0.25, 0]),
    edges: redes.slice(1).map((_, i) => [i, i + 1]),
  });
  return groups;
}

const vs = `
attribute float aSize; attribute vec3 aColor; attribute float aPhase;
uniform float uTime; uniform float uScale; uniform float uHover;
varying vec3 vColor; varying float vTw;
void main(){
  vColor = aColor;
  vTw = 0.82 + 0.18 * sin(uTime * 1.3 + aPhase * 6.283);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale * vTw / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const fs = `
varying vec3 vColor; varying float vTw;
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  float core = exp(-r * r * 26.0);
  float halo = exp(-r * 4.2) * 0.55;
  float cross = (exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 2.6) + exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 2.6)) * 0.45;
  float a = (core + halo + cross) * vTw * smoothstep(1.0, 0.7, r);
  vec3 c = mix(vColor, vec3(0.97), core * 0.85);
  gl_FragColor = vec4(c * a, a);
}`;

export function mountSky(canvas, tooltip, { labels, redes }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true });
  } catch { return null; }
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  camera.position.set(0, 0, 13);
  const world = new THREE.Group();
  scene.add(world);

  const uniforms = { uTime: { value: 0 }, uScale: { value: 300 }, uHover: { value: -1 } };
  const mat = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });

  // fondo: estrellas tenues con colores de temperatura real (rojizas a blanco azulado)
  const temps = ["#ffcf9e", "#ffe4c4", "#fff4ea", "#eaf0ff", "#c8d8ff"].map((h) => new THREE.Color(h));
  const r = rng(7);
  {
    const n = 700, pos = [], col = [], size = [], ph = [];
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1, th = r() * Math.PI * 2, rad = 22 + r() * 30;
      pos.push(Math.sqrt(1 - u * u) * Math.cos(th) * rad, u * rad, Math.sqrt(1 - u * u) * Math.sin(th) * rad);
      const c = temps[Math.floor(r() * temps.length)];
      col.push(c.r, c.g, c.b); size.push(0.5 + r() * r() * 2.2); ph.push(r());
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aColor", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("aSize", new THREE.Float32BufferAttribute(size, 1));
    g.setAttribute("aPhase", new THREE.Float32BufferAttribute(ph, 1));
    world.add(new THREE.Points(g, mat));
  }

  // constelaciones
  const pickables = []; // { pos: Vector3 (local de world), label, href, group }
  let groups = [];
  const constel = new THREE.Group();
  world.add(constel);
  function build(L) {
    constel.clear();
    pickables.length = 0;
    groups = buildCatalog(L, redes);
    for (const g of groups) {
      const tint = new THREE.Color(g.color);
      const pos = [], col = [], size = [], ph = [];
      g.pos.forEach((p, i) => {
        const v = new THREE.Vector3(p[0] + g.center[0], p[1] + g.center[1], p[2] + g.center[2]);
        pos.push(v.x, v.y, v.z);
        const c = temps[i % temps.length].clone().lerp(tint, 0.6);
        col.push(c.r, c.g, c.b); size.push(g.stars[i].size * 3.2); ph.push(r());
        pickables.push({ pos: v, label: g.stars[i].label, href: g.stars[i].href, group: g.name });
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("aColor", new THREE.Float32BufferAttribute(col, 3));
      geo.setAttribute("aSize", new THREE.Float32BufferAttribute(size, 1));
      geo.setAttribute("aPhase", new THREE.Float32BufferAttribute(ph, 1));
      constel.add(new THREE.Points(geo, mat));
      const lp = [];
      for (const [a, b] of g.edges) lp.push(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2], pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]);
      const lg = new THREE.BufferGeometry();
      lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
      constel.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: tint, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending })));
    }
  }
  build(labels);

  // ---------- interacción: arrastrar con inercia ----------
  let rotY = 0.2, rotX = -0.08, velY = 0, velX = 0, dragging = false, lastX = 0, lastY = 0, moved = 0;
  canvas.addEventListener("pointerdown", (e) => {
    dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId); kick();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (dragging) {
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      moved += Math.abs(dx) + Math.abs(dy);
      velY = dx * 0.005; velX = dy * 0.003;
      rotY += velY; rotX = Math.max(-0.6, Math.min(0.6, rotX + velX));
      lastX = e.clientX; lastY = e.clientY;
    }
    hover(e); kick();
  });
  const end = (e) => {
    if (dragging && moved < 6 && hovered?.href) window.open(hovered.href, "_blank", "noopener");
    dragging = false;
  };
  canvas.addEventListener("pointerup", end);
  // teclado: flechas giran el cielo
  canvas.addEventListener("keydown", (e) => {
    const k = { ArrowLeft: [-0.04, 0], ArrowRight: [0.04, 0], ArrowUp: [0, -0.03], ArrowDown: [0, 0.03] }[e.key];
    if (!k) return;
    e.preventDefault();
    velY += k[0]; velX += k[1];
    kick();
  });
  canvas.addEventListener("pointercancel", () => (dragging = false));
  canvas.addEventListener("pointerleave", () => { hovered = null; tooltip.hidden = true; canvas.style.cursor = ""; });

  // selección por cercanía en pantalla (más fiable que el raycast de puntos)
  let hovered = null;
  const tmp = new THREE.Vector3();
  function hover(e) {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    let best = null, bd = 28;
    world.updateMatrixWorld();
    for (const p of pickables) {
      tmp.copy(p.pos).applyMatrix4(world.matrixWorld).project(camera);
      const sx = (tmp.x * 0.5 + 0.5) * rect.width, sy = (-tmp.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(sx - mx, sy - my);
      if (d < bd) { bd = d; best = { ...p, sx, sy }; }
    }
    hovered = best;
    if (best) {
      tooltip.hidden = false;
      tooltip.innerHTML = `<b></b><span></span>`;
      tooltip.querySelector("b").textContent = best.label;
      tooltip.querySelector("span").textContent = best.group;
      tooltip.style.transform = `translate(${Math.round(best.sx + 14)}px, ${Math.round(best.sy - 10)}px)`;
      canvas.style.cursor = best.href ? "pointer" : "default";
    } else { tooltip.hidden = true; canvas.style.cursor = "grab"; }
  }

  // ---------- bucle, solo en pantalla ----------
  let visible = false, running = false;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; kick(); }, { threshold: 0.05 }).observe(canvas);
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = w < 600 ? 19 : 13;
    camera.updateProjectionMatrix();
    uniforms.uScale.value = h * 0.9 * Math.min(devicePixelRatio || 1, 2) / 2;
    kick();
  }
  new ResizeObserver(resize).observe(canvas);
  function kick() {
    if (running || !visible || document.hidden) return;
    running = true;
    requestAnimationFrame(loop);
  }
  function loop(now) {
    const still = reduced();
    uniforms.uTime.value = still ? 0 : now / 1000;
    if (!dragging) {
      if (!still) rotY += 0.0009;
      rotY += velY; rotX = Math.max(-0.6, Math.min(0.6, rotX + velX));
      velY *= 0.94; velX *= 0.94;
    }
    world.rotation.set(rotX, rotY, 0);
    renderer.render(scene, camera);
    const keep = visible && !document.hidden && (!still || dragging || Math.abs(velY) + Math.abs(velX) > 1e-4);
    if (keep) requestAnimationFrame(loop); else running = false;
  }
  document.addEventListener("visibilitychange", kick);
  resize();
  return { relabel(L) { build(L); kick(); } };
}
