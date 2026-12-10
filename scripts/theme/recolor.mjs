// Glocal AI theme: a build-time colour remap applied to everything in dist/, with Day and Night
// palettes switchable at runtime.
//
// The imported pages hard-code their palette in thousands of places (page CSS, inline styles,
// CSS strings inside scripts), so instead of overriding selectors one by one we rewrite each
// colour according to the role it plays where it is used. Every colour is mapped twice, once per
// mode; when the two differ the colour is replaced by a custom property (var(--gxN)) whose Day and
// Night values live in /styles/glocal-palette.css, switched by <html data-theme="day|night">.
//
// v9 "Ocean" palette: Aqua #68CFEB, Ocean Blue #1F4B5D, Soft White #FAFAFA and Charcoal #1F1E19 on
// a Stage Black #030405 ground. The site is locked to Night; Day values are generated but not shown.
//
//   Night  dark surfaces -> stage black, light surfaces -> charcoal panels, buttons -> aqua with
//          charcoal text, pale tints -> an ocean-blue wash, hairlines -> ocean-blue lines, glows ->
//          aqua; neutral text -> soft white, muted text -> warm grey, accent text -> aqua
//
// Only colour values change; no selector, property or layout value is touched.
import fs from 'node:fs/promises';
import path from 'node:path';

const INK = '#1F1E19';          // text placed on solid aqua surfaces (charcoal)
const SKIP = /(^|[\\/])(theme\.css|theme\.js|glocal-palette\.css|gx-intro\.css)$/;

// ---------------------------------------------------------------- colour maths
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return { h: 0, s: 0, l, c: 0 };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return { h, s, l, c: d };
}

function hslToRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}

function parse(tok) {
  const t = tok.toLowerCase();
  if (t === 'white') return { r: 1, g: 1, b: 1, a: 1, hex: true };
  if (t === 'black') return { r: 0, g: 0, b: 0, a: 1, hex: true };
  if (t[0] === '#') {
    let h = t.slice(1);
    if (h.length <= 4) h = [...h].map(c => c + c).join('');
    const n = i => parseInt(h.slice(i, i + 2), 16) / 255;
    return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) : 1, hex: true };
  }
  const parts = t.slice(t.indexOf('(') + 1, -1).split(/[\s,/]+/).filter(Boolean);
  const ch = v => (v.endsWith('%') ? parseFloat(v) / 100 : parseFloat(v) / 255);
  const al = v => (v === undefined ? 1 : v.endsWith('%') ? parseFloat(v) / 100 : parseFloat(v));
  return { r: ch(parts[0]), g: ch(parts[1]), b: ch(parts[2]), a: al(parts[3]), hex: false };
}

function format([r, g, b], a, asHex) {
  const to = v => Math.round(clamp(v, 0, 1) * 255);
  if (a >= 0.999 && asHex) return '#' + [r, g, b].map(v => to(v).toString(16).padStart(2, '0')).join('');
  return `rgba(${to(r)}, ${to(g)}, ${to(b)}, ${+a.toFixed(3)})`;
}

const isRed = ({ h, s, c }) => c > 0.25 && s > 0.45 && (h < 12 || h > 340);   // errors keep their red
const isAccent = ({ c, l }) => c >= 0.12 && l > 0.18;

// Hue / saturation families (lightness is derived from each original colour)
// v9 palette: Aqua #68CFEB, Ocean Blue #1F4B5D, Soft White #FAFAFA, Charcoal #1F1E19, black #030405.
// (The helper names below keep their v3 roles: sage = the accent, cream = the paper, ...)
const H = {
  sage: 193,       // #68CFEB aqua (buttons, accents, glows); dark calls -> ocean-blue washes
  sageLight: 193,  // #68CFEB aqua (accent text)
  blush: 0,        // #FAFAFA soft white (bright accent text)
  cream: 50,       // soft white body text (a hint of charcoal's warmth)
  ink: 210,        // #030405 stage black: near-blacks and greys
};

/**
 * Map one colour for a role in one mode. Returns { value, lime } where lime = a solid sage
 * surface (the flag keeps its historical name) whose text must switch to INK.
 */
function mapMode(p, hsl, role, mode) {
  return mode === 'night' ? mapNight(p, hsl, role) : mapDay(p, hsl, role);
}

