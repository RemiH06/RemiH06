// Myrmecophila tibicinis hecha con código, a partir de fotos de la especie:
// un racimo colgante sobre un tallo verde; cada flor con cinco tépalos angostos,
// rizados en espiral (rosa con el centro rojo salmón) y un labelo en trompeta,
// blanco con la garganta amarillenta, que se abre en un holán magenta.
// Cada pieza lleva colores por vértice y `aDraw` (0 a 1): el orden en que se pinta.
import * as THREE from "three";

const C = (h) => new THREE.Color(h);
const mix = (a, b, t) => a.clone().lerp(b, Math.min(Math.max(t, 0), 1));
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

const TEPAL_BASE = C("#fbe6ec"), TEPAL_PINK = C("#f3a3bf"), TEPAL_SALMON = C("#e8553f"), TEPAL_EDGE = C("#fbd3df");
const LIP_WHITE = C("#fdf6f4"), LIP_THROAT = C("#f1e3a2"), LIP_MAGENTA = C("#d3157b"), LIP_DEEP = C("#a80d62");
const STALK = C("#7fae4a"), PEDICEL = C("#e9efd6");

// rejilla paramétrica (u a lo largo, v a lo ancho) con color y orden de dibujo
function grid(segU, segV, fn, order) {
  const pos = [], col = [], draw = [], idx = [];
  for (let i = 0; i <= segU; i++) for (let j = 0; j <= segV; j++) {
    const u = i / segU, v = (j / segV) * 2 - 1;
    const { p, c } = fn(u, v);
    pos.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b);
    draw.push(order[0] + (order[1] - order[0]) * (u * 0.9 + Math.abs(v) * 0.1));
  }
  const row = segV + 1;
  for (let i = 0; i < segU; i++) for (let j = 0; j < segV; j++) {
    const a = i * row + j, b = a + row;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aDraw", new THREE.Float32BufferAttribute(draw, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  const P = (i, j) => { const k = (i * row + j) * 3; return new THREE.Vector3(pos[k], pos[k + 1], pos[k + 2]); };
  return { geometry: g, P };
}

// tépalo: angosto, el margen rizado como sacacorchos y torcido sobre su eje
function tepal(len, seed, order) {
  const segU = 90, segV = 12;
  const twist = 0.5 + (seed % 1) * 0.5;
  const { geometry, P } = grid(segU, segV, (u, v) => {
    const w = len * (0.07 + 0.1 * Math.sin(Math.PI * Math.pow(u, 0.7)) + 0.02 * u);
    const edge = Math.pow(Math.abs(v), 1.3);
    const wave = Math.sin(u * 8 * Math.PI + seed * 3 + Math.sign(v) * 1.2);
    let x = v * w;
    let z = 0.22 * len * u * u + 0.045 * len * edge * wave * smooth(0.05, 0.25, u);
    // el margen se enrolla hacia adentro en cada cresta
    // rizo: el borde se enrolla sobre sí mismo en cada cresta (círculo, no zigzag)
    const roll = edge * Math.pow(Math.max(0, wave), 1.5) * smooth(0.1, 0.3, u);
    x += Math.sign(v) * 0.075 * len * edge * wave * smooth(0.08, 0.3, u); // festón: el borde entra y sale en el plano
    z += 0.07 * len * roll; // y en cada cresta se levanta y se enrolla
    const a = twist * u, y = u * len;
    const p = new THREE.Vector3(x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a));
    let c = mix(TEPAL_BASE, TEPAL_PINK, smooth(0, 0.35, u));
    c = mix(c, TEPAL_SALMON, (1 - Math.abs(v)) * 0.85 * smooth(0.15, 0.5, u) * (0.75 + 0.25 * wave));
    c = mix(c, TEPAL_EDGE, edge * 0.55);
    return { p, c };
  }, order);
  const outline = [];
  for (let i = 0; i <= segU; i++) outline.push(P(i, 0));
  for (let i = segU; i >= 0; i--) outline.push(P(i, segV));
  return { geometry, lines: [outline] };
}

// labelo: trompeta que envuelve la columna y se abre en un holán
function lip(len, order) {
  const segU = 80, segV = 48, wrap = Math.PI * 0.86;
  const { geometry, P } = grid(segU, segV, (u, v) => {
    const th = v * wrap;
    const flare = smooth(0.45, 1, u);
    let r = len * (0.1 + 0.05 * u + 0.48 * Math.pow(flare, 1.4));
    r += len * 0.085 * Math.sin(th * 9 + u * 5) * Math.pow(flare, 1.5); // holán del borde
    const x = r * Math.sin(th);
    const z = r * Math.cos(th) * 0.9 + len * 0.22 * flare * flare; // la boca se abre al frente
    const p = new THREE.Vector3(x, -u * len * 0.8, z - len * 0.1);
    const keel = Math.max(0, 1 - Math.abs(v) * 3.2); // la quilla blanca entra en el magenta como pluma
    let c = mix(LIP_WHITE, LIP_THROAT, (1 - smooth(0, 0.35, u)) * 0.7 * (1 - Math.abs(v)));
    const mag = smooth(0.5, 0.95, u) * (1 - keel * 0.75 * (1 - smooth(0.85, 1, u)));
    c = mix(c, LIP_MAGENTA, mag);
    c = mix(c, LIP_DEEP, smooth(0.9, 1, u) * 0.5);
    return { p, c };
  }, order);
  const rim = [], side1 = [], side2 = [];
  for (let j = 0; j <= segV; j++) rim.push(P(segU, j));
  for (let i = 0; i <= segU; i++) { side1.push(P(i, 0)); side2.push(P(i, segV)); }
  return { geometry, lines: [rim, side1, side2] };
}

