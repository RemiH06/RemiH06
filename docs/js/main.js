// remlam.dev: idioma, entornos por sección, títulos con epiciclos, retrato, datos y constelaciones.
// Sin JavaScript la página se lee completa en español; todo lo de aquí es encima.
import { T, LANGS, SKY_LABELS } from "./i18n.js";
import { mountGlyph } from "./epicycles.js";
import { sulfur } from "./sulfur.js";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const MODELS = Object.fromEntries(
  ["prosthechea", "vanda", "phalaenopsis", "phragmipedium", "angraecum"].map((n) => [n, `./models/${n}.glb`]),
);
const REDES = [
  { label: "GitHub", href: "https://github.com/RemiH06" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/lambda-remiel-heredia-perez-aa04ab240" },
  { label: "Instagram", href: "https://www.instagram.com/remi_heredia/" },
  { label: "remi.hexagon@gmail.com", href: "mailto:remi.hexagon@gmail.com" },
];
const SW_JSON = "https://remih06.github.io/Portfolio/json/sw.json";

let lang = "es", garden = null, sky = null, swData = null;

// ---------- idioma ----------
function pickLang() {
  const saved = localStorage.getItem("lang");
  if (saved && T[saved]) return saved;
  const nav = (navigator.language || "es").slice(0, 2);
  return T[nav] ? nav : "es";
}

function applyLang(l) {
  lang = l;
  const t = T[l];
  document.documentElement.lang = LANGS[l].html;
  document.title = t["meta.title"];
  $('meta[name="description"]').content = t["meta.desc"];
  for (const el of $$("[data-i18n]")) if (t[el.dataset.i18n] != null) el.textContent = t[el.dataset.i18n];
  for (const el of $$("[data-i18n-aria]")) {
    if (t[el.dataset.i18nAria] == null) continue;
    const nombre = el.closest(".proyecto")?.dataset.nombre; // "Ficha en Lambda's Vault · Mapo"
    el.setAttribute("aria-label", nombre ? `${t[el.dataset.i18nAria]} · ${nombre}` : t[el.dataset.i18nAria]);
  }
  for (const el of $$("[data-i18n-alt]")) if (t[el.dataset.i18nAlt] != null) el.alt = t[el.dataset.i18nAlt];
  for (const b of $$("[data-lang]")) b.setAttribute("aria-pressed", String(b.dataset.lang === l));
  sky?.relabel(SKY_LABELS[l]);
  renderStats();
}

for (const b of $$("[data-lang]")) {
  b.addEventListener("click", () => {
    localStorage.setItem("lang", b.dataset.lang);
    applyLang(b.dataset.lang);
  });
}

// ---------- títulos dibujados con epiciclos ----------
async function mountGlyphs() {
  const glyphs = await fetch("./data/titles.json").then((r) => r.json());
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target._glyph?.play(); io.unobserve(e.target); }
  }, { threshold: 0.6 });
  for (const c of $$("canvas[data-glifo]")) {
    const g = glyphs[c.dataset.glifo];
    if (!g) continue;
    c._glyph = mountGlyph(c, g, { duration: c.classList.contains("glifo-grande") ? 3200 : 2200 });
    io.observe(c);
  }
  // al cambiar de entorno el brillo toma el acento nuevo
  new MutationObserver(() => setTimeout(() => $$("canvas[data-glifo]").forEach((c) => c._glyph?.redraw()), 1150))
    .observe(document.body, { attributes: true, attributeFilter: ["data-env"] });
}

// ---------- entornos: cada sección cambia color y orquídea ----------
function watchSections() {
  const sections = $$(".seccion[data-env]");
  const order = sections.map((s) => s.dataset.flor);
  let active = null;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const s = e.target;
      if (s === active) continue;
      active = s;
      document.body.dataset.env = s.dataset.env;
      const lado = s.dataset.lado === "izq" ? -0.26 : 0.26;
      garden?.show(s.dataset.flor, { x: lado, s: Number(s.dataset.escala || 1) }, s);
      setTimeout(() => garden?.tint(), 1150);
      const next = order[sections.indexOf(s) + 1];
      garden?.preload(next);
    }
  }, { rootMargin: "-45% 0px -45% 0px" });
  sections.forEach((s) => io.observe(s));
}

