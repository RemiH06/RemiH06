// Color determinista de un texto, como la huella de Sulfur (6.Sulfur/src/Sulfur/Fingerprint.hs):
// SHA-256 del texto en NFC; bytes 0-1 dan el matiz, 2 la luminosidad y 3 el croma en OKLCH.
// Aquí la luminosidad se sube a `minL` para que el color se lea sobre negro (contraste > 9:1).

function toLinear(L, C, H) {
  const h = (H * Math.PI) / 180, a = C * Math.cos(h), b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
const inGamut = (L, C, H) => toLinear(L, C, H).every((v) => v >= -1e-4 && v <= 1 + 1e-4);

function fitChroma(L, C, H) {
  if (inGamut(L, C, H)) return C;
  let lo = 0, hi = C;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(L, mid, H)) lo = mid; else hi = mid;
  }
  return lo;
}

const enc = (v) => {
  v = Math.min(Math.max(v, 0), 1);
  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
};

export function oklchHex(L, C, H) {
  return "#" + toLinear(L, fitChroma(L, C, H), H)
    .map((v) => Math.round(enc(v) * 255).toString(16).padStart(2, "0")).join("");
}

export async function sulfur(text, minL = 0.78) {
  const data = new TextEncoder().encode(text.normalize("NFC"));
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  const H = ((d[0] * 256 + d[1]) / 65536) * 360;
  const L = Math.max(0.45 + (d[2] / 255) * 0.4, minL);
  const C = 0.05 + (d[3] / 255) * 0.15;
  return oklchHex(L, C, H);
}
