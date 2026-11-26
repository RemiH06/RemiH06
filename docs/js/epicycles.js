// Títulos dibujados a mano que se vuelven a dibujar con epiciclos, como en Zootropo.
// Los trazos salen de `zootropo vectorizar --modo linea` (eje central de cada pincelada).
// Cada trazo abierto se recorre de ida y vuelta para cerrarlo, se le saca la DFT y
// la cadena de círculos dibuja solo la ida.

const M = 160; // puntos por trazo (ida); con la vuelta, 2M coeficientes

function resample(pts, n) {
  const seg = [0];
  for (let i = 1; i < pts.length; i++) seg.push(seg[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = seg[seg.length - 1] || 1, out = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const d = (k / (n - 1)) * total;
    while (j < seg.length - 2 && seg[j + 1] < d) j++;
    const t = (d - seg[j]) / (seg[j + 1] - seg[j] || 1);
    out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t]);
  }
  return out;
}

function dft(z) {
  const N = z.length, X = [];
  for (let k = 0; k < N; k++) {
    let re = 0, im = 0;
    for (let n = 0; n < N; n++) {
      const a = (-2 * Math.PI * k * n) / N;
      re += z[n][0] * Math.cos(a) - z[n][1] * Math.sin(a);
      im += z[n][0] * Math.sin(a) + z[n][1] * Math.cos(a);
    }
    re /= N; im /= N;
    const freq = k <= N / 2 ? k : k - N;
    X.push({ freq, amp: Math.hypot(re, im), phase: Math.atan2(im, re) });
  }
  return X.sort((a, b) => b.amp - a.amp);
}

function prepare(glyph) {
  return glyph.s.map((flat) => {
    const pts = [];
    for (let i = 0; i < flat.length; i += 2) pts.push([flat[i] / glyph.w - 0.5, flat[i + 1] / glyph.w - 0.5]);
    const fwd = resample(pts, M);
    const loop = fwd.concat(fwd.slice(1, -1).reverse());
    const len = pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
    return { coefs: dft(loop), N: loop.length, len, done: fwd };
  });
}

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const css = (n) => getComputedStyle(document.body).getPropertyValue(n).trim();

/** Dibuja `glyph` en `canvas`. Devuelve { play, finish } */
export function mountGlyph(canvas, glyph, { duration = 2600, circles = 48 } = {}) {
  const strokes = prepare(glyph);
  const total = strokes.reduce((s, k) => s + k.len, 0);
  const ctx = canvas.getContext("2d");
  let size = 0, raf = 0, start = 0, state = "idle";

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    size = canvas.clientWidth;
    canvas.width = canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (state === "done") drawFinal();
  }

  function style() {
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(2, size * 0.032);
    ctx.strokeStyle = css("--tinta") || "#ececec";
    ctx.shadowColor = css("--acento") || "#ececec";
    ctx.shadowBlur = size * 0.06;
  }

  function path(pts, upto = pts.length) {
    ctx.beginPath();
    for (let i = 0; i < upto; i++) {
      const x = (pts[i][0] * 0.9 + 0.5) * size, y = (pts[i][1] * 0.9 + 0.5) * size;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
  }

  function drawFinal() {
    ctx.clearRect(0, 0, size, size);
    style();
    strokes.forEach((s) => path(s.done));
  }

  function frame(now) {
    const p = Math.min((now - start) / duration, 1);
    ctx.clearRect(0, 0, size, size);
    let acc = 0;
    for (const s of strokes) {
      const a = acc / total, b = (acc + s.len) / total;
      acc += s.len;
      if (p >= b) { style(); path(s.done); continue; }
      if (p <= a) break;
      const q = (p - a) / (b - a); // avance dentro del trazo (solo la ida)
      style();
      path(s.done, Math.max(1, Math.floor(q * M)));
      // cadena de círculos en el punto actual
      const t = (q * (M - 1)) / s.N;
      let x = 0, y = 0;
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1;
      ctx.strokeStyle = css("--epiciclo") || "rgba(236,236,236,.28)";
      const shown = Math.min(circles, s.coefs.length);
      for (let i = 0; i < s.coefs.length; i++) {
        const c = s.coefs[i], ang = 2 * Math.PI * c.freq * t + c.phase;
        const nx = x + c.amp * Math.cos(ang), ny = y + c.amp * Math.sin(ang);
        if (i < shown && c.amp * size > 0.6) {
          const cx = (x * 0.9 + 0.5) * size, cy = (y * 0.9 + 0.5) * size;
          ctx.beginPath(); ctx.arc(cx, cy, c.amp * 0.9 * size, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo((nx * 0.9 + 0.5) * size, (ny * 0.9 + 0.5) * size); ctx.stroke();
        }
        x = nx; y = ny;
      }
      ctx.restore();
      break;
    }
    if (p < 1) raf = requestAnimationFrame(frame);
    else { state = "done"; drawFinal(); }
  }

  resize();
  new ResizeObserver(resize).observe(canvas);

  return {
    play() {
      if (state !== "idle") return;
      if (reduced()) { state = "done"; drawFinal(); return; }
      state = "playing"; start = performance.now(); raf = requestAnimationFrame(frame);
    },
    redraw() { if (state === "done") drawFinal(); },
    finish() { cancelAnimationFrame(raf); state = "done"; drawFinal(); },
  };
}