const tools = p => {
  const out = (h, s, L, a = p.a, hex = p.hex) => format(hslToRgb(h, s, clamp(L, 0, 1)), a, hex);
  return {
    out,
    R: v => ({ value: v, lime: false }),
    // light calls -> pink #EFCAD0 (hsl 351 .55); dark calls (L < .3) -> plum #3F2537 (hsl 318 .26)
    sage: (L, s = 0.1, a, hex) => L < 0.3 ? out(197, 0.5, L, a, hex) : out(H.sage, 0.78, 0.67, a, hex),
    sageLt: (L, s = 0.12, a, hex) => out(H.sageLight, 0.78, 0.67, a, hex),
    blush: (L, s = 0.14, a, hex) => out(H.blush, 0, 0.98, a, hex),
    cream: (L, s = 0.16, a, hex) => out(H.cream, Math.min(s, 0.06), L, a, hex),
    // near-neutral: darks lean to tech black's green, lights to limed ash's olive
    grey: (L, s = 0.03, a, hex) => out(L < 0.2 ? H.ink : H.sage, Math.min(1, s * (L < 0.2 ? 2 : 1.4)), L, a, hex),
  };
};

// Day: a cream page. Neutral surfaces become cream (raised panels lighter than the page, dark
// sections a deeper cream), neutral text becomes near-black ink, scrims become cream veils;
// buttons -> sage with black text, pale accent panels -> blush, dark accent panels -> light sage,
// accent text -> deep sage.
function mapDay(p, hsl, role) {
  const { l } = hsl;
  const { R, sage, sageLt, blush, cream, grey } = tools(p);
  const accent = isAccent(hsl);

  if (role === 'shadow') {
    if (accent) return R(sage(0.3, 0.2, p.a * 0.3, false));
    return R(grey(0.1, 0.05, p.a * 0.35, false));
  }

  if (!accent && p.a < 0.9 && role !== 'text' && role !== 'var') {
    if (role === 'bg' || role === 'grad') {
      if (l < 0.5 || p.a >= 0.5) return R(cream(0.925, 0.16, p.a, false));      // scrim -> bone veil
      return R(grey(0.2, 0.06, Math.min(1, p.a * 0.75), false));                  // faint highlight -> faint ink tint
    }
    if (role === 'border' && l >= 0.5) return R(grey(0.2, 0.06, Math.min(1, p.a * 1.3), false));
    return R(p.orig);
  }

  switch (role) {
    case 'grad': {
      if (!accent) return mapDay(p, hsl, 'bg');
      if (l > 0.8) return R(blush(0.8));
      if (l < 0.4) return R(sageLt(0.8 - l * 0.1));
      const a = p.a >= 0.85 ? p.a : p.a * 0.3;
      return R(sage(0.22, 0.1, a, false));
    }
    case 'bg': {
      if (accent && l > 0.8) return R(blush(0.8));
      if (accent && l < 0.42) return R(sageLt(0.78 - l * 0.1));
      if (accent) return { value: sage(0.19 + (l - 0.5) * 0.04), lime: p.a >= 0.85 };
      if (l < 0.5) return R(cream(0.8 + Math.min(l, 0.2) * 0.2, 0.25));        // dark sections -> deeper vanilla
      return R(cream(Math.min(0.89, 0.845 + (l - 0.5) * 0.05), 0.25));          // page -> cream vanilla
    }
    case 'border': {
      if (accent) return R(sage(clamp(0.28 + (l - 0.45) * 0.2, 0.22, 0.38), 0.1));
      if (l < 0.5) return R(grey(0.76 - l * 0.15, 0.05));
      return R(grey(0.78 + (l - 0.86) * 0.5, 0.05));
    }
    default: { // text
      if (accent && l < 0.4) return R(sage(0.2, 0.12));
      if (accent) return R(sage(0.26, 0.12));
      if (l < 0.45) return R(grey(0.07 + l * 0.4, 0.05));
      if (l < 0.6) return R(grey(0.4, 0.04));
      return R(grey(0.08 + (1 - l) * 0.95, 0.05));
    }
  }
}

