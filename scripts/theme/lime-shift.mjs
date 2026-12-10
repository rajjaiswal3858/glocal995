// One-off palette shift (run once per file: it is not idempotent): Limed Ash / Tech Black (v4) -> Lime / Black (v5).
//
//   node scripts/theme/lime-shift.mjs <file>...
//
// Rewrites every colour literal in the given text files (hex, rgb()/rgba(), bare "r, g, b"
// triplets inside rgba( or [ ]) so the olive accent family becomes a vivid lime and the
// green-tinted neutrals become a neutral black / off-white. Lightness order is kept, so each
// colour keeps its role (deep accent, button, light accent, pale tint, paper, ink).
import fs from 'node:fs/promises';

const HUE = 83;   // #A3E635 lime

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return { h: 0, s: 0, l, c: 0 };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l, c: d };
}
function hslToRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}
// old accent lightness -> new: deep olive .27 -> .30, limed ash .42 -> .55, light ash .62 -> .72,
// mist .87 -> .90
const LMAP = [[0, 0], [0.2, 0.2], [0.27, 0.3], [0.42, 0.55], [0.62, 0.72], [0.87, 0.9], [1, 1]];
function mapL(l) {
  for (let i = 1; i < LMAP.length; i++) {
    const [a, b] = LMAP[i - 1], [c, d] = LMAP[i];
    if (l <= c) return b + (d - b) * (l - a) / (c - a);
  }
  return l;
}

/** [r,g,b] 0-255 -> [r,g,b] 0-255 */
export function shift([r, g, b]) {
  const hsl = rgbToHsl(r / 255, g / 255, b / 255);
  if (hsl.s === 0) return [r, g, b];
  if (hsl.h > 340 || hsl.h < 15) return [r, g, b];          // reds (errors, brand marks) stay
  let out;
  if (hsl.l < 0.2 || hsl.c < 0.04) {
    // neutral: same lightness, the faintest lime cast
    out = hslToRgb(HUE, Math.min(hsl.s, hsl.l < 0.2 ? 0.1 : 0.15), hsl.l);
  } else {
    const s = clamp((hsl.c - 0.03) / 0.04, 0, 1) * 0.82;
    out = hslToRgb(HUE, Math.max(s, 0.3), mapL(hsl.l));
  }
  return out.map(v => Math.round(clamp(v, 0, 1) * 255));
}

const hex2 = n => n.toString(16).padStart(2, '0');

export function shiftText(text) {
  // #rgb, #rrggbb, #rrggbbaa (keeps case)
  text = text.replace(/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![\w-])/g, (m, h) => {
    const full = h.length === 3 ? [...h].map(c => c + c).join('') : h;
    const [r, g, b] = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
    const n = shift([r, g, b]);
    if (n.every((v, i) => v === [r, g, b][i])) return m;
    let out = n.map(hex2).join('') + (full.length === 8 ? full.slice(6) : '');
    if (h === h.toUpperCase()) out = out.toUpperCase();
    return '#' + out;
  });
  // URL-encoded hex inside SVG data URIs (%23rrggbb)
  text = text.replace(/%23([0-9a-fA-F]{6})(?![0-9a-fA-F])/g, (m, h) => '%23' + shiftText('#' + h).slice(1));
  // rgb(r, g, b ...) / rgba(r, g, b, ...) / [r, g, b]
  text = text.replace(/(rgba?\(\s*|\[\s*)(\d{1,3})(\s*,\s*)(\d{1,3})(\s*,\s*)(\d{1,3})/g, (m, a, r, s1, g, s2, b) => {
    const n = shift([+r, +g, +b]);
    return a + n[0] + s1 + n[1] + s2 + n[2];
  });
  return text;
}

if (process.argv.length > 2) {
  for (const f of process.argv.slice(2)) {
    const t = await fs.readFile(f, 'utf8');
    const o = shiftText(t);
    if (o !== t) { await fs.writeFile(f, o); console.log('shifted', f); }
  }
}
