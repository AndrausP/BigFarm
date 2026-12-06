// RASCUNHO (não testado) — renderizador de bovinos baseado no MOLDE da Nelore de referência.
// Para usar: substitua js/bovine.js por este arquivo e inclua js/cattle-template.js ANTES dele
// (no index.html e no dev/galeria.html). API igual: Bovine.render(a, G) → { canvas }.
//
// Ideia: a referência convertida para a grade real (proper-pixel-art) vira um molde de pixels com rótulos
// (pelagem, contorno, chifre, focinho, casco, vassoura, olho, orelha…), gerado por tools/build_template.py.
// A genética (Genome.phenotype → G) e o perfil da raça (pela pureza herdada) transformam o molde:
//   1. COR      → repinta cada região mantendo a luz/sombra/clusters exatos da referência (mapeia o tom
//                 do pixel na rampa da cor genética). Padrões: malhado, cara branca, faixa, tigrado, ruão,
//                 pintado, cabeça escura, zebuíno escurecido no touro, lama.
//   2. FORMA    → cupim (abaixa/levanta colunas), barbela (sobe a borda de baixo), comprimento de perna
//                 (linhas), comprimento de corpo (colunas), chifres (apaga os do molde e desenha pelos genes),
//                 orelha caída longa (Gir), úbere, osso do quadril.
//   3. DETALHES → acessórios, marca de nascença, pelo longo, sombra no chão.
(function () {
  'use strict';
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const mul = (a, f) => [a[0] * f, a[1] * f, a[2] * f];
  const lum = c => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  const hex = h => { if (Array.isArray(h)) return h; const n = parseInt(String(h || '#888888').replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  function hash(x, y, s) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 982451653); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vnoise(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return lerp(lerp(hash(xi, yi, s), hash(xi + 1, yi, s), u), lerp(hash(xi, yi + 1, s), hash(xi + 1, yi + 1, s), u), v); }
  const fbm2 = (x, y, s) => (vnoise(x, y, s) + 0.5 * vnoise(x * 2.03 + 7.1, y * 2.03 + 3.3, s + 1)) / 1.5;
  function rng(seed) { let a = (Math.imul(seed | 0, 2654435761) >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ===== estilo da referência: contorno escuro, rampa de 5 tons (sombra fria, luz quente)
  const STYLE = { outline: [26, 20, 22], cool: [66, 56, 100], warm: [255, 246, 226], pad: { l: 14, r: 22, t: 22, b: 4 }, extraW: 30, extraH: 14 };
  function ramp(c) {
    const L = lum(c) / 255;
    if (L < 0.17) return [mix(c, [8, 6, 10], 0.5), mix(c, [12, 10, 14], 0.15), mix(c, [70, 72, 90], 0.12), mix(c, [96, 98, 120], 0.3), mix(c, [150, 154, 176], 0.42)];
    if (L > 0.72) return [mix(mul(c, 0.5), STYLE.cool, 0.2), mix(mul(c, 0.68), STYLE.cool, 0.12), mix(mul(c, 0.84), STYLE.cool, 0.05), mul(c, 0.95), mix(c, STYLE.warm, 0.3)];
    return [mix(mul(c, 0.45), STYLE.cool, 0.22), mix(mul(c, 0.68), STYLE.cool, 0.1), mul(c, 0.88), c, mix(c, STYLE.warm, 0.3)];
  }
  const rampAt = (R, t) => { t = clamp(t, 0, 1) * 4; const i = Math.min(3, Math.floor(t)); return mix(R[i], R[i + 1], t - i); };

  // ===== perfis de raça (proporção relativa ao molde Nelore = 1)
  const BASE = { legLen: 1, bodyLen: 1, earLop: 0, muzzleRing: 0, hipBone: 0 };
  const PROFILES = {
    Nelore: {}, Angus: { legLen: 0.82, bodyLen: 0.94 }, Holandesa: { legLen: 0.98, bodyLen: 1.06, hipBone: 1 },
    Hereford: { legLen: 0.82, bodyLen: 0.97 }, Jersey: { legLen: 0.92, bodyLen: 0.97, muzzleRing: 1, hipBone: 1 },
    Gir: { legLen: 0.95, bodyLen: 0.98, earLop: 1 }, Highland: { legLen: 0.74, bodyLen: 0.93 }, Dexter: { legLen: 0.66, bodyLen: 0.94 },
    'Charolês': { legLen: 0.88, bodyLen: 1.04 }, Simental: { legLen: 0.88, bodyLen: 1.03 }, Brahman: { legLen: 1.02, earLop: 0.55 },
    'Belted Galloway': { legLen: 0.8, bodyLen: 0.95 }, 'Azul Belga': { legLen: 0.86, bodyLen: 1.02 }, Wagyu: { legLen: 0.9, bodyLen: 0.98 },
    'Texas Longhorn': { legLen: 0.98, bodyLen: 1.02, hipBone: 0.6 }, Watusi: { legLen: 1.02, bodyLen: 0.98 }, Selvagem: { legLen: 0.92 },
  };
  const VAR = { legLen: 0.03, bodyLen: 0.03 };
  function profileFor(purity) {
    const keys = Object.keys(BASE), out = {}; let tot = 0;
    keys.forEach(k => { out[k] = 0; });
    Object.entries(purity || {}).forEach(([b, w]) => { if (!(w > 0)) return; const p = PROFILES[b] || {}; tot += w; keys.forEach(k => { out[k] += (p[k] ?? BASE[k]) * w; }); });
    if (!tot) return Object.assign({}, BASE);
    keys.forEach(k => { out[k] /= tot; });
    return out;
  }
  function anatomy(a, G) {
    const P = profileFor(a && a.purity), r = rng((G.seed || 1) * 7919 + 13);
    Object.keys(VAR).forEach(k => { P[k] *= 1 + (r() * 2 - 1) * VAR[k]; });
    return P;
  }

  // ===== molde
  const LB = { none: 0, coat: 1, outline: 2, horn: 3, muzzle: 4, hoof: 5, switch: 6, eye: 7, earIn: 8, skin: 9, eyeHi: 10 };
  let TPL = null;
  function tpl() {
    if (TPL) return TPL;
    const T = window.CATTLE_TEMPLATE;
    const dec = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
    const rgba = dec(T.rgba), lab = dec(T.lab), W = T.w, H = T.h;
    const st = {};
    for (let i = 0; i < W * H; i++) { const l = lab[i]; if (!l) continue; (st[l] = st[l] || []).push(0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]); }
    const range = {};
    Object.keys(st).forEach(l => { const a = st[l].sort((x, y) => x - y); range[l] = [a[Math.floor(a.length * 0.02)], a[Math.floor(a.length * 0.98)] + 0.01]; });
    const top = new Int16Array(W).fill(-1);
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (lab[y * W + x]) { top[x] = y; break; }
    TPL = { W, H, rgba, lab, range, box: T.box, top };
    return TPL;
  }

  // ===== padrões de pelagem (coordenadas do molde; ver grade-coordenadas.png)
  const WHITE = [238, 233, 226];
  const inBox = (b, x, y) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
  function isHead(x, y) { const dx = (x - 151) / 16.5, dy = (y - 33) / 19; return dx * dx + dy * dy < 1 && !(x < 136 && y > 40); }
  function isLeg(T, x, y) { const B = T.box; return y > 74 && (inBox(B.nearHind, x, y) || inBox(B.farHind, x, y) || inBox(B.farFore, x, y) || inBox(B.nearFore, x, y)); }
  function bodyV(T, x, y) { const t = T.top[x] < 0 ? 30 : T.top[x]; return (y - t) / Math.max(10, 80 - t); }
  function coatColor(T, G, x, y) {
    const seed = Math.floor(G.seed * 7) + 3, head = isHead(x, y), leg = isLeg(T, x, y), v = bodyV(T, x, y);
    const j = (vnoise(x * 0.12, y * 0.12, seed + 4) - 0.5) * 0.16;
    let c = G.baseColor;
    const sc = G.spotScale * 1.6, n = fbm2(x / sc + 13, y / sc + 7, seed), thr = 0.78 - G.spotAmount * 0.5;
    if (G.piebald && n > thr) c = G.spotColor;
    if (G.brindle && !head && c !== WHITE && Math.sin(x * 0.55 + vnoise(x * 0.08, y * 0.08, seed + 9) * 6) > 0.45) c = G.stripeColor;
    if (head) {
      if (G.piebald) {
        c = n > thr - G.headDark * 0.45 ? G.spotColor : WHITE;
        const t = clamp((y - 22) / 24, 0, 1), cxl = lerp(150, 158, t);
        if (G.blaze && y > 21 && Math.abs(x - cxl) < 1.2 + t * 1.6) c = WHITE;
      } else c = mix(c, [32, 26, 24], G.headDark * 0.5);
      if (G.faceWhite) c = WHITE;
    }
    if (G.faceWhite) { if (!head && x > 118 && y > 44 && !leg) c = WHITE; if (!head && x > 122 && y < T.top[x] + 4) c = WHITE; }
    if (G.belt && !head && x > 72 + j * 20 && x < 98 + j * 20) c = WHITE;
    if (!leg && !head && G.bellyWhite > 0 && v > 1 - G.bellyWhite * 0.42 + j) c = WHITE;
    if (leg) {
      const vl = (y - 74) / 28;
      if (G.socks > 0 && vl > 1 - G.socks * 0.95 + j) c = WHITE;
      else if (!G.piebald && G.headDark > 0.1) c = mix(c, [40, 30, 26], G.headDark * 0.4 * clamp(vl, 0, 1));
    }
    if (G.speckle && !head && fbm2(x / 2.2, y / 2.2, seed + 5) > 0.7) c = c === WHITE ? G.spotColor : mix(c, WHITE, 0.65);
    if (G.hump > 0.25 && lum(G.baseColor) > 140 && !G.piebald && !G.faceWhite && c !== WHITE && G.male) {
      const fx = (x - 116) / 22, fy = (y - 24) / 30;
      c = mix(c, [96, 94, 98], (Math.exp(-(fx * fx + fy * fy)) * 0.5 + Math.exp(-Math.pow((x - 50) / 14, 2)) * 0.18 + (head ? 0.15 : 0)) * G.hump);
    }
    if (G.roan > 0 && c !== WHITE) {
      c = mix(c, WHITE, G.roan * 0.85);
      if ((x & 1) && hash(x >> 1, Math.floor((y + hash(x >> 1, 0, seed) * 4) / 3), seed + 6) < G.roan * 0.55) c = mix(c, WHITE, 0.45);
    }
    if (G.mud && ((leg && y > 84) || (!head && !leg && v > 0.9)) && fbm2(x / 2.3, y / 2.3, seed + 13) > 0.42) c = mix(c, [98, 70, 44], 0.82);
    return c;
  }

  // ===== render
  function render(a, G, opts) {
    opts = opts || {};
    const T = tpl(), P = anatomy(a, G), { W: TW, H: TH } = T, pad = STYLE.pad;
    const W = TW + pad.l + pad.r + STYLE.extraW, H = TH + pad.t + pad.b + STYLE.extraH;
    let px = new Uint8ClampedArray(W * H * 4), lb = new Uint8Array(W * H);
    const darkSkin = lum(G.muzzleColor) < 110, lightCoat = lum(G.baseColor) > 150;
    const nelGray = Math.abs(G.baseColor[0] - 210) + Math.abs(G.baseColor[1] - 207) + Math.abs(G.baseColor[2] - 200) < 10 && !G.piebald;
    const cols = {
      muzzle: G.muzzleColor, hoof: darkSkin || !(G.piebald || G.faceWhite) ? [70, 60, 60] : [120, 104, 96],
      switch: (G.piebald || G.faceWhite) ? WHITE : (lightCoat && darkSkin ? [62, 54, 54] : mul(G.baseColor, 0.6)),
      earIn: darkSkin ? (lightCoat ? [150, 82, 68] : [96, 64, 64]) : [226, 146, 148], skin: darkSkin ? [120, 70, 50] : [228, 160, 160], horn: G.hornColor,
    };
    const rc = {}, R = (k, c) => rc[k] || (rc[k] = ramp(c));
    const at = (x, y) => (y + pad.t) * W + x + pad.l;
    const get = o => [px[o * 4], px[o * 4 + 1], px[o * 4 + 2], px[o * 4 + 3], lb[o]];
    const set = (o, v) => { px[o * 4] = v[0]; px[o * 4 + 1] = v[1]; px[o * 4 + 2] = v[2]; px[o * 4 + 3] = v[3]; lb[o] = v[4]; };
    const clear = o => set(o, [0, 0, 0, 0, 0]);
    const O = STYLE.outline, putO = (o, c) => set(o, [c[0], c[1], c[2], 255, LB.outline]);

    // 1) COR
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
      const i = y * TW + x, l = T.lab[i];
      if (!l) continue;
      const r0 = T.rgba[i * 4], g0 = T.rgba[i * 4 + 1], b0 = T.rgba[i * 4 + 2];
      const L = 0.299 * r0 + 0.587 * g0 + 0.114 * b0, rg = T.range[l], t = rg ? (L - rg[0]) / (rg[1] - rg[0]) : 0.5;
      let c;
      if (l === LB.outline || l === LB.eye || l === LB.eyeHi) {
        c = [r0, g0, b0];
        if (l === LB.eye && lum(G.eyeColor) > 60) c = rampAt(ramp(G.eyeColor), t);
      } else if (l === LB.coat) {
        const cc = coatColor(T, G, x, y);
        c = (nelGray && cc === G.baseColor) ? [r0, g0, b0] : rampAt(R(cc.join(), cc), t); // Nelore = pixel original
      } else {
        const key = l === LB.muzzle ? 'muzzle' : l === LB.hoof ? 'hoof' : l === LB.switch ? 'switch' : l === LB.earIn ? 'earIn' : l === LB.skin ? 'skin' : 'horn';
        const cc = cols[key];
        c = (nelGray && darkSkin && key !== 'horn') ? [r0, g0, b0] : rampAt(R(key + cc.join(), cc), t);
      }
      set(at(x, y), [c[0], c[1], c[2], 255, l]);
    }

    // 2) FORMA
    if (P.muzzleRing > 0.4) { // anel claro em volta do focinho (Jersey)
      for (let y = 36; y < 52; y++) for (let x = 150; x < 167; x++) {
        const o = at(x, y); if (lb[o] !== LB.coat) continue;
        let near = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) if (lb[at(x + dx, y + dy)] === LB.muzzle) near = true;
        if (near) { const c = rampAt(ramp(mix(WHITE, G.baseColor, 0.3)), 0.75); set(o, [c[0], c[1], c[2], 255, LB.coat]); }
      }
    }
    // cupim: G.hump 0 = dorso reto; touro zebu levanta
    const humpK = clamp(G.hump, 0, 1);
    {
      const x0 = 99, x1 = 125, b0 = T.top[x0 - 1], b1 = T.top[x1 + 1];
      for (let x = x0; x <= x1; x++) {
        const tp = T.top[x], base = lerp(b0, b1, (x - x0) / (x1 - x0)), h = base - tp;
        if (h <= 0) continue;
        const d = Math.round(h * (1 - humpK * (G.male ? 1 : 0.85)) - (G.male ? h * 0.35 * humpK : 0));
        if (d > 0) {
          for (let y = Math.round(base) + 2; y >= tp; y--) { const src = y - d; set(at(x, y), src >= tp ? get(at(x, src)) : [0, 0, 0, 0, 0]); }
          for (let y = tp - 2; y < tp + d; y++) if (y >= 0) clear(at(x, y));
          for (let y = tp; y < tp + d + 3; y++) { const o = at(x, y); if (px[o * 4 + 3]) { if (lb[o] !== LB.outline) putO(o, O); break; } }
        } else if (d < 0) {
          const mid = tp + Math.round(h * 0.6);
          for (let y = tp + d - 1; y < mid; y++) { const src = Math.max(tp, y - d); if (y + pad.t >= 0) set(at(x, y), y < tp + d ? [0, 0, 0, 0, 0] : get(at(x, src > mid ? mid : src))); }
        }
      }
    }
    // barbela: taurino sobe a borda de baixo do pescoço
    const dewK = clamp((G.dewlap - 0.1) / 0.9, 0, 1);
    if (dewK < 0.95) {
      for (let x = 124; x <= 146; x++) {
        let bot = -1; for (let y = 95; y > 40; y--) if (px[at(x, y) * 4 + 3]) { bot = y; break; }
        if (bot < 0) continue;
        const d = Math.round(Math.max(0, bot - lerp(70, 58, (x - 124) / 22)) * (1 - dewK));
        if (d <= 0) continue;
        for (let y = bot - d; y <= bot; y++) set(at(x, y), get(at(x, y + d)));
        for (let y = bot + 1; y <= bot + d; y++) clear(at(x, y));
        for (let y = bot; y > bot - d - 4; y--) { const o = at(x, y); if (px[o * 4 + 3]) { if (lb[o] !== LB.outline) putO(o, O); break; } }
      }
    }
    // chifres: apaga os do molde (e o contorno solto) e redesenha pelos genes
    for (let y = 0; y < 30; y++) for (let x = 128; x < 160; x++) { const o = at(x, y); if (lb[o] === LB.horn) clear(o); }
    for (let y = 0; y < 30; y++) for (let x = 128; x < 160; x++) {
      const o = at(x, y);
      if (lb[o] === LB.outline) { let touch = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = at(x + dx, y + dy); if (px[q * 4 + 3] && lb[q] !== LB.outline) touch = true; } if (!touch) clear(o); }
    }
    for (let y = 0; y < 30; y++) for (let x = 128; x < 160; x++) {
      const o = at(x, y);
      if (px[o * 4 + 3] && lb[o] !== LB.outline) for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0]]) { const q = at(x + dx, y + dy); if (!px[q * 4 + 3]) putO(q, O); }
    }
    const horns = [];
    if (G.hornLen > 0.05) {
      const HL = 9 + 22 * G.hornLen * (1 + 0.5 * G.hornSpread), r0 = 1.4 + 1.6 * (G.hornThick || 0) + 0.5 * Math.min(1, G.hornLen);
      const path = o => {
        switch (G.hornShape) {
          case 'fwd': return [[0, 0], [o * 0.45, -0.18], [o * 0.6, -0.42], [o * 0.42, -0.6]];
          case 'lyre': return [[0, 0], [o * 0.55, -0.05], [o * 0.45, -0.7], [o * 0.75, -0.98]];
          case 'down': return [[0, 0], [o * 0.5, -0.25], [o * 0.85, -0.1], [o * 0.8, 0.22]];
          default: return [[0, 0], [o * 0.38, -0.12], [o * 0.5, -0.45], [o * 0.42, -0.75]];
        }
      };
      horns.push({ base: [151.5, 20.5], side: 1, far: true }, { base: [139.5, 23], side: -1, far: false });
      if (G.fourHorns) horns.push({ base: [150, 24], side: 1, far: true, small: true }, { base: [136, 27], side: -1, far: false, small: true });
      horns.forEach(h => { h.pts = path(h.side); h.L = HL * (h.small ? 0.45 : (h.far ? 0.82 : 1)); h.r0 = r0 * (h.small ? 0.6 : 1); });
    }
    const hornRamp = ramp(G.hornColor), tipRamp = ramp(mix(G.hornColor, [40, 34, 32], lum(G.hornColor) > 120 ? 0.75 : 0.4));
    function drawHorn(h) {
      const Q = h.pts.map(p => [h.base[0] + p[0] * h.L, h.base[1] + p[1] * h.L]), fill = new Map();
      for (let s = 0; s <= 60; s++) {
        const t = s / 60, u = 1 - t;
        const cx = u * u * u * Q[0][0] + 3 * u * u * t * Q[1][0] + 3 * u * t * t * Q[2][0] + t * t * t * Q[3][0];
        const cy = u * u * u * Q[0][1] + 3 * u * u * t * Q[1][1] + 3 * u * t * t * Q[2][1] + t * t * t * Q[3][1];
        const r = Math.max(0.55, h.r0 * (1 - 0.8 * t));
        for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
          const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy) / r;
          if (d > 1) continue;
          const k = y * 1000 + x, prev = fill.get(k), lit = clamp(0.62 - dy / r * 0.45 + dx / r * 0.15 - d * 0.15, 0, 1);
          if (!prev || prev.t < t) fill.set(k, { x, y, t, lit });
        }
      }
      const pts = [...fill.values()];
      pts.forEach(p => { const o = at(p.x, p.y); if (o < 0 || o >= W * H) return; if (h.far && px[o * 4 + 3] && lb[o] !== LB.horn) return; const c = mix(rampAt(hornRamp, p.lit), rampAt(tipRamp, p.lit), Math.pow(p.t, 1.6)); set(o, [c[0], c[1], c[2], 255, LB.horn]); });
      pts.forEach(p => { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = at(p.x + dx, p.y + dy); if (o >= 0 && o < W * H && !px[o * 4 + 3]) putO(o, O); } });
    }
    horns.filter(h => h.far).forEach(drawHorn);
    // orelha longa e caída (Gir/Brahman) por cima da orelha do molde
    if (P.earLop > 0.3) {
      const len = 10 + 9 * P.earLop * (0.3 + 0.5 * G.earSize), wid = 4.2;
      const cR = ramp(coatColor(T, G, 140, 30)), inR = ramp(cols.earIn);
      const base = [136, 30], tip = [129, 30 + len], curl = [134, 31 + len + 1.5], cells = [], key = new Set();
      for (let y = 22; y < 30 + len + 6; y++) for (let x = 120; x < 142; x++) {
        const t = clamp((y - base[1]) / len, 0, 1), cxl = lerp(base[0], tip[0], Math.sin(t * Math.PI / 2)), w = wid * (0.75 + 0.5 * Math.sin(t * Math.PI));
        const inside = Math.abs(x + 0.5 - cxl) < w && y >= base[1] - 3 && y <= tip[1] + 1.5;
        const inCurl = Math.hypot(x + 0.5 - curl[0], (y + 0.5 - curl[1]) * 1.3) < 2.6;
        if (inside || inCurl) { cells.push([x, y, t, (x + 0.5 - cxl) / w, inCurl && !inside]); key.add(x + ',' + y); }
      }
      cells.forEach(([x, y, t, u, c2]) => {
        const lit = clamp(0.7 - t * 0.35 + u * 0.15, 0, 1), inner = !c2 && u > -0.1 && u < 0.6 && t > 0.15 && t < 0.85;
        const c = inner ? rampAt(inR, lit * 0.8) : rampAt(cR, lit);
        set(at(x, y), [c[0], c[1], c[2], 255, LB.coat]);
      });
      cells.forEach(([x, y]) => { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (key.has((x + dx) + ',' + (y + dy))) continue; const o = at(x + dx, y + dy); if (!px[o * 4 + 3] || !isHead(x + dx, y + dy)) putO(o, O); } });
    }
    horns.filter(h => !h.far).forEach(drawHorn);
    // úbere entre as pernas, atrás da perna traseira de cá
    if (!G.male && !G.calf && G.udder > 0.35) {
      const uR = ramp(cols.skin), cx = 70, cy = 79, rx = 4 + 4 * G.udder, ry = 2.5 + 3 * G.udder, cells = [];
      for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 3; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
        const teat = (Math.abs(x + 0.5 - (cx - rx * 0.45)) < 0.8 || Math.abs(x + 0.5 - (cx + rx * 0.4)) < 0.8) && y > cy && y < cy + ry + 2.5;
        if (d < 1 || teat) cells.push([x, y, d < 1 ? clamp(0.8 - (y - cy + ry) / (2 * ry) * 0.7, 0, 1) : 0.3]);
      }
      const near = (x, y) => px[at(x, y) * 4 + 3] && x >= 44 && x <= 60 && y > 70;
      cells.forEach(([x, y, l]) => { if (near(x, y)) return; const o = at(x, y); if (px[o * 4 + 3] && y < 77 && lb[o] !== LB.outline) return; const c = rampAt(uR, l); set(o, [c[0], c[1], c[2], 255, LB.skin]); });
      cells.forEach(([x, y]) => { if (near(x, y)) return; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1]]) { const o = at(x + dx, y + dy); if (!px[o * 4 + 3]) putO(o, O); } });
    }
    // osso do quadril marcado (leiteiras)
    if (P.hipBone > 0.5) for (const hx of [64, 65, 66]) { const tp = T.top[hx], o = at(hx, tp - 1); if (!px[o * 4 + 3]) { set(at(hx, tp), get(at(hx, tp + 1))); putO(o, O); } }
    // comprimento de perna (linhas na canela, y=88) e de corpo (colunas no barril, x=90)
    const legD = clamp(Math.round((P.legLen * G.legLen / 1.12 - 1) * 26), -10, 8);
    const bodyD = clamp(Math.round((P.bodyLen * G.bodyLen / 1.03 - 1) * 90), -14, 14);
    function rows(yCut, d) {
      const n = new Uint8ClampedArray(px.length), m = new Uint8Array(lb.length), Y = yCut + pad.t;
      for (let y = 0; y < H; y++) {
        const sy = y < Y ? y : (d >= 0 ? (y - d < Y ? Y : y - d) : y - d);
        if (sy < 0 || sy >= H) continue;
        n.set(px.subarray(sy * W * 4, (sy + 1) * W * 4), y * W * 4); m.set(lb.subarray(sy * W, (sy + 1) * W), y * W);
      }
      px = n; lb = m;
    }
    function colsShift(xCut, d) {
      const n = new Uint8ClampedArray(px.length), m = new Uint8Array(lb.length), X = xCut + pad.l;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const sx = x <= X ? x : (d >= 0 ? (x - d <= X ? X : x - d) : x - d);
        if (sx < 0 || sx >= W) continue;
        const o = y * W + x, s = y * W + sx;
        n[o * 4] = px[s * 4]; n[o * 4 + 1] = px[s * 4 + 1]; n[o * 4 + 2] = px[s * 4 + 2]; n[o * 4 + 3] = px[s * 4 + 3]; m[o] = lb[s];
      }
      px = n; lb = m;
    }
    if (legD) rows(88, legD);
    if (bodyD) colsShift(90, bodyD);

    // 3) DETALHES
    const sx = x => x + (x > 90 ? bodyD : 0);
    const acc = G.acc || {};
    const paint = (x, y, c, l) => { const o = at(x, y); if (o >= 0 && o < W * H) set(o, [c[0], c[1], c[2], 255, l || LB.coat]); };
    const blob = (cx, cy, rx, ry, col) => {
      const Rm = ramp(col);
      for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = dx * dx + dy * dy;
        if (d < 1) paint(x, y, rampAt(Rm, clamp(0.65 - dy * 0.4 + dx * 0.15, 0, 1)), LB.skin);
        else if (d < 1.7) { const o = at(x, y); if (lb[o] !== LB.skin) putO(o, O); }
      }
    };
    if (acc.manta) {
      const col = hex(acc.manta), trim = [236, 206, 90];
      for (let y = 30; y < 62; y++) for (let x = 66; x < 104 + bodyD; x++) {
        const o = at(x, y); if (lb[o] !== LB.coat) continue;
        const t = T.top[clamp(x - (x > 90 ? bodyD : 0), 0, TW - 1)];
        if (y < t + 1 || y > 58) continue;
        const L = 0.299 * px[o * 4] + 0.587 * px[o * 4 + 1] + 0.114 * px[o * 4 + 2];
        const c = rampAt(ramp(y > 55 || x < 68 || x > 101 + bodyD ? trim : col), clamp(L / 230, 0, 1));
        set(o, [c[0], c[1], c[2], 255, LB.skin]);
      }
    }
    if (acc.coleira || acc.sino) {
      const Rm = ramp(acc.coleira ? hex(acc.coleira) : [110, 70, 40]);
      for (let s = 0; s <= 40; s++) {
        const t = s / 40, x = Math.round(sx(lerp(130, 137, t))), y = Math.round(lerp(31, 55 - 8 * (1 - dewK), t));
        for (const dx of [0, 1, 2]) { const o = at(x + dx, y); if (px[o * 4 + 3] && lb[o] !== LB.outline) { const c = rampAt(Rm, dx === 2 ? 0.25 : 0.75 - t * 0.3); set(o, [c[0], c[1], c[2], 255, LB.skin]); } }
      }
      if (acc.sino) blob(sx(138.5), 58 - 8 * (1 - dewK), 2.4, 2.8, [236, 196, 70]);
    }
    if (acc.brinco) blob(sx(131), 36, 1.3, 1.8, [250, 214, 40]);
    if (acc.fita) { blob(sx(133), 27, 1.6, 1.4, [236, 90, 150]); blob(sx(136.5), 27, 1.6, 1.4, [236, 90, 150]); }
    if (acc.gorro) { blob(sx(147), 14, 6, 4, [210, 40, 40]); blob(sx(140), 9, 1.8, 1.8, [245, 245, 245]); blob(sx(148), 18, 8, 1.6, [245, 245, 245]); }
    if (acc.chapeu) { blob(sx(150), 19, 11, 1.8, [226, 196, 110]); blob(sx(150), 14, 5.5, 4, [226, 196, 110]); blob(sx(150), 17, 5.5, 1, [190, 60, 50]); }
    if (G.mark) {
      const col = G.mark === 'estrela' ? [255, 226, 80] : (G.mark === 'bandeirinha' ? [230, 70, 70] : [244, 120, 150]);
      const pat = G.mark === 'estrela' ? [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]] : G.mark === 'bandeirinha' ? [[0, -1], [1, -1], [0, 0], [1, 0], [0, 1]] : [[-1, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [0, 1]];
      pat.forEach(([dx, dy]) => paint(sx(153) + dx, 25 + dy, col, LB.skin));
    }
    if (G.shaggy > 0) {
      const seed = G.seed | 0;
      for (let x = 1; x < W - 1; x++) for (let y = H - 3; y > 1; y--) {
        const o = y * W + x, up = o - W;
        if (lb[o] !== LB.outline || !px[up * 4 + 3] || lb[up] !== LB.coat || px[(o + W) * 4 + 3] || y > H - pad.b - 16) continue;
        if (hash(x, y, seed) < 0.5) { const n = 1 + Math.floor(hash(x, y, seed + 1) * 3), c = get(up); for (let k = 0; k < n; k++) set(o + k * W, c); putO(o + n * W, O); }
      }
      for (let i = 0; i < W * H; i++) if (lb[i] === LB.coat) { const v = vnoise((i % W) / 1.1, ((i / W) | 0) / 3.4, seed + 21), f = v > 0.68 ? 1.08 : v < 0.28 ? 0.9 : 1; px[i * 4] *= f; px[i * 4 + 1] *= f; px[i * 4 + 2] *= f; }
    }
    if (!opts.noShadow) { // sombra no chão
      let gy = -1; for (let y = H - 1; y > 0 && gy < 0; y--) for (let x = 0; x < W; x++) if (lb[y * W + x] === LB.hoof) { gy = y; break; }
      if (gy > 0) {
        const x0 = 34 + pad.l, x1 = 132 + pad.l + bodyD;
        for (let y = gy - 1; y <= gy + 1; y++) for (let x = x0 - 6; x <= x1 + 6; x++) {
          const t = (x - (x0 + x1) / 2) / ((x1 - x0) / 2 + 6), o = y * W + x;
          if (t * t + ((y - gy) / 1.6) ** 2 >= 1 || px[o * 4 + 3]) continue;
          px[o * 4] = 30; px[o * 4 + 1] = 60; px[o * 4 + 2] = 20; px[o * 4 + 3] = 70;
        }
      }
    }
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    cv.getContext('2d').putImageData(new ImageData(px, W, H), 0, 0);
    return { canvas: cv, anatomy: P };
  }

  function upscale(cv, z, crop) {
    let sx = 0, sy = 0, w = cv.width, h = cv.height;
    if (crop) {
      const d = cv.getContext('2d').getImageData(0, 0, w, h).data;
      let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      if (x1 >= x0) { sx = Math.max(0, x0 - crop); sy = Math.max(0, y0 - crop); w = Math.min(cv.width, x1 + crop + 1) - sx; h = Math.min(cv.height, y1 + crop + 1) - sy; }
    }
    const o = document.createElement('canvas');
    o.width = w * z; o.height = h * z;
    const g = o.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(cv, sx, sy, w, h, 0, 0, w * z, h * z);
    return o;
  }

  window.Bovine = { STYLE, PROFILES, BASE, VAR, profileFor, anatomy, render, upscale, ramp };
})();