// Night: the black base. Dark surfaces -> black, light surfaces -> raised near-black panels,
// buttons -> sage with black text, pale accent panels -> a dark blush wash; neutral text -> cream,
// accent text -> light sage (blush for the palest accents).
function mapNight(p, hsl, role) {
  const { l } = hsl;
  const { R, sage, sageLt, blush, cream, grey, out } = tools(p);
  // the structure colours: light -> warm grey (muted text), mid -> ocean-blue lines (borders),
  // dark -> charcoal panels (cards)
  const plum = (L, a, hex) => L >= 0.6 ? out(50, 0.05, L, a, hex) : L >= 0.19 ? out(197, 0.5, L * 0.95, a, hex) : out(50, 0.1, L * 0.95, a, hex);
  const accent = isAccent(hsl);

  if (role === 'shadow') {
    if (accent) return R(sage(0.8, 0.2, p.a * 0.4, false));
    return R(grey(Math.min(l, 0.02), 0, Math.min(1, p.a * 0.95), false));
  }

  // Translucent neutral overlays: dark ones keep working on black; light veils become dark
  // veils and dark hairlines faint light ones.
  if (!accent && p.a < 0.9 && role !== 'text' && role !== 'var') {
    if ((role === 'bg' || role === 'grad') && l < 0.3 && hsl.c > 0.02) return R(grey(0.05 + l * 0.2, 0.05));
    if ((role === 'bg' || role === 'grad') && l >= 0.5 && p.a >= 0.5) return R(plum(0.12 + (l - 0.5) * 0.1, p.a, false));
    if (role === 'border' && l < 0.5) return R(plum(0.45, p.a * 0.9, false));
    return R(p.orig);
  }

  switch (role) {
    case 'grad': {
      if (!accent) return mapNight(p, hsl, 'bg');
      if (l > 0.8) return R(plum(0.196));
      if (l < 0.4) return R(grey(0.06 + l * 0.2, 0.05));
      const a = p.a >= 0.85 ? p.a : p.a * 0.3;
      return R(sage(0.865, 0.1, a, false));
    }
    case 'bg': {
      if (accent && l > 0.8) return R(plum(0.196));                              // pale tints -> plum panels
      if (accent && l < 0.25) return R(plum(0.1 + l * 0.2));
      if (accent && l < 0.42) return R(plum(0.196));
      if (accent) return { value: sage(0.865 + (l - 0.5) * 0.02), lime: p.a >= 0.85 };
      if (l >= 0.5) return R(plum(0.115 + (l - 0.5) * 0.06));                 // light cards -> plum cards
      if (l >= 0.25) return R(plum(0.08 + (l - 0.25) * 0.12));               // mid greys -> deep plum
      return R(grey(0.016 + l * 0.3, 0.05));                                    // dark sections -> stage black
    }
    case 'border': {
      if (accent) return R(sage(0.72, 0.1));
      if (l >= 0.5) return R(plum(l > 0.97 ? 0.36 : 0.22 + (l - 0.5) * 0.12));  // hairlines -> plum
      return R(plum(0.2 + l * 0.2));
    }
    default: { // text
      if (accent && p.a < 0.9) return R(cream(0.9, 0.1, p.a, false));            // muted accent copy -> cool white
      if (accent && l > 0.8) return R(blush(0.97));
      if (accent && l < 0.4) return R(sageLt(0.865));
      if (accent) return R(sageLt(0.865));
      if (l < 0.2) return R(blush(0.97));                                       // headings -> white
      if (l < 0.45) return R(cream(0.92 - l * 0.3, 0.16));
      if (l < 0.6) return R(plum(0.72));                                        // muted text -> light plum
      return R(cream(0.6 + (l - 0.6) * 0.8, 0.08));
    }
  }
}

// Logos forced white for dark grounds (filter: brightness(0) invert(1)) follow the mode: white at
// night, near-black slate by day (--gx-logo-invert is set in theme.css).
const LOGO_RE = /brightness\(0\)(\s*)invert\(1\)/g;
const LOGO_TO = 'brightness(0)$1invert(var(--gx-logo-invert, 1))';

// Day/Night value pairs -> custom properties. Reset for every build.
let pairs = new Map();
function pairVar(day, night) {
  const k = day + '|' + night;
  let n = pairs.get(k);
  if (n === undefined) { n = pairs.size.toString(36); pairs.set(k, n); }
  return `var(--gx${n})`;
}

