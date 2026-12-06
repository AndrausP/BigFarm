// VoxelAnimals Web — Bovine: renderizador de bovinos em pixel art "premium" (retrato da ficha e galeria).
//
// Camadas do sistema (separadas para crescer sem reescrever o renderizador):
//   STYLE     → identidade artística: luz, rampas de cor, contorno, densidade de pixel, textura em clusters
//   PROFILES  → perfil anatômico de cada raça (multiplicadores; 1 = neutro). Raça nova = só um perfil novo.
//   anatomy() → mistura os perfis pela pureza do animal (herdada) + genes (Genome.phenotype → G) + variação
//               individual determinística (semente do animal), dentro de limites por raça
//   build()   → monta a anatomia em primitivas 2,5D (elipsoides e cápsulas com altura z)
//   render()  → rasteriza por camadas (pernas do lado de lá, rabo, orelha/chifre do lado de lá, corpo+cabeça,
//               orelha/chifre do lado de cá), calcula normais pelo campo de altura, aplica luz direcional
//               quantizada em 5 tons, contornos (externo e de profundidade) e detalhes (olho, narinas,
//               dobras da barbela, acessórios).
// A aparência sai do genótipo: cor/padrão/chifre/corcova/barbela/orelha/músculo/tamanho vêm de G;
// o perfil de raça entra pela pureza (que é herdada 50/50 em cada cruza), então mestiços ficam intermediários.
(function () {
  'use strict';
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const mul = (a, f) => [a[0] * f, a[1] * f, a[2] * f];
  const add = (a, r, g, b) => [a[0] + r, a[1] + g, a[2] + b];
  const lum = c => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  const hex = h => { if (Array.isArray(h)) return h; const n = parseInt(String(h || '#888888').replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

  function hash(x, y, s) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 982451653);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return lerp(lerp(hash(xi, yi, s), hash(xi + 1, yi, s), u), lerp(hash(xi, yi + 1, s), hash(xi + 1, yi + 1, s), u), v);
  }
  const fbm2 = (x, y, s) => (vnoise(x, y, s) + 0.5 * vnoise(x * 2.03 + 7.1, y * 2.03 + 3.3, s + 1)) / 1.5;
  function rng(seed) {
    let a = (Math.imul(seed | 0, 2654435761) >>> 0) || 1;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const smax = (a, b, k) => { if (k <= 0) return a > b ? a : b; const h = Math.max(k - Math.abs(a - b), 0) / k; return (a > b ? a : b) + h * h * k * 0.25; };

  // ======================================================================
  // ESTILO
  // ======================================================================
  const STYLE = {
    canvas: [240, 164], groundPad: 9,
    pxPerUnit: 13.2,               // densidade: px por unidade de altura de cernelha (G.height)
    light: (() => { const v = [0.42, -0.78, 0.5], n = Math.hypot(v[0], v[1], v[2]); return v.map(x => x / n); })(),
    ambient: 0.3, diffuse: 0.78,
    bands: [0.4, 0.56, 0.79, 0.93], // valor de luz → tom 0..4
    clusterNoise: 0.11, clusterScale: 4.2, // bordas dos clusters de tom orgânicas (não é ruído por pixel)
    outline: [34, 26, 30],
    cool: [66, 56, 100], warm: [255, 246, 226],
    edgeDepth: 2.6,                // diferença de z (px) que vira contorno interno
    shadow: [16, 34, 12, 70],
  };

  // 5 tons por cor, com deslocamento de matiz (sombra fria, luz quente). Pretos ganham brilho azulado.
  const rampCache = new Map();
  function ramp(c) {
    const key = (c[0] | 0) * 65536 + (c[1] | 0) * 256 + (c[2] | 0);
    let r = rampCache.get(key);
    if (r) return r;
    const L = lum(c) / 255;
    if (L < 0.17) r = [add(c, -13, -13, -9), add(c, -7, -7, -4), c, add(c, 17, 18, 26), add(c, 40, 43, 58)];
    else if (L > 0.72) r = [mix(mul(c, 0.58), STYLE.cool, 0.18), mix(mul(c, 0.72), STYLE.cool, 0.1), mix(mul(c, 0.89), STYLE.cool, 0.03), mul(c, 0.96), mix(c, STYLE.warm, 0.3)];
    else r = [mix(mul(c, 0.56), STYLE.cool, 0.18), mix(mul(c, 0.76), STYLE.cool, 0.08), c, mix(c, STYLE.warm, 0.2), mix(c, STYLE.warm, 0.42)];
    r = r.map(x => x.map(v => clamp(Math.round(v), 0, 255)));
    if (rampCache.size > 4000) rampCache.clear();
    rampCache.set(key, r);
    return r;
  }

  // ======================================================================
  // PERFIS DE RAÇA (multiplicadores sobre o corpo base; 0..1 nos campos de forma)
  // ======================================================================
  const BASE = {
    bodyLen: 1, legLen: 1, chest: 1, belly: 1, rump: 0.6, hips: 0.3, slope: 0.2, neckLen: 1, neckThick: 1, legThick: 1,
    headLen: 1, headW: 1, muzzleW: 1, forehead: 0.2, poll: 0.4, eye: 1, hood: 0.2, dish: 0,
    earLen: 1, earW: 1, earLop: 0, earCurl: 0, tailLen: 1, switchLen: 1, muzzleRing: 0, folds: 0,
  };
  const PROFILES = {
    Nelore:   { bodyLen: 1.03, legLen: 1.08, chest: 0.95, belly: 0.9, rump: 0.45, hips: 0.35, slope: 0.75, neckLen: 1.02, legThick: 0.9, headLen: 1.12, headW: 0.86, poll: 0.85, forehead: 0.25, hood: 0.75, earLen: 1.0, earW: 0.85, tailLen: 1.12, folds: 1 },
    Angus:    { bodyLen: 0.95, legLen: 0.86, chest: 1.12, belly: 1.05, rump: 1, hips: 0.08, slope: 0.05, neckLen: 0.84, neckThick: 1.18, legThick: 1.1, headLen: 0.84, headW: 1.08, poll: 0.95, earLen: 0.85, eye: 0.95 },
    Holandesa: { bodyLen: 1.12, legLen: 1.06, chest: 0.9, belly: 1.12, rump: 0.25, hips: 1, slope: 0.1, neckLen: 1.15, neckThick: 0.8, legThick: 0.84, headLen: 1.16, headW: 0.84, muzzleW: 0.92, earLen: 1.02 },
    Hereford: { bodyLen: 1.0, legLen: 0.86, chest: 1.1, belly: 1.06, rump: 0.95, hips: 0.15, slope: 0.05, neckLen: 0.88, neckThick: 1.14, legThick: 1.08, headLen: 0.92, headW: 1.1, forehead: 0.35, earLen: 0.95 },
    Jersey:   { bodyLen: 1.02, legLen: 1.0, chest: 0.84, belly: 1.12, rump: 0.3, hips: 0.9, slope: 0.2, neckLen: 1.08, neckThick: 0.76, legThick: 0.8, headLen: 0.9, headW: 0.9, muzzleW: 0.95, eye: 1.3, dish: 0.7, earLen: 1.05, muzzleRing: 1 },
    Gir:      { bodyLen: 1.0, legLen: 1.0, chest: 0.95, belly: 1.0, rump: 0.45, hips: 0.6, slope: 0.7, neckLen: 1.0, legThick: 0.9, headLen: 1.02, headW: 0.95, forehead: 1, poll: 0.5, hood: 0.9, eye: 0.95, earLen: 1.55, earW: 1.05, earLop: 1, earCurl: 1, tailLen: 1.1, folds: 1 },
    Highland: { bodyLen: 0.95, legLen: 0.78, chest: 1.05, rump: 0.8, hips: 0.2, neckLen: 0.88, neckThick: 1.1, legThick: 1.08, headLen: 0.9, headW: 1.12, earLen: 0.9 },
    Dexter:   { bodyLen: 0.98, legLen: 0.72, chest: 1.05, rump: 0.75, neckLen: 0.9, legThick: 1.08, headLen: 0.95, headW: 1.02 },
    'Charolês': { bodyLen: 1.08, legLen: 0.95, chest: 1.15, belly: 1.0, rump: 1.1, hips: 0.15, neckLen: 0.92, neckThick: 1.18, legThick: 1.12, headLen: 0.95, headW: 1.1 },
    Simental: { bodyLen: 1.06, legLen: 0.95, chest: 1.08, belly: 1.05, rump: 0.8, hips: 0.35, neckThick: 1.08, legThick: 1.05, headLen: 1.0, headW: 1.05 },
    Brahman:  { bodyLen: 1.02, legLen: 1.1, chest: 0.95, belly: 0.9, rump: 0.45, hips: 0.4, slope: 0.8, legThick: 0.9, headLen: 1.12, headW: 0.86, poll: 0.8, hood: 0.8, earLen: 1.35, earLop: 0.6, earCurl: 0.3, tailLen: 1.1, folds: 1 },
    'Belted Galloway': { bodyLen: 0.96, legLen: 0.84, chest: 1.1, rump: 0.95, hips: 0.1, neckLen: 0.86, neckThick: 1.15, legThick: 1.08, headLen: 0.86, headW: 1.08, poll: 0.95, earLen: 0.95 },
    'Azul Belga': { bodyLen: 1.04, legLen: 0.92, chest: 1.12, rump: 1.25, hips: 0.2, neckThick: 1.12, legThick: 1.1, headLen: 0.95, headW: 1.05 },
    Wagyu:    { bodyLen: 1.0, legLen: 0.95, chest: 0.98, rump: 0.6, hips: 0.35, neckLen: 0.95, headLen: 0.96, headW: 0.98 },
    'Texas Longhorn': { bodyLen: 1.05, legLen: 1.05, chest: 0.9, belly: 0.95, rump: 0.4, hips: 0.6, slope: 0.4, neckLen: 1.05, legThick: 0.9, headLen: 1.14, headW: 0.92 },
    Watusi:   { bodyLen: 1.0, legLen: 1.1, chest: 0.88, belly: 0.92, rump: 0.4, hips: 0.6, slope: 0.6, neckLen: 1.05, legThick: 0.86, headLen: 1.1, headW: 0.9, hood: 0.5, earLen: 0.9, folds: 0.5 },
    Selvagem: { legThick: 0.95, rump: 0.5, hips: 0.4, slope: 0.35, headLen: 1.02 },
  };
  // variação individual máxima por campo (± fração); a semente do animal sorteia dentro disso
  const VAR = { bodyLen: 0.035, legLen: 0.035, chest: 0.05, belly: 0.06, rump: 0.12, hips: 0.12, slope: 0.12, neckLen: 0.06, neckThick: 0.05, legThick: 0.05, headLen: 0.05, headW: 0.05, muzzleW: 0.07, forehead: 0.15, eye: 0.07, earLen: 0.08, earW: 0.08, earLop: 0.1, tailLen: 0.08, switchLen: 0.12 };

  function profileFor(purity) {
    const keys = Object.keys(BASE), out = {};
    const ent = Object.entries(purity || {}).filter(([, w]) => w > 0);
    let tot = 0; keys.forEach(k => { out[k] = 0; });
    ent.forEach(([b, w]) => { const p = PROFILES[b] || {}; tot += w; keys.forEach(k => { out[k] += (p[k] ?? BASE[k]) * w; }); });
    if (!tot) return Object.assign({}, BASE);
    keys.forEach(k => { out[k] /= tot; });
    return out;
  }
  function anatomy(a, G) {
    const P = profileFor(a && a.purity);
    const r = rng((G.seed || 1) * 7919 + 13);
    Object.keys(VAR).forEach(k => { P[k] *= 1 + (r() * 2 - 1) * VAR[k]; });
    P.earTilt = (r() - 0.5) * 0.25;
    P.headTurn = 0.4 + (r() - 0.5) * 0.08;
    return P;
  }

  // ======================================================================
  // PRIMITIVAS 2,5D
  // ======================================================================
  const REG = ['body', 'neck', 'hump', 'dewlap', 'leg', 'head', 'muzzle', 'ear', 'hoof', 'horn', 'udder', 'tail', 'switch'];
  const RI = {}; REG.forEach((r, i) => { RI[r] = i; });
  function E(x, y, rx, ry, rot, z, rz, reg, g, extra) {
    const s = { t: 0, x, y, rx: Math.max(0.6, rx), ry: Math.max(0.6, ry), c: Math.cos(rot || 0), s: Math.sin(rot || 0), z, rz: Math.max(0.5, rz), reg: RI[reg], g };
    return extra ? Object.assign(s, extra) : s;
  }
  function Cp(p0, p1, r0, r1, z, reg, g, t0, t1) {
    return { t: 1, x0: p0[0], y0: p0[1], x1: p1[0], y1: p1[1], r0: Math.max(0.55, r0), r1: Math.max(0.55, r1), z, reg: RI[reg], g, t0: t0 || 0, t1: t1 ?? 1 };
  }
  const EV = { e: 0, z: 0, t: 0 };
  function evalShape(s, px, py) {
    let d2, rz = s.rz, tt = 0;
    if (s.t === 0) {
      const dx = px - s.x, dy = py - s.y;
      const lx = (dx * s.c + dy * s.s) / s.rx, ly = (-dx * s.s + dy * s.c) / s.ry;
      d2 = lx * lx + ly * ly;
    } else {
      const vx = s.x1 - s.x0, vy = s.y1 - s.y0, L2 = vx * vx + vy * vy || 1e-6;
      let t = ((px - s.x0) * vx + (py - s.y0) * vy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const r = s.r0 + (s.r1 - s.r0) * t, ex = px - s.x0 - vx * t, ey = py - s.y0 - vy * t;
      d2 = (ex * ex + ey * ey) / (r * r); rz = r * 0.95; tt = s.t0 + (s.t1 - s.t0) * t;
    }
    const dd = Math.sqrt(d2);
    EV.e = 1 - dd; EV.z = d2 < 1 ? s.z + rz * Math.sqrt(1 - d2) : s.z - rz * (dd - 1) * 1.5; EV.t = tt;
  }
  function bbox(s) {
    if (s.t === 0) { const r = Math.max(s.rx, s.ry) + 1; return [s.x - r, s.y - r, s.x + r, s.y + r]; }
    const r = Math.max(s.r0, s.r1) + 1;
    return [Math.min(s.x0, s.x1) - r, Math.min(s.y0, s.y1) - r, Math.max(s.x0, s.x1) + r, Math.max(s.y0, s.y1) + r];
  }
  // suavização por grupo: e (silhueta, unidades normalizadas) e z (px). Grupos diferentes se juntam sem suavizar.
  const GROUP = { B: [0.2, 4], H: [0.16, 3], E: [0.1, 1], S: [0.3, 8], U: [0.05, 1], _: [0.1, 1.2] };

  // ======================================================================
  // ANATOMIA → PRIMITIVAS
  // ======================================================================
  function build(G, P, k, gy, cx) {
    const male = !!G.male, calf = !!G.calf, mus = G.muscle || 0, bulk = G.bulk;
    const Wh = G.height * k;
    const legH = Wh * 0.43 * P.legLen * Math.pow(G.legLen, 0.85);
    const depth = Wh - legH;
    const Bl = Wh * 1.12 * P.bodyLen * G.bodyLen;
    const yTop = gy - Wh, yBot = gy - legH, slope = P.slope;
    const rzB = depth * 0.55 * bulk;
    const L = { farLegs: [], tail: [], farHorn: [], farEar: [], main: [], nearEar: [], nearHorn: [] };
    const M = L.main;
    // ---- tronco
    M.push(E(cx - Bl * 0.03, yTop + depth * 0.53, Bl * 0.4, depth * 0.5, 0, 0, rzB, 'body', 'B'));
    M.push(E(cx + Bl * 0.24, yTop + depth * 0.5, Bl * 0.21, depth * 0.5 * P.chest, 0, 0, rzB * 1.02, 'body', 'B'));
    M.push(E(cx + Bl * 0.2, yTop + depth * 0.24, Bl * 0.17, depth * 0.25, -0.3, depth * 0.05, depth * 0.42, 'body', 'B'));
    M.push(E(cx - Bl * 0.29, yTop + depth * (0.47 + 0.05 * slope), Bl * (0.19 + 0.04 * P.rump + 0.03 * mus), depth * (0.47 + 0.03 * P.rump), 0, 0, rzB, 'body', 'B'));
    M.push(E(cx - Bl * 0.3, yTop + depth * (0.2 + 0.09 * slope), Bl * 0.18, depth * 0.2, -0.18 * slope, depth * 0.05, depth * 0.45 * bulk * (0.8 + 0.3 * P.rump), 'body', 'B'));
    M.push(E(cx - Bl * 0.02, yBot - depth * 0.22 + depth * 0.1 * (P.belly - 1), Bl * 0.3, depth * 0.27 * P.belly, 0, 0, rzB * 0.95, 'body', 'B'));
    if (P.hips > 0.25) {
      M.push(E(cx - Bl * 0.17, yTop + depth * 0.07, Bl * 0.05, depth * 0.08 * P.hips, 0, depth * 0.12, depth * 0.38, 'body', 'B'));
      M.push(E(cx - Bl * 0.43, yTop + depth * (0.15 + 0.09 * slope), Bl * 0.045, depth * 0.07 * P.hips, 0, depth * 0.1, depth * 0.3, 'body', 'B'));
    }
    M.push(E(cx - Bl * 0.44, yTop + depth * (0.14 + 0.1 * slope), Bl * 0.06, depth * 0.08, 0, depth * 0.05, depth * 0.3, 'body', 'B'));
    // músculos do lado de cá (coxa e braço) — dão o volume da garupa e do ombro
    M.push(E(cx - Bl * 0.29, yTop + depth * 0.64, Bl * (0.14 + 0.04 * mus), depth * 0.44, 0.15, depth * 0.12, depth * 0.44 * bulk, 'body', 'B'));
    M.push(E(cx + Bl * 0.26, yTop + depth * 0.57, Bl * 0.11, depth * 0.38, -0.25, depth * 0.12, depth * 0.4 * bulk, 'body', 'B'));
    M.push(E(cx + Bl * 0.38, yTop + depth * 0.74, Bl * 0.08, depth * 0.22, 0, 0, depth * 0.32, 'body', 'B'));
    if (male && !calf) M.push(E(cx + Bl * 0.06, yBot + depth * 0.02, Bl * 0.05, depth * (0.05 + 0.07 * G.hump), 0.3, depth * 0.1, depth * 0.15, 'body', 'B'));

    // ---- cabeça (3/4, virada para o observador) e pescoço
    const a = P.headTurn;
    const ax = Math.sin(a), ay = Math.cos(a), qx = Math.cos(a), qy = -Math.sin(a);
    const headW = Wh * 0.33 * P.headW * (calf ? 1.22 : 1) * (male ? 1.08 : 1);
    const faceL = Wh * 0.47 * P.headLen * (calf ? 0.8 : 1);
    const hx = cx + Bl * 0.5 + Wh * 0.2 * P.neckLen, hy = yTop - Wh * (0.07 + (calf ? 0.06 : 0));
    const at = (u, v) => [hx + ax * faceL * u + qx * headW * v, hy + ay * faceL * u + qy * headW * v];
    const zH = depth * 0.42;
    const N0 = [cx + Bl * 0.3, yTop + depth * 0.42], Hn = at(0.38, -0.3);
    const nd = Math.hypot(Hn[0] - N0[0], Hn[1] - N0[1]), na = Math.atan2(Hn[1] - N0[1], Hn[0] - N0[0]);
    const nm = [(N0[0] + Hn[0]) / 2, (N0[1] + Hn[1]) / 2];
    M.push(E(nm[0], nm[1], nd * 0.62, depth * 0.31 * P.neckThick * (male ? 1.12 : 1), na, depth * 0.05, depth * 0.42 * bulk, 'neck', 'B'));
    if (male && !calf) M.push(E(nm[0] - 1, nm[1] - depth * 0.12, nd * 0.42, depth * 0.17, na, depth * 0.08, depth * 0.35, 'neck', 'B'));
    if (G.hump > 0.04) {
      const hh = depth * 0.4 * G.hump * (male ? 0.85 : 0.5);
      M.push(E(cx + Bl * 0.21, yTop + depth * 0.14 - hh * 0.4, Bl * (0.11 + 0.05 * G.hump * (male ? 1 : 0.5)), hh * 0.62 + depth * 0.1, 0.42, depth * 0.06, depth * 0.32, 'hump', 'B'));
      M.push(E(cx + Bl * 0.14, yTop + depth * 0.12 - hh * 0.15, Bl * 0.1, hh * 0.4 + depth * 0.08, 0.6, depth * 0.05, depth * 0.3, 'hump', 'B'));
    }
    const dew = G.dewlap;
    const Th = at(0.6, -0.45), Br = [cx + Bl * 0.42, yTop + depth * 0.86];
    const dd = Math.hypot(Br[0] - Th[0], Br[1] - Th[1]), da = Math.atan2(Br[1] - Th[1], Br[0] - Th[0]);
    M.push(E((Th[0] + Br[0]) / 2 - depth * 0.05, (Th[1] + Br[1]) / 2 + depth * (0.04 + 0.1 * dew), dd * 0.52, depth * (0.05 + 0.2 * dew), da, depth * (0.12 - 0.08 * dew), depth * (0.34 - 0.16 * dew), dew > 0.3 ? 'dewlap' : 'neck', 'B'));
    // cabeça (grupo H: um pouco à frente do pescoço)
    let p = at(0.27, 0); M.push(E(p[0], p[1], headW * 0.5, faceL * 0.3, -a, zH, headW * 0.45, 'head', 'H'));
    p = at(0.56, 0.04); M.push(E(p[0], p[1], headW * 0.37 * (1 - 0.06 * P.dish), faceL * 0.33, -a, zH, headW * 0.42, 'head', 'H'));
    p = at(0.52, -0.2); M.push(E(p[0], p[1], headW * 0.3, faceL * 0.26, -a, zH - headW * 0.1, headW * 0.35, 'head', 'H'));
    p = at(0.2, 0.06); M.push(E(p[0], p[1], headW * 0.44, faceL * 0.18 * (0.7 + 0.6 * P.forehead), -a, zH + headW * 0.1 * P.forehead, headW * 0.4, 'head', 'H'));
    p = at(0.03, 0); M.push(E(p[0], p[1], headW * (0.22 + 0.08 * P.poll), faceL * (0.06 + 0.08 * P.poll), -a, zH, headW * 0.3, 'head', 'H'));
    const Mz = at(0.86, 0.06);
    M.push(E(Mz[0], Mz[1], headW * 0.36 * P.muzzleW, faceL * 0.15, -a, zH + headW * 0.12, headW * 0.32, 'muzzle', 'H', { core: 1 }));

    // ---- úbere
    if (!male && !calf && G.udder > 0.12) {
      const U = [cx - Bl * 0.17, yBot + depth * 0.03 * G.udder], ury = depth * (0.1 + 0.12 * G.udder);
      M.push(E(U[0], U[1], Bl * 0.1 * (0.7 + 0.5 * G.udder), ury, 0, depth * 0.1, depth * 0.25, 'udder', 'U'));
      const tr = Math.max(0.75, Wh * 0.012);
      [-1, 1].forEach(sd => { const t0 = [U[0] + sd * Bl * 0.045, U[1] + ury * 0.7]; M.push(Cp(t0, [t0[0] + sd * 0.3, t0[1] + depth * 0.08], tr, tr * 0.9, depth * 0.12, 'udder', 'U')); });
    }

    // ---- pernas
    const r = Wh * 0.085 * P.legThick * Math.sqrt(bulk) * (calf ? 0.85 : 1) * (1 + 0.1 * mus);
    function fore(dx, z, out, g) {
      const El = [cx + Bl * 0.27 + dx, yBot - depth * 0.15], K = [cx + Bl * 0.28 + dx, gy - legH * 0.47];
      const F = [cx + Bl * 0.29 + dx, gy - legH * 0.13], Pp = [cx + Bl * 0.305 + dx, gy - r * 0.55];
      out.push(Cp(El, K, r * 1.4, r * 0.8, z, 'leg', g), E(K[0], K[1], r * 0.8, r * 0.75, 0, z, r * 0.7, 'leg', g),
        Cp(K, F, r * 0.7, r * 0.6, z, 'leg', g), E(F[0], F[1], r * 0.68, r * 0.62, 0, z, r * 0.6, 'leg', g),
        Cp(F, Pp, r * 0.62, r * 0.68, z, 'leg', g), E(F[0] - r * 0.55, F[1] + r * 0.4, r * 0.25, r * 0.22, 0, z - r * 0.2, r * 0.2, 'hoof', g),
        E(Pp[0] + r * 0.22, gy - r * 0.5, r * 0.84, r * 0.62, 0, z + r * 0.1, r * 0.6, 'hoof', g));
    }
    function hind(dx, z, out, g) {
      const S = [cx - Bl * 0.24 + dx, yBot - depth * 0.12], Hk = [cx - Bl * 0.355 + dx, gy - legH * 0.5];
      const F = [cx - Bl * 0.32 + dx, gy - legH * 0.13], Pp = [cx - Bl * 0.31 + dx, gy - r * 0.55];
      out.push(Cp(S, Hk, r * 1.7, r * 0.76, z, 'leg', g), E(Hk[0], Hk[1], r * 0.72, r * 0.85, 0, z, r * 0.7, 'leg', g),
        Cp(Hk, F, r * 0.66, r * 0.58, z, 'leg', g), E(F[0], F[1], r * 0.66, r * 0.6, 0, z, r * 0.6, 'leg', g),
        Cp(F, Pp, r * 0.6, r * 0.66, z, 'leg', g), E(F[0] - r * 0.55, F[1] + r * 0.4, r * 0.25, r * 0.22, 0, z - r * 0.2, r * 0.2, 'hoof', g),
        E(Pp[0] + r * 0.22, gy - r * 0.5, r * 0.82, r * 0.62, 0, z + r * 0.1, r * 0.6, 'hoof', g));
    }
    fore(-Bl * 0.07, 0, L.farLegs, 'F1'); hind(Bl * 0.08, 0, L.farLegs, 'F2');
    fore(0, depth * 0.36, M, 'LF'); hind(0, depth * 0.36, M, 'LH');

    // ---- rabo (atrás da garupa) e vassoura
    const T0 = [cx - Bl * 0.45, yTop + depth * (0.14 + 0.1 * slope)], Tc = [cx - Bl * 0.63, yTop + depth * 0.5];
    const swL = Wh * 0.1 * P.switchLen;
    const T2 = [cx - Bl * 0.58, Math.min(T0[1] + Wh * 0.62 * P.tailLen, gy - swL * 2 - 2)];
    const tr = Math.max(1, Wh * 0.022);
    let prev = T0;
    for (let i = 1; i <= 8; i++) {
      const t = i / 8, q = [(1 - t) * (1 - t) * T0[0] + 2 * (1 - t) * t * Tc[0] + t * t * T2[0], (1 - t) * (1 - t) * T0[1] + 2 * (1 - t) * t * Tc[1] + t * t * T2[1]];
      L.tail.push(Cp(prev, q, tr * (1.2 - 0.4 * (t - 0.125)), tr * (1.2 - 0.4 * t), 0, 'tail', 'S')); prev = q;
    }
    L.tail.push(E(T2[0] + 0.3, T2[1] + swL * 0.9, Wh * 0.042 * (0.8 + 0.4 * P.switchLen), swL, 0.06, 0, Wh * 0.03, 'switch', 'S'));

    // ---- orelhas (as duas mostram o interior, como na referência)
    const droop = clamp(G.earDroop * 0.85 + P.earLop * 0.55, 0, 1.38);
    const eL = Wh * 0.17 * G.earSize * P.earLen * (calf ? 1.1 : 1), eW = eL * 0.46 * P.earW;
    function ear(base, side, out) {
      const th = side < 0 ? Math.PI + 0.25 - droop * 1.2 + P.earTilt : -0.25 + droop * 1.2 - P.earTilt;
      const d = [Math.cos(th), Math.sin(th)], c = [base[0] + d[0] * eL * 0.48, base[1] + d[1] * eL * 0.48];
      out.push(E(c[0], c[1], eL * 0.52, eW * 0.5, th, zH + headW * 0.2, eW * 0.35, 'ear', 'E',
        { inner: { x: c[0] + d[0] * eL * 0.05, y: c[1] + d[1] * eL * 0.05 + 0.3, rx: eL * 0.36, ry: eW * 0.27 } }));
      if (P.earCurl > 0.3) {
        const n = [side < 0 ? d[1] : -d[1], side < 0 ? -d[0] : d[0]];
        out.push(E(base[0] + d[0] * eL * 0.96 + n[0] * eW * 0.18, base[1] + d[1] * eL * 0.96 + n[1] * eW * 0.18, eW * 0.3 * P.earCurl, eW * 0.26, th, zH + headW * 0.25, eW * 0.3, 'ear', 'E'));
      }
    }
    ear(at(0.2, -0.4), -1, L.nearEar); ear(at(0.2, 0.42), 1, L.farEar);

    // ---- chifres (curva de Bézier em cápsulas; forma/comprimento/espessura vêm dos genes)
    if (G.hornLen > 0.05) {
      const HL = Wh * 0.3 * G.hornLen * (1 + 0.45 * G.hornSpread);
      const r0 = Wh * 0.028 * (0.75 + 1.2 * (G.hornThick || 0)) * (0.7 + 0.3 * Math.min(1, G.hornLen));
      const horn = (base, side, out, small) => {
        const o = side, Lh = HL * (small ? 0.6 : 1);
        let p1, p2, p3;
        switch (G.hornShape) {
          case 'fwd': p1 = [o * 0.5, -0.12]; p2 = [o * 0.62, -0.3]; p3 = [o * 0.55, -0.42]; break;
          case 'lyre': p1 = [o * 0.55, 0]; p2 = [o * 0.5, -0.7]; p3 = [o * 0.72, -0.95]; break;
          case 'down': p1 = [o * 0.5, -0.22]; p2 = [o * 0.82, -0.08]; p3 = [o * 0.8, 0.2]; break;
          default: p1 = [o * 0.45, -0.04]; p2 = [o * 0.55, -0.35]; p3 = [o * 0.58, -0.62];
        }
        if (small) { p1 = [o * 0.5, 0.1]; p2 = [o * 0.8, 0.2]; p3 = [o * 0.95, 0.15]; }
        const P0 = base, pt = q => [base[0] + q[0] * Lh, base[1] + q[1] * Lh];
        const A = pt(p1), Bq = pt(p2), Cq = pt(p3);
        let pv = P0;
        const n = 9;
        for (let i = 1; i <= n; i++) {
          const t = i / n, u = 1 - t;
          const q = [u * u * u * P0[0] + 3 * u * u * t * A[0] + 3 * u * t * t * Bq[0] + t * t * t * Cq[0], u * u * u * P0[1] + 3 * u * u * t * A[1] + 3 * u * t * t * Bq[1] + t * t * t * Cq[1]];
          const rr0 = r0 * (small ? 0.6 : 1) * (1 - 0.72 * (i - 1) / n), rr1 = r0 * (small ? 0.6 : 1) * (1 - 0.72 * t);
          out.push(Cp(pv, q, rr0, rr1, zH + headW * 0.3, 'horn', 'Hn', (i - 1) / n, t)); pv = q;
        }
      };
      horn(at(0.04, -0.3), -1, L.nearHorn); horn(at(0.04, 0.3), 1, L.farHorn);
      if (G.fourHorns) { horn(at(0.12, -0.42), -1, L.nearHorn, true); horn(at(0.12, 0.42), 1, L.farHorn, true); }
    }

    const ref = {
      k, Wh, legH, depth, Bl, yTop, yBot, gy, cx, male, calf, headW, faceL, at, a, zH,
      eye: at(0.37, -0.2), muzzle: Mz, nostrils: [at(0.88, -0.1), at(0.86, 0.2)], mouth: [at(0.99, -0.12), at(0.97, 0.12)],
      throat: Th, brisket: Br, neckBase: N0, neckHead: Hn, earBase: at(0.2, -0.4), poll: at(0.02, 0),
      collar: [at(0.2, -0.85), at(0.86, -0.42)], hump: [cx + Bl * 0.23, yTop],
    };
    return { L, ref };
  }

  // ======================================================================
  // CORES (pelagem, pele, cascos) — tudo derivado de G
  // ======================================================================
  const WHITE = [238, 233, 226];
  function colors(G) {
    const darkSkin = lum(G.muzzleColor) < 110;
    const light = lum(G.baseColor) > 150;
    return {
      darkSkin,
      hoof: darkSkin || !(G.piebald || G.faceWhite) ? [52, 44, 46] : [112, 96, 88],
      earIn: darkSkin ? (light ? [176, 98, 90] : [96, 66, 66]) : [226, 150, 152],
      udder: darkSkin ? [150, 120, 120] : [236, 172, 170],
      sw: (G.piebald || G.faceWhite) ? WHITE : (light && darkSkin ? [46, 40, 42] : mul(G.baseColor, 0.62)),
      hornTip: [44, 38, 36],
    };
  }
  function coatAt(R, G, Cc, reg, x, y, sh, t) {
    const seed = Math.floor(G.seed * 7) + 3;
    if (reg === RI.hoof) return Cc.hoof;
    if (reg === RI.horn) return mix(G.hornColor, Cc.hornTip, Math.pow(t, 1.8) * (lum(G.hornColor) > 120 ? 0.9 : 0.5));
    if (reg === RI.udder) return Cc.udder;
    if (reg === RI.switch) return Cc.sw;
    if (reg === RI.ear && sh.inner) {
      const I = sh.inner, dx = x - I.x, dy = y - I.y, lx = (dx * sh.c + dy * sh.s) / I.rx, ly = (-dx * sh.s + dy * sh.c) / I.ry;
      if (lx * lx + ly * ly < 1) return Cc.earIn;
    }
    if (reg === RI.muzzle) {
      const dx = x - sh.x, dy = y - sh.y, lx = (dx * sh.c + dy * sh.s) / sh.rx, ly = (-dx * sh.s + dy * sh.c) / sh.ry, d = lx * lx + ly * ly;
      if (d < 0.78) return G.muzzleColor;
      if (R.P.muzzleRing > 0.4 && d < 1.25) return mix(WHITE, G.baseColor, 0.25);
      reg = RI.head;
    }
    if (reg === RI.tail) return G.piebald ? (y > R.yTop + R.depth * 0.6 ? WHITE : G.spotColor) : (G.belt ? G.baseColor : G.baseColor);
    const k = R.k, X = (x - R.cx) / k * 3.85, Y = (y - R.yTop) / k * 3.85;
    const v = (y - R.yTop) / R.depth;
    const j = (vnoise(X * 0.4, Y * 0.4, seed + 4) - 0.5) * 0.14;
    let c = G.baseColor;
    const sc = G.spotScale * 0.6, n = fbm2(X / sc + 13, Y / sc + 7, seed);
    const thr = 0.78 - G.spotAmount * 0.5;
    if (G.piebald) { if (n > thr) c = G.spotColor; }
    else if (n > 0.64) c = mix(c, G.spotColor, 0.6);
    if (G.brindle && reg !== RI.head && c !== WHITE && Math.sin(X * 1.5 + vnoise(X * 0.25, Y * 0.25, seed + 9) * 6) > 0.4) c = G.stripeColor;
    const isHead = reg === RI.head || reg === RI.ear;
    if (isHead) {
      if (G.piebald) {
        c = n > thr - G.headDark * 0.45 || reg === RI.ear ? G.spotColor : WHITE;
        if (G.blaze && reg === RI.head) { // listra branca no meio da cara
          const h = R.at(0, 0), lat = (x - h[0]) * Math.cos(R.a) - (y - h[1]) * Math.sin(R.a);
          const along = (x - h[0]) * Math.sin(R.a) + (y - h[1]) * Math.cos(R.a);
          if (Math.abs(lat - R.headW * 0.05) < R.headW * (0.08 + 0.1 * along / R.faceL) && along > R.faceL * 0.12) c = WHITE;
        }
      } else c = mix(c, [32, 26, 24], G.headDark * 0.45);
      if (G.faceWhite && reg === RI.head) c = WHITE;
    }
    if (G.faceWhite && (reg === RI.dewlap || (reg === RI.body && x > R.cx + R.Bl * 0.3 && v > 0.62 + j))) c = WHITE;
    if (G.faceWhite && reg === RI.neck && y < R.yTop + R.depth * 0.06 + (R.neckHead[1] - R.yTop) * clamp((x - R.neckBase[0]) / (R.neckHead[0] - R.neckBase[0]), 0, 1) * 0.6) c = WHITE;
    if (G.belt && reg !== RI.head && reg !== RI.leg) { const u = (x - (R.cx - R.Bl * 0.5)) / R.Bl; if (u > 0.36 + j && u < 0.6 + j) c = WHITE; }
    if ((reg === RI.body || reg === RI.udder) && G.bellyWhite > 0 && v > 1 - G.bellyWhite * 0.5 + j) c = WHITE;
    if (reg === RI.leg) {
      const vl = (y - (R.gy - R.legH)) / R.legH;
      if (G.socks > 0 && vl > 1 - G.socks * 0.85 + j) c = WHITE;
      else if (!G.piebald && G.headDark > 0.1) c = mix(c, [40, 30, 26], G.headDark * 0.35 * clamp(vl, 0, 1));
    }
    if (G.speckle && !isHead && fbm2(X / 0.9, Y / 0.9, seed + 5) > 0.7) c = c === WHITE ? G.spotColor : mix(c, WHITE, 0.65);
    // zebuínos claros: pescoço/cupim/ombros mais escuros (bem mais forte no touro)
    if (G.hump > 0.25 && lum(G.baseColor) > 140 && !G.piebald && !G.faceWhite && c !== WHITE) {
      const fx = (x - (R.cx + R.Bl * 0.28)) / (R.Bl * 0.3), fy = (y - R.yTop) / (R.depth * 1.1);
      const f = Math.exp(-(fx * fx + fy * fy)) * (R.male ? 0.42 : 0.16) * G.hump;
      const hq = R.male ? Math.exp(-Math.pow((x - (R.cx - R.Bl * 0.34)) / (R.Bl * 0.18), 2)) * 0.18 * G.hump : 0;
      c = mix(c, [92, 90, 94], f + hq + (isHead && R.male ? 0.12 : 0));
    }
    if (G.roan > 0 && c !== WHITE) {
      // ruão: pelos brancos misturados → tom mais claro uniforme + fios verticais esparsos (sem chuvisco)
      const hy = Math.floor((y + hash(x >> 1, 0, seed) * 4) / 3);
      c = mix(c, WHITE, G.roan * 0.85);
      if (hash(x >> 1, hy, seed + 6) < G.roan * 0.55 && (x & 1)) c = mix(c, WHITE, 0.45);
    }
    if (G.mud) {
      const vl = (y - (R.gy - R.legH)) / R.legH;
      if ((reg === RI.leg && vl > 0.45) || (reg === RI.body && v > 0.86)) { if (fbm2(x / 2.6, y / 2.6, seed + 13) > 0.44 - 0.2 * clamp(vl - 0.5, 0, 1)) c = mix(c, [98, 70, 44], 0.82); }
    }
    return c;
  }

  // ======================================================================
  // RASTER
  // ======================================================================
  function newCanvasBuf(W, H) {
    const N = W * H;
    return { W, H, a: new Uint8Array(N), base: new Float32Array(N * 3), tone: new Int8Array(N), reg: new Int8Array(N).fill(-1), lay: new Uint8Array(N), ov: new Uint8Array(N * 4), z: new Float32Array(N) };
  }
  function rasterLayer(shapes, W, H, clipY) {
    const N = W * H, cov = new Uint8Array(N), z = new Float32Array(N), sh = new Int16Array(N).fill(-1), tt = new Float32Array(N);
    if (!shapes.length) return { cov, z, sh, tt, box: [0, 0, -1, -1] };
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    const gIdx = {}, gp = [];
    shapes.forEach(s => { const b = bbox(s); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); if (!(s.g in gIdx)) { gIdx[s.g] = gp.length; gp.push(GROUP[s.g] || GROUP._); } s.gi = gIdx[s.g]; });
    x0 = Math.max(0, Math.floor(x0) - 2); y0 = Math.max(0, Math.floor(y0) - 2); x1 = Math.min(W - 1, Math.ceil(x1) + 2); y1 = Math.min(H - 1, Math.ceil(y1) + 2, clipY);
    const ng = gp.length, ge = new Float32Array(ng), gz = new Float32Array(ng), gb = new Int16Array(ng), gbz = new Float32Array(ng), gbt = new Float32Array(ng);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      ge.fill(-9); gz.fill(-1e9); gb.fill(-1); gbz.fill(-1e9);
      for (let i = 0; i < shapes.length; i++) {
        const s = shapes[i];
        evalShape(s, x + 0.5, y + 0.5);
        if (EV.e < -0.7) continue;
        const g = s.gi, P = gp[g];
        ge[g] = smax(ge[g], EV.e, P[0]); gz[g] = smax(gz[g], EV.z, P[1]);
        if (EV.e > -0.35 && EV.z > gbz[g]) { gbz[g] = EV.z; gb[g] = i; gbt[g] = EV.t; }
      }
      let bz = -1e9, bg = -1;
      for (let g = 0; g < ng; g++) if (ge[g] > 0 && gz[g] > bz && gb[g] >= 0) { bz = gz[g]; bg = g; }
      if (bg < 0) continue;
      const i = y * W + x;
      cov[i] = 1; z[i] = bz; sh[i] = gb[bg]; tt[i] = gbt[bg];
    }
    return { cov, z, sh, tt, box: [x0, y0, x1, y1] };
  }

  // contorno da camada + preenchimento sombreado no buffer final
  function compose(C, Lr, shapes, R, G, Cc, opts) {
    const { W } = C, { cov, z, sh, tt, box } = Lr, [x0, y0, x1, y1] = box, lid = opts.id;
    const S = STYLE, Lx = S.light[0], Ly = S.light[1], Lz = S.light[2], thr = S.edgeDepth * R.k / 13.2;
    const seed = Math.floor(G.seed * 5) + 11;
    // 1) anel de contorno (1 px, vizinhança 4)
    for (let y = Math.max(0, y0 - 1); y <= Math.min(C.H - 1, y1 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(W - 1, x1 + 1); x++) {
      const i = y * W + x;
      if (cov[i]) continue;
      if ((x > 0 && cov[i - 1]) || (x < W - 1 && cov[i + 1]) || (y > 0 && cov[i - W]) || (y < C.H - 1 && cov[i + W])) {
        C.tone[i] = C.a[i] ? -3 : -2; C.a[i] = 1; C.ov[i * 4 + 3] = 0; C.lay[i] = lid;
      }
    }
    // 2) preenchimento
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      if (!cov[i]) continue;
      const zc = z[i];
      const nb = (j, ok) => ok && cov[j] && Math.abs(z[j] - zc) < thr ? z[j] : zc;
      const zl = nb(i - 1, x > 0), zr = nb(i + 1, x < W - 1), zu = nb(i - W, y > 0), zd = nb(i + W, y < C.H - 1);
      let gx = (zr - zl) * 0.5, gy = (zd - zu) * 0.5;
      const nl = Math.hypot(gx, gy, 1);
      const dot = (-gx * Lx - gy * Ly + Lz) / nl;
      let val = S.ambient + S.diffuse * Math.max(0, dot) + (fbm2(x / S.clusterScale, y / S.clusterScale, seed) - 0.5) * S.clusterNoise;
      let tone = 0; for (let b = 0; b < 4; b++) if (val > S.bands[b]) tone = b + 1;
      // borda de profundidade: este pixel está atrás de um vizinho → linha interna
      let edge = false;
      for (const [j, ok] of [[i - 1, x > 0], [i + 1, x < W - 1], [i - W, y > 0], [i + W, y < C.H - 1]]) if (ok && cov[j] && z[j] - zc > thr) { edge = true; break; }
      const s = shapes[sh[i]];
      const col = coatAt(R, G, Cc, s.reg, x + 0.5, y + 0.5, s, tt[i]);
      if (opts.far) tone = Math.max(0, tone - 1);
      if (s.reg === RI.ear && s.inner && col === Cc.earIn) tone = Math.max(0, Math.min(tone, 2) - (hash(x, y, 3) < 0 ? 1 : 0));
      C.a[i] = 1; C.base[i * 3] = col[0]; C.base[i * 3 + 1] = col[1]; C.base[i * 3 + 2] = col[2];
      C.tone[i] = edge ? -1 : tone; C.reg[i] = s.reg; C.lay[i] = lid; C.ov[i * 4 + 3] = 0; C.z[i] = zc;
    }
  }

  function resolve(C) {
    const out = new Uint8ClampedArray(C.W * C.H * 4), O = STYLE.outline;
    for (let i = 0; i < C.W * C.H; i++) {
      if (!C.a[i]) continue;
      let c;
      if (C.ov[i * 4 + 3]) { out[i * 4] = C.ov[i * 4]; out[i * 4 + 1] = C.ov[i * 4 + 1]; out[i * 4 + 2] = C.ov[i * 4 + 2]; out[i * 4 + 3] = C.ov[i * 4 + 3]; continue; }
      const t = C.tone[i], b = [C.base[i * 3], C.base[i * 3 + 1], C.base[i * 3 + 2]];
      if (t === -2) c = O;
      else if (t === -3) c = mix(ramp(b)[0], O, 0.62);
      else if (t === -1) c = mix(ramp(b)[0], O, 0.4);
      else c = ramp(b)[clamp(t, 0, 4)];
      out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = 255;
    }
    return out;
  }

  // ======================================================================
  // DETALHES
  // ======================================================================
  function setOv(C, x, y, c, a) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= C.W || y >= C.H) return; const i = y * C.W + x; C.a[i] = 1; C.ov[i * 4] = c[0]; C.ov[i * 4 + 1] = c[1]; C.ov[i * 4 + 2] = c[2]; C.ov[i * 4 + 3] = a ?? 255; }
  function toneAt(C, x, y, d, regs) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= C.W || y >= C.H) return; const i = y * C.W + x; if (!C.a[i] || C.tone[i] < 0 || C.ov[i * 4 + 3]) return; if (regs && !regs.includes(C.reg[i])) return; C.tone[i] = clamp(C.tone[i] + d, 0, 4); }
  function baseAt(C, x, y, col, regs) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= C.W || y >= C.H) return; const i = y * C.W + x; if (!C.a[i] || C.ov[i * 4 + 3]) return; if (regs && !regs.includes(C.reg[i])) return; C.base[i * 3] = col[0]; C.base[i * 3 + 1] = col[1]; C.base[i * 3 + 2] = col[2]; if (C.tone[i] < 0 && C.tone[i] !== -1) return; }
  function ellPix(cx, cy, rx, ry, rot, fn) {
    const c = Math.cos(rot || 0), s = Math.sin(rot || 0), r = Math.max(rx, ry) + 1;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, lx = (dx * c + dy * s) / rx, ly = (-dx * s + dy * c) / ry, d = lx * lx + ly * ly;
      if (d <= 1) fn(x, y, lx, ly, d);
    }
  }
  function curve(pts, fn, step) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax_, ay_] = pts[i], [bx, by] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax_, by - ay_) / (step || 0.5)));
      for (let j = 0; j <= n; j++) fn(ax_ + (bx - ax_) * j / n, ay_ + (by - ay_) * j / n, (i + j / n) / (pts.length - 1));
    }
  }
  // objeto pequeno sombreado com contorno (sino, brinco, chapéu…)
  function blob(C, cx, cy, rx, ry, col, rot) {
    const R = ramp(col);
    ellPix(cx, cy, rx + 1, ry + 1, rot, (x, y, lx, ly, d) => { if (d > (rx / (rx + 1)) ** 2) setOv(C, x, y, STYLE.outline); });
    ellPix(cx, cy, rx, ry, rot, (x, y, lx, ly) => { const v = 0.55 - ly * 0.5 + lx * 0.25 - (lx * lx + ly * ly) * 0.25; setOv(C, x, y, R[v > 0.75 ? 4 : v > 0.5 ? 3 : v > 0.28 ? 2 : v > 0.1 ? 1 : 0]); });
  }

  const MARKS = {
    estrela: [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1], [-1, 1], [1, 1]],
    coracao: [[-1, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [0, 1]],
    bandeirinha: [[0, -1], [1, -1], [0, 0], [1, 0], [0, 1]],
  };

  function details(C, R, G, P, Cc) {
    const k = R.k, hw = R.headW, fl = R.faceL, a = R.a;
    const HEADR = [RI.head, RI.muzzle];
    // vincos de músculo (atrás do ombro, virilha) — só sombreiam, não riscam
    const soft = (pts, regs) => curve(pts, (x, y) => toneAt(C, x, y, -1, regs), 0.7);
    soft([[R.cx + R.Bl * 0.15, R.yTop + R.depth * 0.42], [R.cx + R.Bl * 0.13, R.yTop + R.depth * 0.66], [R.cx + R.Bl * 0.16, R.yBot - R.depth * 0.06]], [RI.body]);
    soft([[R.cx - R.Bl * 0.14, R.yTop + R.depth * 0.5], [R.cx - R.Bl * 0.16, R.yTop + R.depth * 0.75], [R.cx - R.Bl * 0.19, R.yBot]], [RI.body]);
    // dobras de pele (zebuínos): barbela e pescoço com vincos verticais em relevo
    const fold = clamp(P.folds * 0.6 + G.dewlap * 0.6 - 0.35, 0, 1);
    if (fold > 0.05 && !R.calf) {
      const nF = Math.round(2 + fold * 3);
      for (let f = 0; f < nF; f++) {
        const u = (f + 0.5) / nF;
        const sx = lerp(R.throat[0], R.brisket[0], u * 0.85) + (hash(f, 1, G.seed) - 0.5) * 2, sy = lerp(R.throat[1], R.brisket[1], u * 0.85) - R.depth * 0.12;
        const len = R.depth * (0.22 + 0.25 * fold) * (0.7 + 0.5 * hash(f, 2, G.seed));
        const pts = [[sx, sy], [sx - 1 - len * 0.12, sy + len * 0.5], [sx - len * 0.05, sy + len]];
        let fl = 0; curve(pts, (x, y) => { toneAt(C, x, y, -1, [RI.dewlap, RI.neck]); if ((fl++ & 3) === 0) toneAt(C, x - 1, y, 1, [RI.dewlap, RI.neck]); }, 0.9);
      }
    }
    // olho: órbita, globo escuro, íris, brilho, pálpebras
    const er = Math.max(1.3, hw * 0.1 * P.eye * (R.calf ? 1.15 : 1)), [ex, ey] = R.eye;
    ellPix(ex, ey, er * 1.9, er * 1.5, -a, (x, y) => toneAt(C, x, y, -1, HEADR));
    ellPix(ex, ey - er * 0.35, er * 1.6, er * 0.9, -a, (x, y) => toneAt(C, x, y, P.hood > 0.5 ? -1 : 0, HEADR));
    const albino = lum(G.eyeColor) > 60;
    ellPix(ex, ey, er, er * 1.05, -a, (x, y, lx, ly) => setOv(C, x, y, albino ? (ly > 0.2 ? G.eyeColor : mul(G.eyeColor, 0.6)) : (ly > 0.25 && lx > -0.2 ? [76, 46, 32] : [22, 16, 16])));
    setOv(C, ex + er * 0.3, ey - er * 0.35, [250, 250, 246]);
    if (er > 2.2) setOv(C, ex + er * 0.3 + 1, ey - er * 0.35, [230, 230, 226]);
    if (er > 3) setOv(C, ex - er * 0.4, ey + er * 0.4, [120, 90, 70]);
    curve([[ex - er * 1.2, ey - er * 0.6], [ex, ey - er * 1.25], [ex + er * 1.2, ey - er * 0.5]], (x, y) => { const i = Math.round(y) * C.W + Math.round(x); if (C.reg[i] === RI.head && !C.ov[i * 4 + 3]) C.tone[i] = -1; }, 0.5);
    curve([[ex - er * 0.8, ey + er * 1.15], [ex + er * 0.9, ey + er * 1.05]], (x, y) => toneAt(C, x, y, 1, HEADR), 0.5);
    // narinas e boca
    const nr = Math.max(0.9, hw * 0.06);
    const dark = mul(G.muzzleColor, 0.3);
    R.nostrils.forEach(([nx, ny], i) => {
      ellPix(nx, ny, nr * (i ? 0.8 : 1.05), nr * 1.45, -a + (i ? 0.5 : -0.5), (x, y) => setOv(C, x, y, dark));
      toneAt(C, nx, ny - nr * 1.6, 1, [RI.muzzle, RI.head]);
    });
    curve(R.mouth, (x, y) => { const i = Math.round(y) * C.W + Math.round(x); if (C.a[i] && C.tone[i] >= 0) C.tone[i] = -1; }, 0.5);
    // marca de nascença na testa
    if (G.mark && MARKS[G.mark]) {
      const col = G.mark === 'estrela' ? [255, 226, 80] : (G.mark === 'bandeirinha' ? [230, 70, 70] : [244, 120, 150]);
      const [mx, my] = R.at(0.2, 0.08), sc = Math.max(1, Math.round(hw / 14));
      MARKS[G.mark].forEach(([dx, dy]) => { for (let u = 0; u < sc; u++) for (let v = 0; v < sc; v++) setOv(C, mx + dx * sc + u, my + dy * sc + v, col); });
    }
    // pelo longo: franja na testa + fios pendurados nas bordas de baixo + mechas internas
    if (G.shaggy > 0) {
      const seed = G.seed | 0;
      for (let y = 0; y < C.H; y++) for (let x = 0; x < C.W; x++) {
        const i = y * C.W + x;
        if (!C.a[i] || C.tone[i] < 0 || C.ov[i * 4 + 3]) continue;
        const rg = C.reg[i];
        if (rg === RI.hoof || rg === RI.horn || rg === RI.muzzle || rg === RI.udder) continue;
        const sv = vnoise(x / 1.1, y / 3.6, seed + 21);
        if (sv > 0.66) C.tone[i] = Math.min(4, C.tone[i] + 1); else if (sv < 0.28) C.tone[i] = Math.max(0, C.tone[i] - 1);
      }
      for (let x = 1; x < C.W - 1; x++) for (let y = C.H - 2; y > 0; y--) {
        const i = y * C.W + x;
        if (C.tone[i] !== -2) continue;
        const up = i - C.W;
        if (!C.a[up] || C.tone[up] < 0 || C.reg[up] === RI.hoof || C.reg[up] === RI.horn) continue;
        if (hash(x, y, seed) < 0.55) {
          const n = 1 + Math.floor(hash(x, y, seed + 1) * 3 * G.shaggy / 0.3);
          const col = [C.base[up * 3], C.base[up * 3 + 1], C.base[up * 3 + 2]];
          for (let d = 0; d < n && y + d < R.gy; d++) { const j = i + d * C.W; C.a[j] = 1; C.base[j * 3] = col[0]; C.base[j * 3 + 1] = col[1]; C.base[j * 3 + 2] = col[2]; C.tone[j] = 1; C.reg[j] = C.reg[up]; C.ov[j * 4 + 3] = 0; }
          const j = i + n * C.W; if (y + n < R.gy && !C.a[j]) { C.a[j] = 1; C.tone[j] = -2; }
        }
      }
      // franja sobre a testa e um pouco do olho
      const fr = R.at(0.1, 0);
      for (let s = -4; s <= 4; s++) {
        const b = R.at(0.12, s * 0.1), len = fl * (0.28 + 0.08 * hash(s + 9, 3, seed));
        curve([b, [b[0] + Math.sin(a) * len + s * 0.3, b[1] + Math.cos(a) * len]], (x, y, t) => {
          const i = Math.round(y) * C.W + Math.round(x);
          if (!C.a[i] || C.reg[i] !== RI.head) return;
          C.base[i * 3] = G.baseColor[0]; C.base[i * 3 + 1] = G.baseColor[1]; C.base[i * 3 + 2] = G.baseColor[2]; C.ov[i * 4 + 3] = 0;
          C.tone[i] = t > 0.85 ? 1 : (s % 2 ? 3 : 2);
        }, 0.5);
      }
      void fr;
    }
    // ---- acessórios
    const acc = G.acc || {};
    if (acc.manta) {
      const col = hex(acc.manta), trim = [236, 206, 90];
      ellPix(R.cx - R.Bl * 0.02, R.yTop + R.depth * 0.3, R.Bl * 0.27, R.depth * 0.42, 0, (x, y, lx, ly, d) => {
        const i = y * C.W + x;
        if (!C.a[i] || (C.reg[i] !== RI.body && C.reg[i] !== RI.hump) || C.tone[i] < -1 || C.lay[i] !== 4) return;
        const c = d > 0.8 || ly > 0.62 ? trim : col;
        C.base[i * 3] = c[0]; C.base[i * 3 + 1] = c[1]; C.base[i * 3 + 2] = c[2];
        if (ly > 0.88 || d > 0.97) C.tone[i] = -1;
      });
    }
    if (acc.coleira || acc.sino) {
      const col = acc.coleira ? hex(acc.coleira) : [110, 70, 40], th = Math.max(1.6, k * 0.16);
      const [c0, c1] = R.collar;
      curve([c0, c1], (x, y) => {
        for (let d = -th / 2; d <= th / 2; d += 0.5) {
          const px = Math.round(x + d * 0.8), py = Math.round(y + d * 0.2), i = py * C.W + px;
          if (!C.a[i] || C.ov[i * 4 + 3] || ![RI.neck, RI.dewlap, RI.hump, RI.body].includes(C.reg[i]) || C.tone[i] < -1) continue;
          C.base[i * 3] = col[0]; C.base[i * 3 + 1] = col[1]; C.base[i * 3 + 2] = col[2];
          if (Math.abs(d) > th / 2 - 0.5) C.tone[i] = Math.max(0, C.tone[i] - 1);
        }
      }, 0.4);
      if (acc.sino) blob(C, c1[0] + 0.5, c1[1] + Math.max(2, k * 0.25), Math.max(1.8, k * 0.2), Math.max(2.2, k * 0.25), [236, 196, 70]);
    }
    const [ebx, eby] = R.earBase;
    if (acc.brinco) blob(C, ebx - k * 0.45, eby + k * 0.25, Math.max(1.2, k * 0.12), Math.max(1.6, k * 0.16), [250, 214, 40]);
    if (acc.fita) { blob(C, ebx - k * 0.1, eby - k * 0.15, Math.max(1.2, k * 0.12), Math.max(1.4, k * 0.14), [236, 90, 150], 0.6); blob(C, ebx + k * 0.22, eby - k * 0.05, Math.max(1.2, k * 0.12), Math.max(1.4, k * 0.14), [236, 90, 150], -0.6); }
    if (acc.gorro || acc.chapeu) {
      const [px, py] = R.poll;
      if (acc.gorro) { blob(C, px - hw * 0.1, py - hw * 0.25, hw * 0.4, hw * 0.3, [210, 40, 40], -0.4); blob(C, px - hw * 0.55, py - hw * 0.5, hw * 0.12, hw * 0.12, [245, 245, 245]); blob(C, px, py - hw * 0.02, hw * 0.5, hw * 0.1, [245, 245, 245]); }
      else { blob(C, px, py - hw * 0.05, hw * 0.75, hw * 0.12, [226, 196, 110]); blob(C, px, py - hw * 0.28, hw * 0.38, hw * 0.24, [226, 196, 110]); blob(C, px, py - hw * 0.13, hw * 0.38, hw * 0.06, [190, 60, 50]); }
    }
  }

  // ======================================================================
  // RENDER
  // ======================================================================
  function render(a, G, opts) {
    opts = opts || {};
    const [W, H] = opts.size || STYLE.canvas, gy = H - STYLE.groundPad;
    const P = anatomy(a, G), Cc = colors(G);
    let k = STYLE.pxPerUnit * (opts.scale || 1);
    // enquadramento: mesma densidade para todos; só reduz se não couber
    let built, minX, maxX, minY;
    for (let pass = 0; pass < 3; pass++) {
      built = build(G, P, k, gy, 0);
      minX = Infinity; maxX = -Infinity; minY = Infinity;
      Object.values(built.L).forEach(arr => arr.forEach(s => { const b = bbox(s); minX = Math.min(minX, b[0]); maxX = Math.max(maxX, b[2]); minY = Math.min(minY, b[1]); }));
      const f = Math.min(1, (W - 8) / (maxX - minX), (gy - 4) / (gy - minY));
      if (f >= 0.999) break;
      k *= f * 0.98;
    }
    const cx = Math.round(W / 2 - (minX + maxX) / 2);
    built = build(G, P, k, gy, cx);
    const { L, ref } = built;
    const R = Object.assign(ref, { P });
    const C = newCanvasBuf(W, H);
    const clip = gy - 1;
    const order = [['farLegs', { far: true }], ['tail', {}], ['farHorn', { far: true }], ['farEar', { far: false }], ['main', {}], ['nearEar', {}], ['nearHorn', {}]];
    order.forEach(([name, o], idx) => {
      const shapes = L[name];
      if (!shapes.length) return;
      const Lr = rasterLayer(shapes, W, H, clip);
      compose(C, Lr, shapes, R, G, Cc, Object.assign({ id: idx }, o));
    });
    details(C, R, G, P, Cc);
    const px = resolve(C);
    // sombra no chão
    if (!opts.noShadow) {
      const sc = STYLE.shadow;
      ellPix(cx - R.Bl * 0.01, gy - 0.2, R.Bl * 0.56, Math.max(2, R.Wh * 0.05), 0, (x, y) => {
        if (x < 0 || y < 0 || x >= W || y >= H) return;
        const i = (y * W + x) * 4;
        if (px[i + 3]) return;
        px[i] = sc[0]; px[i + 1] = sc[1]; px[i + 2] = sc[2]; px[i + 3] = sc[3];
      });
    }
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    cv.getContext('2d').putImageData(new ImageData(px, W, H), 0, 0);
    return { canvas: cv, anatomy: P, frame: { k, gy, cx } };
  }

  // canvas ampliado por inteiro (vizinho mais próximo) e recortado no animal
  function upscale(cv, z, crop) {
    let sx = 0, sy = 0, w = cv.width, h = cv.height;
    if (crop) {
      const d = cv.getContext('2d').getImageData(0, 0, w, h).data;
      let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 100) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      if (x1 >= x0) { sx = Math.max(0, x0 - crop); sy = Math.max(0, y0 - crop); w = Math.min(cv.width, x1 + crop + 1) - sx; h = Math.min(cv.height, y1 + crop + 1) - sy; }
    }
    const o = document.createElement('canvas');
    o.width = w * z; o.height = h * z;
    const g = o.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(cv, sx, sy, w, h, 0, 0, w * z, h * z);
    return o;
  }

  window.Bovine = { STYLE, PROFILES, BASE, VAR, profileFor, anatomy, build, render, upscale, ramp };
})();
