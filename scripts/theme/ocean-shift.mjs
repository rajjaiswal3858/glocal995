// One-off palette shift (run once per file: it is not idempotent):
// Neon Pink / Amplifier Blue on Stage Black (v8) -> Aqua #68CFEB, Ocean Blue #1F4B5D,
// Soft White #FAFAFA and Charcoal #1F1E19 on the same Stage Black #030405 ground (v9).
//
//   node scripts/theme/ocean-shift.mjs <file>...
//
// Rewrites every colour literal in the given text files (hex, %23hex in data URIs, rgb()/rgba(),
// bare "r, g, b" triplets inside rgba( or [ ]) by role:
//   neon pink (calls to action, highlights, hero light)      -> aqua
//   amplifier blue: solid (secondary buttons)                -> ocean blue
//                   translucent (hazes, edges, glows)        -> a lifted ocean blue that reads on black
//   pale blue light                                          -> pale aqua
//   cool whites                                              -> soft white
//   navy panels and cool greys                               -> charcoal and warm greys
//   stage black                                              -> unchanged
import fs from 'node:fs/promises';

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
  return [r + m, g + m, b + m].map(v => Math.round(clamp(v, 0, 1) * 255));
}

export const AQUA = [104, 207, 235];      // #68CFEB
export const OCEAN = [31, 75, 93];        // #1F4B5D
export const OCEAN_GLOW = [48, 120, 148]; // #307894: ocean blue lifted so translucent washes show on black
export const PALE_AQUA = [178, 232, 246]; // #B2E8F6
export const SOFT = [250, 250, 250];      // #FAFAFA
export const CHARCOAL = [31, 30, 25];     // #1F1E19

/** [r,g,b] 0-255 (+ alpha 0-1) -> [r,g,b] 0-255 */
export function shift([r, g, b], alpha = 1) {
  const hsl = rgbToHsl(r / 255, g / 255, b / 255);
  const { h, s, l } = hsl;
  if (s === 0) return l >= 0.94 && l < 1 ? SOFT.slice() : [r, g, b];
  if (l < 0.03) return [r, g, b];                                           // stage black stays
  if ((h >= 300 || h < 20) && s > 0.6) return AQUA.slice();                  // neon pink family
  if (h >= 195 && h <= 220 && s > 0.8 && l >= 0.4 && l <= 0.6)               // amplifier blue
    return alpha < 1 ? OCEAN_GLOW.slice() : OCEAN.slice();
  if (h >= 195 && h <= 220 && s > 0.6 && l > 0.6 && l < 0.9) return PALE_AQUA.slice();   // pale blue light
  if (h >= 190 && h <= 230) {                                               // cool neutrals
    if (l >= 0.85) return l >= 0.94 ? SOFT.slice() : hslToRgb(50, 0.04, l);   // -> soft white / pale grey
    if (l < 0.25) return hslToRgb(50, 0.1, l);                              // navy panels -> charcoal
    return hslToRgb(50, 0.05, l);                                           // greys -> warm greys
  }
  return [r, g, b];
}

const hex2 = n => n.toString(16).padStart(2, '0');
const same = (a, b) => a.every((v, i) => v === b[i]);

export function shiftText(text) {
  const hex = (hx, pre) => {
    const full = hx.length === 3 ? [...hx].map(c => c + c).join('') : hx;
    const rgb = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
    const a = full.length === 8 ? parseInt(full.slice(6), 16) / 255 : 1;
    const n = shift(rgb, a);
    if (same(n, rgb)) return pre + hx;
    let out = n.map(hex2).join('') + (full.length === 8 ? full.slice(6) : '');
    if (hx === hx.toUpperCase()) out = out.toUpperCase();
    return pre + out;
  };
  text = text.replace(/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![\w-])/g, (m, h) => hex(h, '#'));
  text = text.replace(/%23([0-9a-fA-F]{6})(?![0-9a-fA-F])/g, (m, h) => hex(h, '%23'));
  text = text.replace(/(rgba?\(\s*|\[\s*)(\d{1,3})(\s*,\s*)(\d{1,3})(\s*,\s*)(\d{1,3})(\s*,\s*([\d.]+))?/g,
    (m, p, r, s1, g, s2, b, tail, a) => {
      const n = shift([+r, +g, +b], a === undefined ? 1 : +a);
      return p + n[0] + s1 + n[1] + s2 + n[2] + (tail || '');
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
