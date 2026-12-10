// One-off palette shift (run once per file: it is not idempotent):
// Pink / Blush / Plum (v7) -> Stage Black #030405, Neon Pink #FF007F, Amplifier Blue #0096FF (v8).
//
//   node scripts/theme/neon-shift.mjs <file>...
//
// Rewrites every colour literal in the given text files (hex, %23hex in data URIs, rgb()/rgba(),
// bare "r, g, b" triplets inside rgba( or [ ]) by role:
//   pink #EFCAD0 family (buttons, accents, glows)        -> neon pink
//   blush #FFF1F3 family (headlines, bright highlights)  -> white
//   light plum (stars, muted accents)                    -> amplifier blue
//   plum #3F2537: translucent (hazes, glows)             -> amplifier blue
//                 solid (panels, chips)                  -> deep navy
//   plum-tinted blacks and greys                         -> stage black / cool greys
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

export const PINK = [255, 0, 127];     // #FF007F neon pink
export const BLUE = [0, 150, 255];     // #0096FF amplifier blue
export const BLACK = [3, 4, 5];        // #030405 stage black
const COOL = 212;                      // hue of the cool neutrals (greys, navy)

/** [r,g,b] 0-255 (+ alpha 0-1) -> [r,g,b] 0-255 */
export function shift([r, g, b], alpha = 1) {
  const hsl = rgbToHsl(r / 255, g / 255, b / 255);
  if (hsl.s === 0) return [r, g, b];
  const { h, s, l } = hsl;
  const warm = h >= 280 || h < 20;                      // the pink / plum family
  if (!warm) return [r, g, b];
  if (l >= 0.92) return hslToRgb(COOL, 0.3, Math.max(l, 0.96));          // blush -> white
  if (s >= 0.3 && l >= 0.6) return PINK.slice();                        // pink family -> neon pink
  if (l >= 0.4 && s >= 0.15) return BLUE.slice();                        // light plum -> blue
  if (l >= 0.75) return hslToRgb(COOL, 0.15, l);                         // pale tints -> cool white
  if (s >= 0.2 && l >= 0.15) return alpha < 0.95 ? BLUE.slice()          // plum glow -> blue
    : hslToRgb(COOL, 0.6, 0.13);                                         // plum panel -> deep navy
  if (l < 0.12) return l < 0.07 ? BLACK.slice() : hslToRgb(COOL, 0.25, l - 0.03);   // blacks
  return hslToRgb(COOL, Math.min(0.3, s + 0.1), l);                      // greys -> cool greys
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