/** Day and Night values for one colour and role: { day, night, lime }. */
export function mapBoth(tok, role) {
  const p = parse(tok);
  if ([p.r, p.g, p.b, p.a].some(Number.isNaN)) return { day: tok, night: tok, lime: false };
  const hsl = rgbToHsl(p.r, p.g, p.b);
  if (p.a === 0 || isRed(hsl)) return { day: tok, night: tok, lime: false };
  p.orig = tok;
  const d = mapMode(p, hsl, role, 'day'), n = mapMode(p, hsl, role, 'night');
  return { day: d.value, night: n.value, lime: d.lime };
}

/**
 * Map one colour for a role. Returns { value, lime }. The value is a literal when Day and Night
 * agree, otherwise a var(--gxN) reference into the generated palette.
 */
export function mapColor(tok, role) {
  const m = mapBoth(tok, role);
  return { value: m.day === m.night ? m.day : pairVar(m.day, m.night), lime: m.lime };
}

// A JS expression that picks the Day or Night value when the script runs (canvas colours cannot
// resolve var()). Animated canvases redraw every frame, so they follow a mode switch live.
const NIGHT_EXPR = `document.documentElement.getAttribute('data-theme')==='night'`;
const modeExpr = (day, night) => `(${NIGHT_EXPR}?${JSON.stringify(night)}:${JSON.stringify(day)})`;

// ---------------------------------------------------------------- CSS rewriting
const COLOR_RE = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])|rgba?\(\s*[\d.]+%?\s*[,\s]\s*[\d.]+%?\s*[,\s]\s*[\d.]+%?\s*(?:[,/]\s*[\d.]+%?\s*)?\)|(?<![\w-])(?:white|black)(?![\w-])/gi;
const COLORISH_PROP = /^(--|color|background|border|outline|fill|stroke|box-shadow|text-shadow|caret|accent|stop-color|column-rule|text-decoration|-webkit-text)/i;
const VAR_RE = /var\(\s*(--[\w-]+)\s*((?:,(?:[^()]|\([^()]*\))*)?)\)/g;

function roleOf(prop) {
  const p = prop.toLowerCase();
  if (p.startsWith('--')) {
    if (/background|bg/.test(p)) return 'bg';
    if (/border|outline|divider|rule/.test(p)) return 'border';
    if (/shadow|glow/.test(p)) return 'shadow';
    return 'var';
  }
  if (p.startsWith('background')) return 'bg';
  if (/^(border|outline|column-rule)/.test(p)) return 'border';
  if (/shadow|^filter$/.test(p)) return 'shadow';
  return 'text';
}

const SKIP_PROPS = /^(content|font|src|grid|transition|animation|will-change|mask|clip-path|counter|quotes)/i;