function tube(points, radius, color, order, segs = 40) {
  const curve = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, segs, radius, 8, false);
  const n = g.attributes.position.count, cc = [], dd = [];
  for (let i = 0; i < n; i++) {
    const t = Math.floor(i / 9) / segs;
    const c = color.clone().multiplyScalar(0.9 + 0.1 * Math.sin(t * 20));
    cc.push(c.r, c.g, c.b);
    dd.push(order[0] + (order[1] - order[0]) * t);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(cc, 3));
  g.setAttribute("aDraw", new THREE.Float32BufferAttribute(dd, 1));
  return { geometry: g, line: curve.getPoints(segs) };
}

// una flor mirando a +Z, con el labelo colgando hacia -Y
function flower(o0, o1, seed) {
  const group = new THREE.Group(), meshes = [], lines = [];
  const span = o1 - o0, at = (a, b) => [o0 + span * a, o0 + span * b];
  const spec = [
    { ang: 90, tilt: 0.5, len: 1.0, o: at(0.0, 0.16) },
    { ang: 205, tilt: 0.35, len: 0.95, o: at(0.16, 0.32) },
    { ang: 335, tilt: 0.35, len: 0.95, o: at(0.32, 0.48) },
    { ang: 150, tilt: 0.45, len: 0.92, o: at(0.48, 0.62) },
    { ang: 30, tilt: 0.45, len: 0.92, o: at(0.62, 0.76) },
  ];
  spec.forEach((s, k) => {
    const t = tepal(s.len, seed + k * 0.37, s.o);
    const holder = new THREE.Group();
    holder.rotation.z = THREE.MathUtils.degToRad(s.ang - 90);
    holder.rotation.x = s.tilt;
    const m = new THREE.Mesh(t.geometry);
    holder.add(m); meshes.push(m);
    for (const pts of t.lines) holder.add(lineOf(pts, lines));
    group.add(holder);
  });
  const l = lip(0.95, at(0.76, 1));
  const lh = new THREE.Group();
  lh.rotation.x = -0.25;
  const lm = new THREE.Mesh(l.geometry);
  lh.add(lm); meshes.push(lm);
  for (const pts of l.lines) lh.add(lineOf(pts, lines));
  group.add(lh);
  return { group, meshes, lines };
}

function lineOf(pts, list) {
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts));
  line.userData.count = pts.length;
  list.push(line);
  return line;
}

/** Racimo colgante de cinco flores. Devuelve { group, meshes, lines }, alto ~2.4. */
export function buildTibicinis() {
  const group = new THREE.Group(), meshes = [], lines = [];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // tallo principal que baja y se curva
  const stalkPts = [V(-0.15, 1.5, -0.4), V(-0.05, 0.9, -0.3), V(0.05, 0.3, -0.25), V(0.0, -0.3, -0.2)];
  const st = tube(stalkPts, 0.035, STALK, [0, 0.08]);
  const sm = new THREE.Mesh(st.geometry);
  group.add(sm); meshes.push(sm); group.add(lineOf(st.line, lines));

  // [punto del tallo, posición de la flor, giro, escala]
  const flowers = [
    { from: V(-0.08, 1.05, -0.3), at: V(-0.85, 0.75, 0.05), rot: [0.25, 0.55, 0.35], s: 0.5 },
    { from: V(0.0, 0.75, -0.28), at: V(0.85, 0.55, 0.1), rot: [0.2, -0.5, -0.3], s: 0.5 },
    { from: V(0.04, 0.35, -0.25), at: V(-0.55, -0.15, 0.3), rot: [0.15, 0.35, 0.18], s: 0.55 },
    { from: V(0.03, 0.1, -0.23), at: V(0.6, -0.3, 0.25), rot: [0.1, -0.3, -0.15], s: 0.52 },
    { from: V(0.0, -0.28, -0.2), at: V(0.02, -0.95, 0.4), rot: [0.05, 0.05, 0.0], s: 0.6 },
  ];
  const n = flowers.length, start = 0.1, each = (1 - start) / n;
  flowers.forEach((f, k) => {
    const o0 = start + k * each;
    // pedicelo: de blanco verdoso, sale del tallo hacia la flor
    const mid = f.from.clone().lerp(f.at, 0.5).add(V(0, 0.12, 0));
    const pd = tube([f.from, mid, f.at.clone().add(V(0, 0.18 * f.s * 2, -0.08))], 0.018, PEDICEL, [o0, o0 + each * 0.15], 24);
    const pm = new THREE.Mesh(pd.geometry);
    group.add(pm); meshes.push(pm); group.add(lineOf(pd.line, lines));

    const fl = flower(o0 + each * 0.15, o0 + each, k * 1.37 + 0.2);
    fl.group.position.copy(f.at);
    fl.group.rotation.set(...f.rot);
    fl.group.scale.setScalar(f.s);
    group.add(fl.group);
    meshes.push(...fl.meshes); lines.push(...fl.lines);
  });
  group.position.y = 0.05;
  return { group, meshes, lines };
}