// ---------- retrato: trazo, tinta y la foto debajo del cursor ----------
async function mountPortrait() {
  const fig = $("#retrato"), lienzo = $(".retrato-lienzo", fig);
  const svgText = await fetch("./img/retrato.svg").then((r) => r.text());
  lienzo.insertAdjacentHTML("afterbegin", svgText);
  const paths = $$("path", lienzo);
  // orden de dibujo: de arriba hacia abajo, con un poco de desorden
  paths.forEach((p, i) => {
    const y = p.getBBox?.().y ?? 0;
    p.style.setProperty("--d", `${((y / 1050) * 1.6 + (i % 7) * 0.03).toFixed(2)}s`);
  });
  if (!reduced()) {
    fig.classList.add("preparado");
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      fig.classList.add("dibujando");
      io.disconnect();
      setTimeout(() => fig.classList.remove("preparado", "dibujando"), 4600);
    }, { threshold: 0.35 });
    io.observe(fig);
  }
  const move = (e) => {
    const r = lienzo.getBoundingClientRect();
    lienzo.style.setProperty("--mx", `${e.clientX - r.left}px`);
    lienzo.style.setProperty("--my", `${e.clientY - r.top}px`);
    fig.classList.add("revelando");
  };
  lienzo.addEventListener("pointermove", move);
  lienzo.addEventListener("pointerdown", move);
  lienzo.addEventListener("pointerleave", () => fig.classList.remove("revelando"));
  lienzo.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") fig.classList.remove("revelando"); });
}

// ---------- datos en vivo desde Lambda's Vault ----------
async function loadStats() {
  try {
    const r = await fetch(SW_JSON, { cache: "no-cache" });
    if (!r.ok) throw new Error(r.status);
    swData = await r.json();
    await Promise.all(swData.map(async (p) => (p._color = await sulfur(p.nombre))));
    renderStats();
  } catch (e) {
    console.info("sin datos en vivo; se quedan las cifras del HTML", e);
  }
}

function renderStats() {
  if (!swData) return;
  const nf = new Intl.NumberFormat(LANGS[lang].html);
  const lineas = swData.reduce((s, p) => s + (p.metricas?.lineas || 0), 0);
  const dias = swData.reduce((s, p) => s + (p.metricas?.dias || 0), 0);
  $('[data-cifra="proyectos"]').textContent = nf.format(swData.length);
  $('[data-cifra="lineas"]').textContent = nf.format(lineas);
  $('[data-cifra="dias"]').textContent = nf.format(dias);

  const svg = $("#barras");
  const list = [...swData].filter((p) => p.metricas?.lineas).sort((a, b) => b.metricas.lineas - a.metricas.lineas);
  const W = 600, H = 92, gap = 3, bw = (W - gap * (list.length - 1)) / list.length;
  const hi = Math.log10(list[0].metricas.lineas), lo = Math.log10(list[list.length - 1].metricas.lineas);
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-label", T[lang]["datos.cap"]);
  svg.innerHTML = list.map((p, i) => {
    const h = 6 + ((Math.log10(p.metricas.lineas) - lo) / (hi - lo || 1)) * (H - 8);
    const name = String(p.nombre).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
    const fill = /^#[0-9a-f]{6}$/i.test(p._color) ? p._color : "#8c8c8c";
    return `<rect x="${(i * (bw + gap)).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${fill}"><title>${name} · ${nf.format(p.metricas.lineas)}</title></rect>`;
  }).join("");
  svg.closest("figure").hidden = false;
}

// ---------- proyectos: cada nombre con su color de Sulfur ----------
async function paintProjects() {
  for (const li of $$(".proyecto")) {
    const c = await sulfur(li.dataset.nombre);
    li.style.setProperty("--pc", c);
    const on = () => { document.body.style.setProperty("--acento", c); garden?.tint(); };
    const off = () => { document.body.style.removeProperty("--acento"); setTimeout(() => garden?.tint(), 50); };
    li.addEventListener("pointerenter", on);
    li.addEventListener("pointerleave", off);
    li.addEventListener("focusin", on);
    li.addEventListener("focusout", off);
  }
}

// ---------- arranque ----------
applyLang(pickLang());
mountGlyphs().catch((e) => console.warn("títulos", e));
mountPortrait().catch((e) => console.warn("retrato", e));
paintProjects();
loadStats();

import("./garden.js").then(({ mountGarden }) => {
  garden = mountGarden($("#jardin"), { models: MODELS });
  if (!garden) document.body.classList.add("sin3d");
  watchSections();
}).catch((e) => { console.warn("jardín", e); document.body.classList.add("sin3d"); watchSections(); });

const cielo = $("#cielo");
new IntersectionObserver(([e], io) => {
  if (!e.isIntersecting) return;
  io.disconnect();
  import("./sky.js").then(({ mountSky }) => {
    sky = mountSky(cielo, $("#estrella"), { labels: SKY_LABELS[lang], redes: REDES });
  }).catch((err) => console.warn("cielo", err));
}, { rootMargin: "200px" }).observe(cielo);