function mapValue(value, role, prop) {
  let lime = false;
  if (role === 'bg' && /gradient\(/i.test(value)) role = 'grad';
  const keywordsOk = COLORISH_PROP.test(prop);
  const out = value.replace(COLOR_RE, (m, off, s) => {
    if (/^[a-z]/i.test(m) && !keywordsOk) return m;
    if (s.slice(Math.max(0, off - 4), off) === 'url(') return m;
    const r = mapColor(m, role);
    if (r.lime) lime = true;
    return r.value;
  });
  return { out, lime };
}

/** State gathered across files: custom properties that hold colours. */
export function createTheme() {
  const colorVars = new Set();   // --x defined with a colour (role 'var')
  const limeVars = new Set();    // --x whose background alias is solid lime
  const aliases = new Map();     // --x defined as var(--y) (resolved once collection is done)
  const ALIAS_RE = /^\s*var\(\s*(--[\w-]+)\s*\)\s*$/;
  let resolved = false;
  function resolveAliases() {
    if (resolved) return;
    resolved = true;
    for (let changed = true; changed;) {
      changed = false;
      for (const [a, t] of aliases) if (!colorVars.has(a) && colorVars.has(t)) {
        colorVars.add(a); if (limeVars.has(t)) limeVars.add(a); changed = true;
      }
    }
  }

  const DECL_RE = /(^|[{;\s"'])(--[\w-]+|-?[a-zA-Z][\w-]*)(\s*:\s*)([^;{}"']+?)(?=\s*(?:!important\s*)?[;}"']|\s*$)/g;

  function collect(text) {
    for (const m of text.matchAll(DECL_RE)) {
      const [, , prop, , value] = m;
      const al = prop.startsWith('--') && roleOf(prop) === 'var' && value.match(ALIAS_RE);
      if (al) aliases.set(prop, al[1]);
      if (prop.startsWith('--') && roleOf(prop) === 'var' && COLOR_RE.test(value)) {
        colorVars.add(prop);
        COLOR_RE.lastIndex = 0;
        const bg = mapValue(value, 'bg', prop);
        if (bg.lime) limeVars.add(prop);
      }
      COLOR_RE.lastIndex = 0;
    }
  }

  // Rewrites the declarations inside one block body. Returns the new body.
  function rewriteBody(body) {
    resolveAliases();
    let lime = false;
    const textDecls = [];
    // Gradient-filled headings (background-clip: text) paint letters, so their colours are text.
    const clipText = /background-clip\s*:\s*text/i.test(body);
    let out = body.replace(DECL_RE, (all, lead, prop, sep, value) => {
      if (SKIP_PROPS.test(prop)) return all;
      let role = roleOf(prop);
      if (clipText && role === 'bg') role = 'text';
      let v = value;
      if (role === 'bg' || role === 'border') {
        const suffix = role === 'bg' ? '-gxbg' : '-gxbd';   // distinct from a page's own --x-bg tokens
        v = v.replace(VAR_RE, (vm, name, fb) => {
          if (!colorVars.has(name)) return vm;
          if (role === 'bg' && limeVars.has(name) && !/gradient\(/i.test(v)) lime = true;
          return `var(${name}${suffix}, var(${name}${fb}))`;
        });
      }
      if (role === 'var') {
        const al = v.match(ALIAS_RE);
        if (al && colorVars.has(al[1]) && colorVars.has(prop))
          return `${lead}${prop}${sep}${v};${prop}-gxbg:var(${al[1]}-gxbg, var(${al[1]}));${prop}-gxbd:var(${al[1]}-gxbd, var(${al[1]}))`;
        if (!COLOR_RE.test(v)) { COLOR_RE.lastIndex = 0; return all; }
        COLOR_RE.lastIndex = 0;
        const t = mapValue(v, 'text', prop).out, b = mapValue(v, 'bg', prop).out, d = mapValue(v, 'border', prop).out;
        return `${lead}${prop}${sep}${t};${prop}-gxbg:${b};${prop}-gxbd:${d}`;
      }
      const r = mapValue(v, role === 'var' ? 'text' : role, prop);
      if (role === 'bg' && r.lime) lime = true;
      if (role === 'text' && /^color$/i.test(prop)) textDecls.push(prop);
      return `${lead}${prop}${sep}${r.out}`;
    });
    if (lime) {
      // Text sitting on a lime surface must be dark to stay legible.
      if (textDecls.length) out = out.replace(/(^|[;{\s])color(\s*:\s*)[^;}!]+/i, `$1color$2${INK}`);
      else if (!/(^|[;\s])color\s*:/i.test(out)) out = out.replace(/;?\s*$/, m => `;color:${INK}` + (m.includes(';') ? '' : ''));
    }
    return out;
  }

  function css(text) {
    // Logos forced white for dark grounds (filter: brightness(0) invert(1)) follow the mode: white
    // at night, near-black slate by day (--gx-logo-invert is set in theme.css).
    text = text.replace(LOGO_RE, LOGO_TO);
    return text.replace(/([^{}]*)\{([^{}]*)\}/g, (all, sel, body) => {
      if (/@font-face|@keyframes/i.test(sel)) return all;
      return `${sel}{${rewriteBody(body)}}`;
    });
  }

  function html(text) {
    return text.replace(LOGO_RE, LOGO_TO)
      .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_, a, body, c) => a + css(body) + c)
      .replace(/(<script\b(?![^>]*\bsrc=)(?![^>]*type="application\/(?:ld\+)?json")[^>]*>)([\s\S]*?)(<\/script>)/gi, (_, a, body, c) => a + js(body) + c)
      .replace(/(\sstyle\s*=\s*)(["'])([\s\S]*?)\2/gi, (_, a, q, body) => a + q + rewriteBody(body.replace(/&quot;/g, '\u0001')).replace(/\u0001/g, '&quot;') + q)
      .replace(/(\s(?:fill|stroke|stop-color|color)\s*=\s*)(["'])(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))\2/gi,
        (all, a, q, c) => a + q + mapColor(c, 'text').value + q);
  }

  function js(text) {
    // CSS embedded in strings (e.g. 'P .x{color:#fff}') plus standalone colour literals.
    let out = text.replace(LOGO_RE, LOGO_TO).replace(/(['"`])((?:\\.|(?!\1)[^\\\n])*?\{(?:\\.|(?!\1)[^\\\n])*?\})\1/g, (all, q, s) => q + css(s) + q);
    // A colour that is an SVG attribute inside a markup string (fill="#fff") resolves var() like
    // any attribute; one in code position (canvas fillStyle, addColorStop, style.background, ...)
    // becomes a Day/Night expression; one inside template-literal text keeps the Day value.
    out = out.replace(/(['"`])(#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(?:,\s*[\d.]+\s*)?\))\1/g,
      (all, q, c, off, s) => {
        const m = mapBoth(c, 'text');
        if (m.day === m.night) return q + m.day + q;
        const before = s.slice(Math.max(0, off - 24), off);
        if (/(?:fill|stroke|stop-color|flood-color|lighting-color)\s*=\s*$/i.test(before)) return q + mapColor(c, 'text').value + q;
        if (q === '`' || !/[(,=:?[{]\s*$|return\s+$/.test(before)) return q + m.day + q;
        return modeExpr(m.day, m.night);
      });
    // Bare 'r,g,b' strings used to build canvas colours ('rgba(' + TEAL + ',.5)'); accents only.
    out = out.replace(/(['"])(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\1/g, (all, q, r, g, b, off, s) => {
      const c = `rgb(${r},${g},${b})`, p = parse(c), hsl = rgbToHsl(p.r, p.g, p.b);
      if (!isAccent(hsl) || isRed(hsl)) return all;
      const m = mapBoth(c, 'text');
      const trip = v => { const x = parse(v); return [x.r, x.g, x.b].map(n => Math.round(n * 255)).join(','); };
      if (m.day === m.night || !/[(,=:?[{]\s*$/.test(s.slice(Math.max(0, off - 12), off))) return q + trip(m.day) + q;
      return modeExpr(trip(m.day), trip(m.night));
    });
    return out;
  }

  return { collect, css, html, js };
}

// ---------------------------------------------------------------- dist walker
async function* walk(dir) {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else yield p;
  }
}

export async function themeDist(dist) {
  pairs = new Map();
  const theme = createTheme();
  const files = [];
  for await (const f of walk(dist)) {
    if (SKIP.test(f)) continue;
    const ext = path.extname(f).toLowerCase();
    const isVendorJs = ext === '.js' && f.includes(`${path.sep}assets${path.sep}`);
    if ((ext === '.css' || ext === '.html' || ext === '.js') && !isVendorJs) files.push([f, ext]);
  }
  const texts = await Promise.all(files.map(([f]) => fs.readFile(f, 'utf8')));
  texts.forEach((t, i) => { if (files[i][1] === '.css') theme.collect(t); });
  texts.forEach((t, i) => { if (files[i][1] !== '.css') theme.collect(t); });
  let changed = 0;
  await Promise.all(files.map(async ([f, ext], i) => {
    const t = texts[i];
    const out = ext === '.css' ? theme.css(t) : ext === '.html' ? theme.html(t) : theme.js(t);
    if (out !== t) { changed++; await fs.writeFile(f, out); }
  }));
  // Day values on :root (the default), Night values under [data-theme="night"].
  const day = [], night = [];
  for (const [k, n] of pairs) {
    const [d, nv] = k.split('|');
    day.push(`--gx${n}:${d}`);
    night.push(`--gx${n}:${nv}`);
  }
  await fs.writeFile(path.join(dist, 'styles', 'glocal-palette.css'),
    '/* Generated by scripts/theme/recolor.mjs: Day / Night values for every remapped colour. */\n' +
    `:root{${day.join(';')}}\nhtml[data-theme="night"]{${night.join(';')}}\n`);
  return { changed, vars: pairs.size };
}
