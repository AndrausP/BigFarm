// Art: pixel art 100% procedural (sem arquivos de imagem).
//   Pix       → buffer de pixels com formas (elipse/superelipse, retângulo, linha), contorno seletivo.
//   drawCow   → vaca em camadas a partir do fenótipo G (Genome.phenotype), 3 vistas × poses.
//   drawFarmer, drawObject, drawFence, groundColor... → resto do mundo.
(function () {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const WHITE = [238, 233, 226];

  // ===== ruído
  function hash(x, y, s) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  function fbm(x, y, s) { return vnoise(x, y, s) * 0.62 + vnoise(x * 2.1, y * 2.1, s + 17) * 0.28 + vnoise(x * 4.3, y * 4.3, s + 31) * 0.1; }

  // ===== cor
  const sh = (c, f) => [clamp(c[0] * f, 0, 255) | 0, clamp(c[1] * f, 0, 255) | 0, clamp(c[2] * f, 0, 255) | 0];
  const mix = (a, b, t) => [(a[0] + (b[0] - a[0]) * t) | 0, (a[1] + (b[1] - a[1]) * t) | 0, (a[2] + (b[2] - a[2]) * t) | 0];
  const lite = (c, t) => mix(c, [255, 250, 240], t);
  // 3 tons (estilo pixel art): luz em cima, sombra embaixo
  function tone(c, ny, hi, lo) {
    if (ny < (hi ?? -0.5)) return lite(c, 0.16);
    if (ny > (lo ?? 0.5)) return sh(c, 0.78);
    return c;
  }

  // ===== buffer de pixels
  class Pix {
    constructor(w, h) { this.w = Math.max(1, Math.ceil(w)); this.h = Math.max(1, Math.ceil(h)); this.d = new Uint8ClampedArray(this.w * this.h * 4); }
    put(x, y, c) {
      x = Math.floor(x); y = Math.floor(y);
      if (!c || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      const j = (y * this.w + x) * 4;
      const a = c.length > 3 ? c[3] : 255;
      if (a >= 255 || this.d[j + 3] === 0) { this.d[j] = c[0]; this.d[j + 1] = c[1]; this.d[j + 2] = c[2]; this.d[j + 3] = a; }
      else { const t = a / 255; this.d[j] = this.d[j] + (c[0] - this.d[j]) * t; this.d[j + 1] = this.d[j + 1] + (c[1] - this.d[j + 1]) * t; this.d[j + 2] = this.d[j + 2] + (c[2] - this.d[j + 2]) * t; }
    }
    has(x, y) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false; return this.d[(y * this.w + x) * 4 + 3] > 0; }
    get(x, y) { const j = (y * this.w + x) * 4; return [this.d[j], this.d[j + 1], this.d[j + 2], this.d[j + 3]]; }
    rect(x, y, w, h, c) {
      const x0 = Math.round(x), y0 = Math.round(y), x1 = Math.round(x + w), y1 = Math.round(y + h);
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
        this.put(xx, yy, typeof c === 'function' ? c(xx - x0, yy - y0, xx, yy, x1 - x0, y1 - y0) : c);
      }
    }
    // superelipse |nx|^pw + |ny|^pw <= 1 ; fn(nx, ny, x, y) -> cor
    ell(cx, cy, rx, ry, fn, pw, jag, seed) {
      pw = pw || 2; rx = Math.max(0.5, rx); ry = Math.max(0.5, ry);
      const x0 = Math.floor(cx - rx - 1), x1 = Math.ceil(cx + rx + 1), y0 = Math.floor(cy - ry - 1), y1 = Math.ceil(cy + ry + 1);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        let lim = 1;
        if (jag) lim += (hash(x, y, seed || 0) - 0.5) * jag;
        if (Math.pow(Math.abs(nx), pw) + Math.pow(Math.abs(ny), pw) <= lim) this.put(x, y, typeof fn === 'function' ? fn(nx, ny, x, y) : fn);
      }
    }
    // curva paramétrica pts(t) com espessura th(t)
    stroke(fpt, fth, fc, steps) {
      steps = steps || 24;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, q = fpt(t), r = fth(t);
        const c = typeof fc === 'function' ? fc(t) : fc;
        if (r <= 0.6) this.put(q[0], q[1], c);
        else this.ell(q[0], q[1], r, r, c);
      }
    }
    line(x0, y0, x1, y1, c, th) { this.stroke(t => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t], () => (th || 1) / 2, c, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) + 1); }
    // contorno seletivo: pixel vazio vizinho de pintado recebe a cor do vizinho escurecida
    outline(f) {
      f = f ?? 0.4;
      const src = new Uint8ClampedArray(this.d);
      const W = this.w, H = this.h;
      const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? -1 : (y * W + x) * 4;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const j = (y * W + x) * 4;
        if (src[j + 3] > 0) continue;
        let best = -1;
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const k = at(x + dx, y + dy);
          if (k >= 0 && src[k + 3] > 200) { best = k; break; }
        }
        if (best >= 0) {
          this.d[j] = src[best] * f * 0.9; this.d[j + 1] = src[best + 1] * f * 0.85; this.d[j + 2] = src[best + 2] * f + 8; this.d[j + 3] = 255;
        }
      }
    }
    canvas() {
      const cv = document.createElement('canvas');
      cv.width = this.w; cv.height = this.h;
      cv.getContext('2d').putImageData(new ImageData(this.d, this.w, this.h), 0, 0);
      return cv;
    }
  }

  // ======================================================================
  // VACA
  // ======================================================================
  function cowGeom(G) {
    const s = clamp(G.height / 4.1, 0.42, 2.6) * (G.zoom || 1); // zoom: retrato em alta resolução
    const hs = G.calf ? 1.3 : 1;
    return {
      s,
      bodyL: 20 * G.bodyLen * s, bodyH: 10 * G.bulk * s, bodyW: 11 * G.bulk * s,
      legH: 6 * G.legLen * s * (G.calf ? 1.1 : 1),
      headL: 7.6 * s * hs, headH: 6.2 * s * hs, headW: 6.6 * s * hs,
      horn: G.hornLen > 0.04 ? G.hornLen * 7 * s : 0,
    };
  }

  // padrão da pelagem. region: body|head|leg|ear|neck. (bx,by) em unidades de vaca (px/s); u: 0 traseira→1 frente; v: 0 topo→1 baixo
  function coat(G, region, bx, by, u, v, x, y) {
    const seed = Math.floor(G.seed * 7) + 3;
    let c = G.baseColor;
    const sc = G.spotScale * 0.6;
    const n = fbm(bx / sc + 13, by / sc + 7, seed);
    if (G.piebald) {
      const thr = 0.72 - G.spotAmount * 0.5;
      if (n > thr) c = G.spotColor;
    } else if (n > 0.66) c = G.spotColor;
    if (G.brindle && region !== 'head' && c !== WHITE) {
      if (Math.sin(bx * 1.5 + vnoise(bx * 0.25, by * 0.25, seed + 9) * 6) > 0.4) c = G.stripeColor;
    }
    if (region === 'head' || region === 'ear') {
      if (G.piebald) c = (n > 0.72 - G.spotAmount * 0.5 - G.headDark * 0.45 || region === 'ear') ? G.spotColor : WHITE;
      else c = mix(c, [25, 22, 22], G.headDark * 0.6);
      if (G.faceWhite && region === 'head') c = WHITE;
    }
    if (region === 'neck' && G.faceWhite && v < 0.28) c = WHITE;
    if (region === 'neck' && G.faceWhite && v > 0.7) c = WHITE;
    const j = (vnoise(bx * 0.4, by * 0.4, seed + 4) - 0.5) * 0.12;
    if (G.belt && region === 'body' && u > 0.36 + j && u < 0.6 + j) c = WHITE;
    if (region === 'body' && G.bellyWhite > 0 && v > 1 - G.bellyWhite * 0.62 + j) c = WHITE;
    if (region === 'leg' && G.socks > 0 && v > 1 - G.socks * 0.8 + j) c = WHITE;
    if (G.speckle && region !== 'head' && hash(Math.floor(bx / 1.4), Math.floor(by / 1.4), seed + 5) < 0.07) c = c === WHITE ? G.spotColor : mix(c, WHITE, 0.6);
    // no retrato ampliado, o sorteio por pixel vira "fio": célula estreita e comprida (senão vira chuvisco)
    const zk = G.zoom || 1, hx = x, hy = zk > 1.5 ? Math.floor((y + hash(x, 0, seed) * 3 * zk) / (0.7 * zk)) : y; // fio de 1 px de largura, fileiras desencontradas
    if (G.roan > 0 && hash(hx, hy, seed + 6) < G.roan * 0.95 && c !== WHITE) c = mix(c, WHITE, 0.55);
    if (G.mud && (region === 'leg' || (region === 'body' && v > 0.72)) && hash(hx, hy, seed + 13) < 0.55) c = mix(c, [104, 74, 44], 0.75);
    return c;
  }

  function hoofColor(G) { return G.baseColor[0] > 240 && G.eyeColor[0] > 100 ? [196, 176, 164] : [58, 48, 44]; }

  function hornPath(shape, L, bx, by, sgn, spread, side) {
    const k = side ? 1 : (0.6 + spread * 0.8);
    switch (shape) {
      case 'fwd': return t => side ? [bx + L * 0.9 * t, by - L * 0.45 * Math.sin(t * 2.4)] : [bx + sgn * L * k * 0.62 * t, by - L * 0.3 * t + L * 0.45 * t * t];
      case 'lyre': return t => side ? [bx + L * 0.3 * Math.sin(t * 3), by - L * t] : [bx + sgn * L * k * 0.55 * Math.sin(t * 2.3), by - L * 0.85 * t];
      case 'down': return t => side ? [bx + L * 0.75 * t, by - L * 0.12 * t + L * 0.42 * t * t] : [bx + sgn * L * k * 0.66 * t, by - L * 0.1 * t + L * 0.5 * t * t];
      default: return t => side ? [bx + L * 0.4 * Math.sin(t * 1.3), by - L * t] : [bx + sgn * L * k * 0.58 * t, by - L * 0.8 * Math.sin(t * 1.25)];
    }
  }
  function drawHorns(p, G, g, bx, by, sgn, side, far) {
    if (!g.horn) return;
    const L = g.horn, s = g.s;
    const base = far ? sh(G.hornColor, 0.75) : G.hornColor;
    const tip = sh(G.hornColor, 0.55);
    const thick = Math.max(0.6, 0.95 * s * (1 + 0.9 * (G.hornThick || 0)));
    p.stroke(hornPath(G.hornShape, L, bx, by, sgn, G.hornSpread, side), t => thick * (1 - t * 0.55), t => t > 0.75 ? tip : (t < 0.3 ? lite(base, 0.1) : base), Math.ceil(L * 3) + 4);
    if (G.fourHorns) p.stroke(hornPath('up', L * 0.5, bx - sgn * 1.2 * s, by + 0.6 * s, sgn, G.hornSpread * 0.5, side), t => thick * 0.8 * (1 - t * 0.5), base, Math.ceil(L * 2) + 3);
  }

  function legCol(p, G, x, top, bot, w, far, s, bodyRef) {
    const hoof = hoofColor(G), hh = Math.max(1, Math.round(0.9 * s));
    const h = bot - top;
    p.rect(x - w / 2, top, w, h, (lx, ly, X, Y) => {
      if (ly >= h - hh) return far ? sh(hoof, 0.8) : hoof;
      let c = coat(G, 'leg', (X - bodyRef) / s, Y / s, 0.5, ly / h, X, Y);
      if (far) c = sh(c, 0.72);
      else if (lx === Math.round(w) - 1) c = sh(c, 0.84);
      else if (lx === 0 && w > 2) c = lite(c, 0.08);
      return c;
    });
  }

  // vista de LADO (virada para a direita)
  // ===== camada de detalhe do retrato (só quando G.zoom > 1,5): textura de pelo + volume nas bordas
  function furPass(p, G) {
    const k = G.zoom || 1, W = p.w, H = p.h, d = p.d, N = W * H;
    // distância até a borda (chamfer 2 passadas) → sombra de volume perto do contorno
    const dist = new Float32Array(N);
    for (let i = 0; i < N; i++) dist[i] = d[i * 4 + 3] > 0 ? 1e6 : 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!dist[i]) continue; const a = x > 0 ? dist[i - 1] + 1 : 0, b = y > 0 ? dist[i - W] + 1 : 0; dist[i] = Math.min(dist[i], a, b); }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (!dist[i]) continue; const a = x < W - 1 ? dist[i + 1] + 1 : 0, b = y < H - 1 ? dist[i + W] + 1 : 0; dist[i] = Math.min(dist[i], a, b); }
    const seed = Math.floor(G.seed * 13) + 5, rim = 2.2 * k, hair = 0.07 + 0.1 * (G.shaggy || 0);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, j = i * 4;
      if (d[j + 3] === 0) continue;
      // fios de pelo: ruído esticado na vertical + grão fino
      const nz = vnoise(x / (0.55 * k), y / (2.4 * k), seed) - 0.5;
      let f = 1 + hair * 2 * nz + 0.05 * (hash(x, y, seed + 3) - 0.5);
      const add = 26 * hair * 2 * nz; // parte aditiva: o pelo aparece também em cores escuras
      // bordas mais escuras (oclusão), luz vinda de cima
      const e = Math.max(0, 1 - dist[i] / rim);
      f *= 1 - 0.22 * e * e;
      if (y > 0 && d[j - W * 4 + 3] === 0 && dist[i] < k * 0.8) f *= 1.12;
      const lift = (1 - e) * add;
      d[j] = Math.max(0, Math.min(255, d[j] * f + lift)); d[j + 1] = Math.max(0, Math.min(255, d[j + 1] * f + lift)); d[j + 2] = Math.max(0, Math.min(255, d[j + 2] * f + lift));
    }
  }

  function cowSide(G, pose, frame) {
    const g = cowGeom(G), s = g.s;
    const W = Math.ceil(g.bodyL + g.headL * 2 + g.horn * 0.9 + 12 * s + 6);
    const H = Math.ceil(g.legH + g.bodyH + g.headH * 1.2 + g.horn + G.hump * 4 * s + 8);
    const p = new Pix(W, H);
    const gy = H - 2, lie = pose === 'lie', eat = pose === 'eat';
    const legH = lie ? 0 : g.legH;
    const rx = g.bodyL / 2, ry = g.bodyH / 2;
    const bcx = W / 2 - g.headL * 0.35, bcy = lie ? gy - ry * 0.95 : gy - legH - ry;
    const sw = pose === 'walk' ? (frame ? 1 : -1) * Math.max(1, 1.5 * s) : 0;
    const lw = Math.max(2, Math.round(2.5 * s * Math.sqrt(G.bulk)));
    const legTop = bcy + ry * 0.2;
    const frontX = bcx + rx * 0.6, backX = bcx - rx * 0.62, farOff = Math.max(1, 1.6 * s);
    const top = bcy - ry, left = bcx - rx;
    const bodyFn = region => (nx, ny, x, y) => {
      const u = (x + 0.5 - left) / (2 * rx), v = (y + 0.5 - top) / (2 * ry);
      return tone(coat(G, region, (x - bcx) / s, (y - bcy) / s, u, v, x, y), v * 2 - 1, -0.55, 0.55);
    };
    const jag = G.shaggy * 1.1;

    if (!lie) {
      legCol(p, G, frontX + farOff - sw, legTop, gy - 1, lw, true, s, bcx);
      legCol(p, G, backX + farOff + sw, legTop, gy - 1, lw, true, s, bcx);
    }
    // corpo = tronco + garupa + peito (músculo aumenta garupa)
    p.ell(bcx, bcy, rx, ry, bodyFn('body'), 2.6, jag, 11);
    p.ell(bcx - rx * 0.55, bcy - ry * 0.08, rx * 0.5, ry * (1.02 + G.muscle * 0.14), bodyFn('body'), 2, jag, 12);
    p.ell(bcx + rx * 0.5, bcy - ry * 0.02, rx * 0.5, ry * (1 + G.muscle * 0.08), bodyFn('body'), 2, jag, 13);
    if (G.hump > 0.08) p.ell(bcx + rx * 0.42, bcy - ry * 0.92, 3.4 * s * (0.6 + G.hump * 0.5), 1 + 2.8 * s * G.hump, bodyFn('body'), 2);
    if (lie) {
      p.ell(bcx + rx * 0.55, gy - 0.5 * s, 2.2 * s, 1.1 * s, hoofColor(G));
      p.ell(bcx - rx * 0.6, gy - 0.5 * s, 2.2 * s, 1.1 * s, hoofColor(G));
    }
    if (!lie && G.udder > 0.15) {
      const ux = bcx - rx * 0.36, uy = bcy + ry * 0.95;
      p.ell(ux, uy, 2.4 * s * Math.sqrt(G.udder) + 0.6, 1.5 * s * G.udder + 0.7, (nx, ny) => tone([232, 164, 166], ny, -0.3, 0.4));
      p.put(ux - 1 * s, uy + 1.5 * s * G.udder + 0.8, [190, 120, 124]);
      p.put(ux + 1 * s, uy + 1.5 * s * G.udder + 0.8, [190, 120, 124]);
    }
    if (!lie) {
      legCol(p, G, frontX + sw, legTop, gy, lw, false, s, bcx);
      legCol(p, G, backX - sw, legTop, gy, lw, false, s, bcx);
    }
    // pescoço + barbela + cabeça
    const hl = g.headL, hh = g.headH;
    let hcx, hcy;
    if (eat) { hcx = bcx + rx + hl * 0.25; hcy = gy - hh * 0.55; }
    else if (lie) { hcx = bcx + rx + hl * 0.2; hcy = bcy - ry * 0.55; }
    else { hcx = bcx + rx + hl * 0.28; hcy = bcy - ry * 0.72; }
    const neckFn = (nx, ny, x, y) => tone(coat(G, 'neck', (x - bcx) / s, (y - bcy) / s, 1, (y + 0.5 - top) / (2 * ry), x, y), ny, -0.5, 0.55);
    if (eat) p.ell(bcx + rx * 0.9, bcy + ry * 0.05, 3.3 * s, ry * 0.85, neckFn, 2, jag, 14);
    else p.ell(bcx + rx * 0.82, bcy - ry * 0.3, 3.3 * s, ry * 0.68, neckFn, 2, jag, 14);
    if (!eat) p.ell(bcx + rx * 0.9, bcy + ry * 0.38, 1.8 * s, (0.8 + 2.2 * G.dewlap) * s, neckFn, 2);
    const earX = hcx - hl * 0.4, earY = hcy - hh * 0.22 + G.earDroop * hh * 0.5;
    const earFn = (nx, ny, x, y) => tone(coat(G, 'ear', (x - bcx) / s, (y - bcy) / s, 1, 0.3, x, y), ny, -0.3, 0.4);
    drawHorns(p, G, g, hcx - hl * 0.16 - 1, hcy - hh * 0.46, 1, true, true);
    const headFn = (nx, ny, x, y) => {
      const uh = (x + 0.5 - (hcx - hl / 2)) / hl, vh = (y + 0.5 - (hcy - hh / 2)) / hh;
      let c = coat(G, 'head', (x - bcx) / s, (y - bcy) / s, 1, vh, x, y);
      if (G.blaze && uh > 0.58 && vh < 0.55) c = WHITE;
      if (G.shaggy && vh < 0.45 && hash(x, y, 77) < 0.55) c = sh(c, 0.82);
      return tone(c, ny, -0.55, 0.6);
    };
    p.ell(hcx, hcy, hl / 2, hh / 2, headFn, 2.3, jag, 15);
    p.ell(hcx + hl * 0.36, hcy + hh * 0.14, hl * 0.2, hh * 0.32, (nx, ny) => tone(G.muzzleColor, ny, -0.6, 0.5), 2);
    p.put(hcx + hl * 0.46, hcy + hh * 0.04, sh(G.muzzleColor, 0.5));
    const ex = hcx + hl * 0.02, ey = hcy - hh * 0.12;
    const hi = (G.zoom || 1) > 1.5;
    if (hi) furPass(p, G); // textura antes dos detalhes finos do rosto
    if (hi) {
      // olho: esclera, íris, pupila, brilho e pálpebra
      const es = Math.max(1.6, 0.78 * s);
      p.ell(ex, ey, es * 1.25, es * 1.05, [236, 228, 214], 2);
      p.ell(ex + es * 0.15, ey + es * 0.05, es * 0.95, es * 0.95, (nx, ny) => ny < -0.2 ? sh(G.eyeColor, 0.7) : G.eyeColor, 2);
      p.ell(ex + es * 0.2, ey + es * 0.1, es * 0.5, es * 0.55, [12, 10, 10], 2);
      p.ell(ex - es * 0.2, ey - es * 0.3, Math.max(0.6, es * 0.25), Math.max(0.6, es * 0.25), [255, 255, 255], 2);
      const lid = sh(coat(G, 'head', (ex - bcx) / s, (ey - bcy) / s, 1, 0.3, ex, ey), 0.45);
      p.stroke(t => [ex - es * 1.3 + t * es * 2.6, ey - es * 0.95 - Math.sin(t * Math.PI) * es * 0.35], () => Math.max(0.5, es * 0.22), lid, 24);
      // narina, boca
      p.ell(hcx + hl * 0.44, hcy + hh * 0.04, Math.max(0.7, 0.32 * s), Math.max(0.6, 0.22 * s), sh(G.muzzleColor, 0.42), 2);
      p.stroke(t => [hcx + hl * (0.28 + 0.2 * t), hcy + hh * (0.36 - 0.05 * t)], () => Math.max(0.4, 0.12 * s), sh(G.muzzleColor, 0.55), 20);
    } else {
      p.put(ex, ey, G.eyeColor);
      if (s > 1.35 && !G.shaggy) { p.put(ex + 1, ey, G.eyeColor); p.put(ex, ey + 1, G.eyeColor); p.put(ex + 1, ey + 1, G.eyeColor); p.put(ex, ey, [250, 250, 250]); }
    }
    p.ell(earX, earY, (1.6 + G.earDroop * 0.3) * s * G.earSize, (0.9 + G.earDroop * 0.9) * s * G.earSize, earFn, 2);
    if (hi) p.ell(earX + 0.2 * s, earY + 0.1 * s, (1.6 + G.earDroop * 0.3) * s * G.earSize * 0.55, (0.9 + G.earDroop * 0.9) * s * G.earSize * 0.5, [226, 156, 150], 2);
    drawHorns(p, G, g, hcx - hl * 0.16, hcy - hh * 0.46, 1, true, false);
    // rabo
    const swing = eat ? (frame ? 1.6 : -1.2) * s : (pose === 'walk' ? (frame ? 1 : -1) * 0.8 * s : 0);
    const tx0 = left + 0.6 * s, ty0 = bcy - ry * 0.5;
    const tx1 = left - 1.4 * s + swing, ty1 = lie ? gy - 1 : bcy + ry * 0.75 + legH * 0.45;
    const tailC = coat(G, 'body', -10, -2, 0, 0.3, 0, 0);
    p.stroke(t => [tx0 + (tx1 - tx0) * t - Math.sin(t * 3.14) * 1.2 * s, ty0 + (ty1 - ty0) * t], () => Math.max(0.5, 0.45 * s), sh(tailC, 0.9), 20);
    const tuft = (G.piebald || G.faceWhite) ? WHITE : sh(G.spotColor, 0.6);
    p.ell(tx1, ty1 + 0.4 * s, Math.max(0.8, 0.9 * s), Math.max(1, 1.5 * s), tuft);
    decor(p, G, s, { view: 'side', head: [hcx, hcy, hl, hh], body: [bcx, bcy, rx, ry], ear: [earX, earY], neck: [bcx + rx * 0.86, bcy - ry * 0.3], lie, eat });
    p.outline();
    return { canvas: p.canvas(), footY: gy + 1, cx: W / 2 };
  }

  // vista de FRENTE (descendo a tela) e de COSTAS (subindo)
  function cowFront(G, pose, frame, back) {
    const g = cowGeom(G), s = g.s;
    const bw = g.bodyW / 2 * 1.08, bd = g.bodyL * 0.31;
    const hornSide = g.horn * (0.6 + G.hornSpread * 0.8) * 0.7;
    const W = Math.ceil(2 * Math.max(bw + 2, g.headW / 2 + 2.6 * s * G.earSize + 1, g.headW * 0.3 + hornSide + 1) + 6);
    const H = Math.ceil(g.legH + bd * 2 + g.headH + g.horn + 10);
    const p = new Pix(W, H);
    const cx = W / 2, gy = H - 2, lie = pose === 'lie', eat = pose === 'eat';
    const legH = lie ? 0 : g.legH;
    const bcy = lie ? gy - bd * 0.95 : gy - legH - bd + 1.5;
    const lw = Math.max(2, Math.round(2.6 * s * Math.sqrt(G.bulk)));
    const step = pose === 'walk' ? Math.max(1, Math.round(s)) : 0;
    const top = bcy - bd;
    const bodyFn = (nx, ny, x, y) => {
      const v = (y + 0.5 - top) / (2 * bd);
      const u = back ? 1 - v : v;
      let c = coat(G, 'body', (x - cx) / s, (u * g.bodyL) / s, u, Math.abs(nx) * 0.9, x, y);
      c = tone(c, nx * 0.9 - (1 - Math.abs(nx)) * 0.4 + (v > 0.9 ? 0.6 : 0), -0.5, 0.55);
      return c;
    };
    const jag = G.shaggy * 1.1;
    const hl = g.headW, hh = g.headH;
    let hcy;
    if (back) hcy = eat ? bcy - bd * 0.55 : bcy - bd * 0.78;
    else hcy = eat ? gy - hh * 0.45 : (lie ? bcy + bd * 0.45 : bcy + bd * 0.72);
    const earY = hcy - hh * 0.22 + G.earDroop * hh * 0.4;
    const earFn = (nx, ny, x, y) => tone(coat(G, 'ear', (x - cx) / s, 0, 1, 0.3, x, y), ny, -0.3, 0.4);
    const headFn = (nx, ny, x, y) => {
      let c = coat(G, 'head', (x - cx) / s, (y - hcy) / s, 1, (ny + 1) / 2, x, y);
      if (!back && G.blaze && Math.abs(x + 0.5 - cx) < hl * 0.15 && ny < 0.45) c = WHITE;
      if (G.shaggy && ny < -0.1 && hash(x, y, 78) < 0.6) c = sh(c, 0.82);
      return tone(c, back ? ny - 0.3 : ny, -0.55, 0.6);
    };
    const drawEars = () => {
      for (const sg of [-1, 1]) p.ell(cx + sg * (hl / 2 + 1.1 * s * G.earSize), earY, (1.6 + G.earDroop * 0.2) * s * G.earSize, (0.9 + G.earDroop * 0.8) * s * G.earSize, earFn, 2);
    };
    const drawHead = () => {
      for (const sg of [-1, 1]) drawHorns(p, G, g, cx + sg * hl * 0.3, hcy - hh * 0.46, sg, false, false);
      drawEars();
      p.ell(cx, hcy, hl / 2, hh / 2 * 1.08, headFn, 2.3, jag, 16);
      if (!back) {
        p.ell(cx, hcy + hh * 0.36, hl * 0.36, hh * 0.22, (nx, ny) => tone(G.muzzleColor, ny, -0.6, 0.5), 2);
        p.put(cx - hl * 0.15, hcy + hh * 0.38, sh(G.muzzleColor, 0.5));
        p.put(cx + hl * 0.15 - 1, hcy + hh * 0.38, sh(G.muzzleColor, 0.5));
        if (!eat) {
          p.put(cx - hl * 0.3, hcy - hh * 0.08, G.eyeColor);
          p.put(cx + hl * 0.3 - 1, hcy - hh * 0.08, G.eyeColor);
        }
      }
    };

    if (back) {
      // cabeça atrás do corpo (longe)
      drawHead();
      if (!lie) for (const sg of [-1, 1]) legCol(p, G, cx + sg * bw * 0.5, bcy, gy - bd * 0.5, lw, true, s, cx);
      p.ell(cx, bcy, bw, bd, bodyFn, 2.3, jag, 17);
      if (G.hump > 0.08) p.ell(cx, bcy - bd * 0.62, 3.2 * s * (0.6 + G.hump * 0.5), 1 + 2.4 * s * G.hump, bodyFn, 2);
      if (!lie && G.udder > 0.15) p.ell(cx, bcy + bd * 0.98, 2 * s * Math.sqrt(G.udder) + 0.5, 1.3 * s * G.udder + 0.6, (nx, ny) => tone([232, 164, 166], ny, -0.3, 0.4));
      if (!lie) for (const sg of [-1, 1]) {
        const lift = step && ((sg > 0) === !!frame) ? step : 0;
        legCol(p, G, cx + sg * bw * 0.55, bcy + bd * 0.5, gy - lift, lw, false, s, cx);
      }
      const swing = eat ? (frame ? 1.5 : -1.5) * s : (pose === 'walk' ? (frame ? 0.8 : -0.8) * s : 0);
      const tailC = coat(G, 'body', 0, -2, 0, 0.3, 0, 0);
      const ty1 = lie ? gy - 1 : gy - legH * 0.4;
      p.stroke(t => [cx + swing * t, bcy + bd * 0.7 + (ty1 - bcy - bd * 0.7) * t], () => Math.max(0.5, 0.45 * s), sh(tailC, 0.85), 20);
      p.ell(cx + swing, ty1 + 0.4 * s, Math.max(0.8, 0.9 * s), Math.max(1, 1.5 * s), (G.piebald || G.faceWhite) ? WHITE : sh(G.spotColor, 0.6));
    } else {
      if (!lie) for (const sg of [-1, 1]) legCol(p, G, cx + sg * bw * 0.62, bcy - bd * 0.2, gy - bd * 0.55, lw, true, s, cx);
      p.ell(cx, bcy, bw, bd, bodyFn, 2.3, jag, 17);
      if (G.hump > 0.08) p.ell(cx, bcy + bd * 0.3, 3.2 * s * (0.6 + G.hump * 0.5), 1 + 2.4 * s * G.hump, bodyFn, 2);
      if (!lie) for (const sg of [-1, 1]) {
        const lift = step && ((sg > 0) === !!frame) ? step : 0;
        legCol(p, G, cx + sg * bw * 0.48, bcy + bd * 0.55, gy - lift, lw, false, s, cx);
      }
      if (!eat) p.ell(cx, hcy + hh * 0.62, 1.6 * s, (0.6 + 1.8 * G.dewlap) * s, bodyFn, 2);
      drawHead();
    }
    if ((G.zoom || 1) > 1.5) furPass(p, G);
    decor(p, G, s, { view: back ? 'back' : 'front', head: [cx, hcy, hl, hh], body: [cx, bcy, bw, bd], ear: [cx + hl / 2 + 1.1 * s * G.earSize, earY], neck: [cx, hcy + hh * 0.62], lie, eat });
    p.outline();
    return { canvas: p.canvas(), footY: gy + 1, cx: W / 2 };
  }

  // marcas da vida e acessórios desenhados por cima (antes do contorno)
  const HEART = [[1, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [1, 2], [2, 2], [3, 2], [2, 3]];
  const STAR = [[2, 0], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [1, 3], [3, 3]];
  const FLAG = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [0, 1], [1, 1], [3, 1], [4, 1], [0, 2], [4, 2]];
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  function decor(p, G, s, o) {
    const acc = G.acc || {};
    const [hx, hy, hl, hh] = o.head, [bx, by, brx, bry] = o.body;
    const side = o.view === 'side', back = o.view === 'back';
    // manta no lombo
    if (acc.manta && !o.lie) {
      const c = hex(acc.manta);
      if (side) p.ell(bx, by - bry * 0.35, brx * 0.5, bry * 0.62, (nx, ny) => (Math.abs(nx) > 0.82 || ny > 0.72) ? [236, 206, 90] : (ny < -0.4 ? lite(c, 0.15) : c), 2.4);
      else p.ell(bx, by, brx * 0.72, bry * 0.5, (nx, ny) => (Math.abs(nx) > 0.82 || Math.abs(ny) > 0.82) ? [236, 206, 90] : c, 2.4);
    }
    // marca de nascença na testa (só de frente e de lado)
    if (G.mark && !back) {
      const pat = G.mark === 'estrela' ? STAR : (G.mark === 'bandeirinha' ? FLAG : HEART);
      const col = G.mark === 'estrela' ? [255, 226, 80] : (G.mark === 'bandeirinha' ? [230, 70, 70] : [244, 120, 150]);
      const mx = side ? hx + hl * 0.05 : hx - 2, my = side ? hy - hh * 0.42 : hy - hh * 0.38;
      pat.forEach(([x, y]) => p.put(mx + x, my + y, col));
    }
    // coleira e sino
    if (acc.coleira || acc.sino) {
      const [nx, ny] = o.neck;
      const c = acc.coleira ? hex(acc.coleira) : [110, 70, 40];
      if (side) p.line(nx - 1.4 * s, ny - 2.4 * s, nx + 0.6 * s, ny + 2.2 * s, c, Math.max(1.5, 1.2 * s));
      else if (!back) p.line(nx - hl * 0.36, ny - 1, nx + hl * 0.36, ny - 1, c, Math.max(1.5, 1.1 * s));
      if (acc.sino && !back) { const bx2 = side ? nx + 0.4 * s : nx, by2 = side ? ny + 2.8 * s : ny + 1.5 * s; p.ell(bx2, by2, Math.max(1.2, 1.1 * s), Math.max(1.4, 1.3 * s), (q, r) => r < 0 ? [250, 220, 90] : [210, 170, 40]); p.put(bx2, by2 + 1.4 * s, [90, 70, 30]); }
    }
    // brinco e fita na orelha
    const [ex, ey] = o.ear;
    if (acc.brinco) { p.rect(ex - 1, ey + 0.5 * s, 2, 2, [250, 220, 40]); }
    if (acc.fita) { const c = [236, 90, 150]; p.put(ex - 2, ey - 2, c); p.put(ex - 1, ey - 1, c); p.put(ex, ey - 2, c); p.put(ex - 2, ey, c); p.put(ex, ey, c); }
    // gorro de Natal / chapéu de palha
    if (acc.gorro || acc.chapeu) {
      const tx = side ? hx - hl * 0.05 : hx, ty = hy - hh * 0.55;
      if (acc.gorro) {
        for (let y = 0; y < 5; y++) p.rect(tx - 3 + y * 0.5 + (side ? -y * 0.6 : 0), ty - y, 6 - y, 1, [210, 40, 40]);
        p.rect(tx - 3.5, ty, 7, 1.5, [245, 245, 245]); p.ell(tx + (side ? -3 : 0), ty - 5, 1.2, 1.2, [245, 245, 245]);
      } else {
        p.rect(tx - 5, ty, 10, 1.5, [226, 196, 110]); p.rect(tx - 2.5, ty - 3, 5, 3, [226, 196, 110]); p.rect(tx - 2.5, ty - 1, 5, 1, [190, 60, 50]);
      }
    }
  }

  // poses → frames
  const COW_FRAMES = [['stand', 0], ['walk', 0], ['walk', 1], ['eat', 0], ['eat', 1], ['lie', 0]];
  function drawCow(G, dir, pose, frame) {
    if (dir === 'side') return cowSide(G, pose, frame);
    return cowFront(G, pose, frame, dir === 'up');
  }
  // retrato: zoom > 1 redesenha a mesma vaca com mais pixels (pelagem, manchas, chifres e acessórios mais detalhados)
  function cowPortrait(G, zoom, dir) {
    const Z = zoom && zoom !== 1 ? Object.assign({}, G, { zoom }) : G;
    if (!dir || dir === 'side') return cowSide(Z, 'stand', 0);
    return cowFront(Z, 'stand', 0, dir === 'up');
  }

  // ======================================================================
  // FAZENDEIRO (12×20)
  // ======================================================================
  function drawFarmer(dir, frame, pal) {
    const p = new Pix(14, 22);
    pal = pal || {};
    const SK = [240, 196, 160], HA = [110, 72, 44], HAT = pal.hat ? hex(pal.hat) : [226, 190, 110], BAND = [180, 60, 50];
    const SH = pal.shirt ? hex(pal.shirt) : [196, 70, 58], SHD = sh(SH, 0.76), OV = pal.overalls ? hex(pal.overalls) : [62, 100, 172], OVD = sh(OV, 0.72), BO = [96, 62, 40];
    const ox = 1, oy = 1;
    const walk = frame > 0 ? (frame === 1 ? 1 : -1) : 0;
    const R = (x, y, w, h, c) => p.rect(ox + x, oy + y, w, h, c);
    if (dir === 'side') {
      // pernas
      R(4 + walk, 15, 2, 3, OVD); R(4 + walk, 18, 3, 2, BO);
      R(6 - walk, 15, 2, 3, OV); R(6 - walk, 18, 3, 2, BO);
      // tronco
      R(3, 9, 6, 6, SH); R(4, 11, 5, 4, OV); R(4, 9, 1, 2, OV);
      R(5 - walk, 10, 2, 4, SHD); R(5 - walk, 14, 2, 1, SK);
      // cabeça
      R(3, 4, 6, 5, SK); R(3, 4, 2, 4, HA); R(8, 6, 1, 1, [40, 30, 30]); R(9, 7, 1, 1, SK);
      // chapéu
      R(1, 3, 10, 2, HAT); R(3, 0, 6, 3, HAT); R(3, 2, 6, 1, BAND);
    } else {
      const back = dir === 'up';
      R(3, 15 - (walk > 0 ? 1 : 0), 2, 3, OVD); R(3, 18 - (walk > 0 ? 1 : 0), 2, 2, BO);
      R(7, 15 - (walk < 0 ? 1 : 0), 2, 3, OVD); R(7, 18 - (walk < 0 ? 1 : 0), 2, 2, BO);
      R(2, 9, 8, 6, SH);
      if (!back) { R(3, 11, 6, 4, OV); R(3, 9, 1, 2, OV); R(8, 9, 1, 2, OV); R(5, 12, 2, 1, [230, 200, 80]); }
      else { R(3, 11, 6, 4, OV); R(4, 9, 1, 2, OV); R(7, 9, 1, 2, OV); }
      R(1, 10 + (walk > 0 ? 1 : 0), 1, 4, SHD); R(1, 14 + (walk > 0 ? 1 : 0), 1, 1, SK);
      R(10, 10 + (walk < 0 ? 1 : 0), 1, 4, SHD); R(10, 14 + (walk < 0 ? 1 : 0), 1, 1, SK);
      R(3, 4, 6, 5, back ? HA : SK);
      if (!back) { R(3, 4, 6, 1, HA); R(4, 6, 1, 1, [40, 30, 30]); R(7, 6, 1, 1, [40, 30, 30]); R(5, 8, 2, 1, [210, 150, 130]); }
      R(1, 3, 10, 2, HAT); R(3, 0, 6, 3, HAT); R(3, 2, 6, 1, BAND);
    }
    p.outline(0.35);
    return p.canvas();
  }

  // ======================================================================
  // CHÃO
  // ======================================================================
  const T = { DEEP: 0, WATER: 1, SAND: 2, PATH: 3, DIRT: 4, GRASS: 5, DOCK: 6 };
  const PRIO = [0, 1, 2, 5, 3, 4, 6]; // deep, water, sand, path, dirt, grass, dock
  function groundColor(t, wx, wy) {
    switch (t) {
      case T.GRASS: {
        const n = fbm(wx / 22, wy / 22, 1);
        let c = n < 0.42 ? [92, 156, 64] : (n < 0.6 ? [104, 170, 72] : [116, 182, 80]);
        const h = hash(wx, wy, 2);
        if (h < 0.045) c = [78, 138, 54];
        else if (h > 0.988) c = [146, 204, 98];
        else if (hash(wx, wy + 1, 2) < 0.045) c = lite(c, 0.1);
        return c;
      }
      case T.DIRT: {
        const r = wy % 4;
        let c = r === 3 ? [118, 80, 50] : (r === 0 ? [166, 118, 76] : [148, 102, 64]);
        if (hash(wx, wy, 3) < 0.06) c = sh(c, 0.9);
        return c;
      }
      case T.PATH: {
        const row = Math.floor(wy / 5), off = (row & 1) * 3;
        const col = Math.floor((wx + off) / 6), lx = (wx + off) % 6, ly = wy % 5;
        if (lx === 0 || ly === 0) return [116, 108, 98];
        const v = hash(col, row, 5);
        let c = v < 0.33 ? [178, 170, 156] : (v < 0.66 ? [166, 158, 144] : [188, 180, 166]);
        if (ly === 1) c = lite(c, 0.12); else if (ly === 4) c = sh(c, 0.88);
        return c;
      }
      case T.SAND: {
        const n = vnoise(wx / 9, wy / 9, 4);
        let c = n < 0.5 ? [234, 214, 164] : [226, 204, 152];
        if (hash(wx, wy, 6) < 0.035) c = [206, 184, 132];
        return c;
      }
      case T.WATER: {
        let c = [74, 158, 208];
        if (((wx + Math.floor(wy / 7) * 9) % 26) < 4 && wy % 7 === 0) c = [128, 198, 232];
        return c;
      }
      case T.DEEP: {
        let c = [54, 120, 182];
        if (((wx + Math.floor(wy / 9) * 13) % 34) < 5 && wy % 9 === 0) c = [86, 150, 204];
        return c;
      }
      case T.DOCK: {
        const r = wy % 5;
        if (r === 4) return [96, 66, 40];
        let c = hash(Math.floor((wx + (Math.floor(wy / 5) & 1) * 8) / 16), Math.floor(wy / 5), 8) < 0.5 ? [172, 124, 76] : [160, 114, 70];
        if (r === 0) c = lite(c, 0.1);
        if ((wx % 16 === 2 || wx % 16 === 13) && r === 2) c = [80, 70, 64];
        return c;
      }
    }
    return [255, 0, 255];
  }
  const isWaterT = t => t === T.WATER || t === T.DEEP;

  // pinta região de tiles (inclusive) no ctx do chão; world.tile(tx,ty)
  function paintGround(ctx, world, tx0, ty0, tx1, ty1) {
    tx0 = Math.max(0, tx0); ty0 = Math.max(0, ty0); tx1 = Math.min(world.W - 1, tx1); ty1 = Math.min(world.H - 1, ty1);
    const M = 2;
    const px0 = tx0 * 16 - M, py0 = ty0 * 16 - M, pw = (tx1 - tx0 + 1) * 16 + 2 * M, ph = (ty1 - ty0 + 1) * 16 + 2 * M;
    const types = new Uint8Array(pw * ph);
    const tileAt = (tx, ty) => world.tile(tx, ty);
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
      const wx = px0 + x, wy = py0 + y;
      const tx = Math.floor(wx / 16), ty = Math.floor(wy / 16), lx = wx - tx * 16, ly = wy - ty * 16;
      const t = tileAt(tx, ty);
      let best = t;
      const e = 1.5 + hash(wx >> 1, wy >> 1, 91) * 2.5;
      const cand = nt => { if (nt !== undefined && nt >= 0 && PRIO[nt] > PRIO[best] && !(nt === T.DOCK)) best = nt; };
      if (lx < e) cand(tileAt(tx - 1, ty));
      if (15 - lx < e) cand(tileAt(tx + 1, ty));
      if (ly < e) cand(tileAt(tx, ty - 1));
      if (15 - ly < e) cand(tileAt(tx, ty + 1));
      if (Math.hypot(lx, ly) < e) cand(tileAt(tx - 1, ty - 1));
      if (Math.hypot(15 - lx, ly) < e) cand(tileAt(tx + 1, ty - 1));
      if (Math.hypot(lx, 15 - ly) < e) cand(tileAt(tx - 1, ty + 1));
      if (Math.hypot(15 - lx, 15 - ly) < e) cand(tileAt(tx + 1, ty + 1));
      types[y * pw + x] = best;
    }
    const ox = tx0 * 16, oy = ty0 * 16, ow = (tx1 - tx0 + 1) * 16, oh = (ty1 - ty0 + 1) * 16;
    const img = ctx.createImageData(ow, oh);
    const d = img.data;
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
      const ix = x + M, iy = y + M;
      const t = types[iy * pw + ix];
      const wx = ox + x, wy = oy + y;
      let c = groundColor(t, wx, wy);
      if (isWaterT(t)) {
        let near = 3;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const tt = types[(iy + dy) * pw + ix + dx];
          if (!isWaterT(tt) && tt !== T.DOCK) near = Math.min(near, Math.max(Math.abs(dx), Math.abs(dy)));
        }
        if (near === 1) c = [222, 240, 244];
        else if (near === 2) c = mix(c, [150, 210, 232], 0.6);
      } else if (t !== T.DOCK) {
        // sombra suave da borda da terra sobre a água (beira molhada)
        const below = types[(iy + 1) * pw + ix];
        if (isWaterT(below) && t === T.SAND) c = sh(c, 0.86);
      }
      const j = (y * ow + x) * 4;
      d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = 255;
    }
    ctx.putImageData(img, ox, oy);
  }

  // ======================================================================
  // CERCAS (16×24 por célula; mask N=1 E=2 S=4 W=8)
  // ======================================================================
  function drawFence(kind, mask, gateOpen, vertical) {
    const p = new Pix(16, 26);
    const by = 25; // base da célula (rodapé)
    if (kind === 'stone') {
      const stoneC = (x, y) => { const v = hash(Math.floor(x / 4) + (Math.floor(y / 3) & 1) * 2, Math.floor(y / 3), 21); return v < 0.33 ? [150, 146, 140] : (v < 0.66 ? [136, 132, 128] : [164, 160, 152]); };
      const wall = (x0, y0, w, h) => p.rect(x0, y0, w, h, (lx, ly, X, Y) => {
        if (ly === 0) return [190, 186, 178];
        if ((X + (Math.floor(Y / 3) & 1) * 2) % 4 === 0 || Y % 3 === 0) return [104, 100, 96];
        return stoneC(X, Y);
      });
      wall(5, by - 12, 6, 12);
      if (mask & 2) wall(8, by - 11, 8, 11);
      if (mask & 8) wall(0, by - 11, 8, 11);
      if (mask & 1) wall(5, 0, 6, by - 12);
      if (mask & 4) wall(5, by - 12, 6, 12);
      p.outline(0.45);
      return p.canvas();
    }
    const POST = [132, 90, 52], POSTL = [160, 114, 70], RAIL = [176, 128, 78], RAILD = [138, 96, 58];
    if (kind === 'gate') {
      if (!vertical) {
        p.rect(0, by - 13, 3, 13, POST); p.rect(13, by - 13, 3, 13, POST);
        if (!gateOpen) {
          p.rect(3, by - 11, 10, 2, RAIL); p.rect(3, by - 6, 10, 2, RAIL);
          p.line(3, by - 5, 12, by - 10, RAILD, 1);
          p.rect(3, by - 11, 1, 7, RAILD); p.rect(12, by - 11, 1, 7, RAILD);
        } else {
          p.rect(1, by - 15, 2, 12, RAIL); p.rect(0, by - 16, 3, 1, POSTL);
        }
        p.rect(0, by - 14, 3, 1, POSTL); p.rect(13, by - 14, 3, 1, POSTL);
      } else {
        p.rect(6, 1, 4, 6, POST); p.rect(6, by - 10, 4, 10, POST);
        if (!gateOpen) {
          p.rect(7, 6, 2, by - 15, RAIL);
          p.line(9, 7, 7, by - 11, RAILD, 1);
        }
        p.rect(6, 0, 4, 1, POSTL); p.rect(6, by - 11, 4, 1, POSTL);
      }
      p.outline(0.4);
      return p.canvas();
    }
    // madeira
    if (mask & 1) { p.rect(7, 0, 2, by - 8, RAILD); p.rect(6, 4, 4, 1, RAIL); }
    if (mask & 2) { p.rect(8, by - 11, 8, 2, RAIL); p.rect(8, by - 6, 8, 2, RAIL); p.rect(8, by - 10, 8, 1, RAILD); p.rect(8, by - 5, 8, 1, RAILD); }
    if (mask & 8) { p.rect(0, by - 11, 8, 2, RAIL); p.rect(0, by - 6, 8, 2, RAIL); p.rect(0, by - 10, 8, 1, RAILD); p.rect(0, by - 5, 8, 1, RAILD); }
    if (mask & 4) { p.rect(7, by - 8, 2, 8, RAILD); }
    p.rect(6, by - 14, 4, 14, POST);
    p.rect(6, by - 14, 1, 14, POSTL);
    p.rect(6, by - 15, 4, 1, POSTL);
    p.outline(0.4);
    return p.canvas();
  }

  // ======================================================================
  // OBJETOS (footprint w×h tiles; sprite W×H, base do footprint em H)
  // ======================================================================
  const wood = (x, y, seed) => { const v = hash(x, Math.floor(y / 3), seed || 30); return v < 0.5 ? [160, 112, 68] : [150, 104, 62]; };
  function leafFn(base, cx, cy, r, seed) {
    return (nx, ny, x, y) => {
      const n = vnoise(x / 3, y / 3, seed);
      const l = -nx * 0.4 - ny * 0.7 + (n - 0.5) * 0.9;
      if (l > 0.45) return lite(base, 0.2);
      if (l < -0.35) return sh(base, 0.72);
      return base;
    };
  }

  const OBJ_DRAW = {
    casa(p, W, H) {
      const wallT = H - 40, wallB = H - 2;
      p.rect(4, wallT, W - 8, wallB - wallT, (lx, ly, X, Y) => (Y % 5 === 0) ? [208, 192, 160] : [232, 218, 186]);
      p.rect(4, wallB - 2, W - 8, 2, [170, 150, 120]);
      // porta
      p.rect(W / 2 - 6, wallB - 20, 12, 20, (lx, ly) => lx === 0 || lx === 11 || ly === 0 ? [92, 60, 36] : (lx === 6 ? [110, 74, 44] : [134, 88, 52]));
      p.rect(W / 2 + 3, wallB - 10, 1, 2, [230, 200, 80]);
      // janelas
      for (const wx of [12, W - 26]) {
        p.rect(wx, wallT + 10, 14, 12, [246, 244, 236]);
        p.rect(wx + 2, wallT + 12, 10, 8, (lx, ly) => (lx === 4 || ly === 3) ? [246, 244, 236] : (lx + ly < 5 ? [170, 214, 236] : [120, 172, 212]));
        p.rect(wx - 1, wallT + 22, 16, 2, [150, 100, 60]);
        p.rect(wx + 1, wallT + 20, 12, 2, [220, 80, 90]);
      }
      // telhado
      const rT = 4, rB = wallT + 4;
      p.rect(0, rT, W, rB - rT, (lx, ly, X, Y) => {
        const row = Math.floor(ly / 4);
        if (ly % 4 === 3) return [128, 44, 40];
        const off = (row & 1) * 4;
        if ((lx + off) % 8 === 0) return [150, 54, 46];
        return ly < 3 ? [214, 96, 80] : [190, 72, 60];
      });
      p.rect(0, rB - 2, W, 2, [110, 36, 34]);
      p.rect(W - 22, 0, 8, 12, (lx, ly) => ly % 3 === 2 ? [110, 80, 70] : [150, 96, 82]);
    },
    celeiro(p, W, H) {
      const wallT = H - 42, wallB = H - 2;
      p.rect(4, wallT, W - 8, wallB - wallT, (lx, ly, X) => X % 4 === 0 ? [148, 40, 36] : [180, 54, 46]);
      p.rect(4, wallT, 2, wallB - wallT, [240, 236, 226]); p.rect(W - 6, wallT, 2, wallB - wallT, [240, 236, 226]);
      const dx = W / 2 - 13, dw = 26, dh = 26;
      p.rect(dx, wallB - dh, dw, dh, [150, 44, 40]);
      p.rect(dx, wallB - dh, dw, 2, [240, 236, 226]); p.rect(dx, wallB - dh, 2, dh, [240, 236, 226]); p.rect(dx + dw - 2, wallB - dh, 2, dh, [240, 236, 226]); p.rect(dx + dw / 2 - 1, wallB - dh, 2, dh, [240, 236, 226]);
      p.line(dx + 2, wallB - dh + 2, dx + dw / 2 - 1, wallB - 1, [240, 236, 226], 1.6);
      p.line(dx + dw / 2 - 1, wallB - dh + 2, dx + 2, wallB - 1, [240, 236, 226], 1.6);
      p.line(dx + dw / 2 + 1, wallB - dh + 2, dx + dw - 2, wallB - 1, [240, 236, 226], 1.6);
      p.line(dx + dw - 2, wallB - dh + 2, dx + dw / 2 + 1, wallB - 1, [240, 236, 226], 1.6);
      p.rect(W / 2 - 6, wallT + 4, 12, 9, [240, 236, 226]); p.rect(W / 2 - 4, wallT + 6, 8, 5, [70, 44, 30]);
      p.rect(W / 2 - 4, wallT + 9, 8, 2, [222, 190, 104]);
      const rT = 2, rB = wallT + 3;
      p.rect(0, rT, W, rB - rT, (lx, ly) => ly % 4 === 3 ? [70, 66, 74] : (ly < (rB - rT) * 0.4 ? [112, 106, 116] : [94, 88, 98]));
      p.rect(0, rB - 2, W, 2, [60, 56, 62]);
    },
    galpao(p, W, H) {
      const wallT = H - 30, wallB = H - 2;
      p.rect(3, wallT, W - 6, wallB - wallT, (lx, ly, X, Y) => X % 5 === 0 ? [120, 84, 52] : wood(X, Y, 31));
      p.rect(10, wallB - 18, W - 20, 18, [58, 40, 28]);
      p.rect(12, wallB - 6, 8, 5, [222, 190, 104]); p.rect(W - 22, wallB - 8, 6, 7, [150, 110, 70]);
      p.rect(0, 2, W, wallT - 0, (lx, ly) => ly % 4 === 3 ? [96, 84, 70] : [130, 116, 98]);
      p.rect(0, wallT, W, 2, [80, 70, 58]);
    },
    silo(p, W, H) {
      const x0 = 3, x1 = W - 3, t = 16, b = H - 2;
      p.rect(x0, t, x1 - x0, b - t, (lx, ly, X, Y) => {
        const nx = lx / (x1 - x0);
        let c = nx < 0.25 ? [196, 206, 214] : (nx > 0.75 ? [130, 142, 156] : [164, 176, 188]);
        if ((Y - t) % 8 === 0) c = sh(c, 0.8);
        if (X === x1 - 6 && Y % 2 === 0) c = [90, 90, 96];
        return c;
      });
      p.ell(W / 2, t, (x1 - x0) / 2 + 1, 8, (nx, ny) => ny < -0.2 ? [214, 222, 228] : [176, 188, 198]);
      p.rect(W / 2 - 1, 6, 2, 3, [120, 120, 126]);
    },
    moinho(p, W, H) {
      const b = H - 2, t = 22;
      for (let y = t; y < b; y++) {
        const k = (y - t) / (b - t), half = 6 + k * 7;
        p.rect(W / 2 - half, y, half * 2, 1, (lx) => {
          if (y % 6 === 0) return [196, 190, 180];
          return lx < 3 ? [240, 236, 228] : (lx > half * 2 - 4 ? [190, 184, 174] : [224, 220, 210]);
        });
      }
      p.rect(W / 2 - 3, b - 9, 6, 9, [110, 74, 44]);
      p.ell(W / 2, t, 9, 5, (nx, ny) => ny < 0 ? [150, 90, 60] : [120, 70, 46]);
    },
    cocho(p, W, H) {
      p.rect(3, H - 6, 2, 5, [110, 76, 46]); p.rect(W - 5, H - 6, 2, 5, [110, 76, 46]);
      p.rect(1, H - 13, W - 2, 8, (lx, ly, X, Y) => ly === 0 ? [190, 140, 90] : wood(X, Y, 32));
      p.rect(3, H - 14, W - 6, 3, (lx, ly, X, Y) => hash(X, Y, 33) < 0.5 ? [226, 196, 104] : [196, 164, 80]);
    },
    bebedouro(p, W, H) {
      p.rect(3, H - 6, 2, 5, [90, 90, 96]); p.rect(W - 5, H - 6, 2, 5, [90, 90, 96]);
      p.rect(1, H - 13, W - 2, 8, (lx, ly) => ly === 0 ? [200, 206, 212] : (ly > 5 ? [120, 126, 136] : [160, 168, 176]));
      p.rect(3, H - 12, W - 6, 3, (lx) => lx % 7 === 2 ? [170, 220, 240] : [90, 166, 214]);
    },
    feno(p, W, H) {
      p.rect(1, H - 14, W - 2, 12, (lx, ly, X, Y) => {
        if (lx === 4 || lx === W - 7) return [150, 108, 58];
        if (ly < 3) return hash(X, Y, 34) < 0.5 ? [240, 214, 130] : [230, 200, 114];
        return hash(X, Y, 35) < 0.3 ? [200, 164, 80] : [222, 188, 100];
      });
    },
    sal(p, W, H) {
      p.rect(6, H - 8, 4, 7, [120, 84, 52]);
      p.rect(3, H - 13, 10, 6, (lx, ly) => ly === 0 ? [255, 240, 240] : [232, 200, 204]);
    },
    balanca(p, W, H) {
      p.rect(1, H - 22, W - 2, 18, (lx, ly) => (lx === 0 || ly === 0 || lx === W - 3 || ly === 17) ? [96, 100, 108] : ((ly % 4 === 0) ? [140, 104, 66] : [172, 128, 80]));
      p.rect(W - 6, 0, 3, H - 20, [80, 84, 92]);
      p.ell(W - 4.5, 4, 4.5, 4.5, (nx, ny) => (Math.abs(nx) < 0.15 && ny < 0.1 && ny > -0.8) ? [200, 40, 40] : [246, 244, 236]);
    },
    placa(p, W, H) {
      p.rect(7, H - 12, 2, 11, [120, 84, 52]);
      p.rect(1, H - 22, 14, 10, (lx, ly) => (ly === 0 || lx === 0 || lx === 13 || ly === 9) ? [120, 84, 52] : ((ly === 3 || ly === 6) && lx > 2 && lx < 11 ? [90, 60, 36] : [190, 146, 96]));
    },
    macieira(p, W, H) {
      p.rect(W / 2 - 3, H - 16, 6, 15, (lx) => lx < 2 ? [140, 96, 60] : [110, 74, 46]);
      p.ell(W / 2, H - 28, 16, 14, leafFn([74, 150, 66], W / 2, H - 28, 16, 41), 2, 0.5, 42);
      for (let i = 0; i < 7; i++) {
        const a = hash(i, 1, 43) * 6.28, r = hash(i, 2, 43) * 11;
        const x = W / 2 + Math.cos(a) * r, y = H - 28 + Math.sin(a) * r * 0.8;
        p.put(x, y, [214, 48, 46]); p.put(x + 1, y, [214, 48, 46]); p.put(x, y + 1, [170, 30, 34]); p.put(x + 1, y + 1, [170, 30, 34]); p.put(x, y - 1, [250, 140, 120]);
      }
    },
    pinheiro(p, W, H) {
      p.rect(W / 2 - 2, H - 8, 4, 7, [110, 74, 46]);
      const base = [46, 112, 70];
      for (let k = 0; k < 3; k++) {
        const cy = H - 12 - k * 11, hw = 13 - k * 3.2, hh = 12;
        for (let y = 0; y < hh; y++) {
          const w = hw * (y / hh);
          p.rect(W / 2 - w, cy - hh + y, w * 2 + 1, 1, (lx, ly, X, Y) => {
            const l = (lx / (w * 2 + 1)) - 0.5;
            if (l < -0.2 && hash(X, Y, 44) < 0.7) return lite(base, 0.16);
            if (l > 0.25) return sh(base, 0.75);
            return base;
          });
        }
      }
    },
    palmeira(p, W, H) {
      for (let i = 0; i < 26; i++) {
        const t = i / 26, x = W / 2 + Math.sin(t * 2) * 6 - 3, y = H - 2 - t * 34;
        p.rect(x - 1.5, y, 4, 2, i % 3 === 0 ? [130, 96, 60] : [160, 120, 76]);
      }
      const tx = W / 2 + Math.sin(2) * 6 - 2, ty = H - 37;
      for (let k = 0; k < 6; k++) {
        const a = -Math.PI + k * (Math.PI / 5) + 0.1;
        p.stroke(t => [tx + Math.cos(a) * 16 * t, ty + Math.sin(a) * 10 * t + 8 * t * t], t => 1.6 * (1 - t * 0.5), t => t < 0.5 ? [80, 160, 70] : [62, 136, 58], 24);
      }
      p.ell(tx - 1, ty + 2, 2, 2, [120, 80, 40]); p.ell(tx + 2, ty + 3, 2, 2, [100, 66, 34]);
    },
    arbusto(p, W, H) { p.ell(W / 2, H - 8, 9, 7, leafFn([68, 140, 62], W / 2, H - 8, 9, 45), 2, 0.4, 46); },
    flores(p, W, H) {
      const cols = [[236, 80, 90], [250, 220, 90], [190, 120, 230], [250, 250, 250]];
      for (let i = 0; i < 6; i++) {
        const x = 2 + hash(i, 1, 47) * 12, y = H - 3 - hash(i, 2, 47) * 10, c = cols[i % 4];
        p.put(x, y + 1, [60, 120, 50]); p.put(x, y + 2, [60, 120, 50]);
        p.put(x - 1, y, c); p.put(x + 1, y, c); p.put(x, y - 1, c); p.put(x, y + 1, c); p.put(x, y, [250, 230, 120]);
      }
    },
    pedra(p, W, H) { p.ell(W / 2, H - 6, 8, 5.5, (nx, ny) => (nx + ny < -0.6) ? [176, 172, 166] : (nx + ny > 0.7 ? [110, 106, 102] : [146, 142, 136]), 2.2, 0.3, 48); },
    espantalho(p, W, H) {
      p.rect(W / 2 - 1, H - 22, 2, 21, [120, 84, 52]);
      p.rect(1, H - 22, W - 2, 2, [120, 84, 52]);
      p.rect(W / 2 - 5, H - 22, 10, 9, (lx, ly) => (lx + ly) % 4 === 0 ? [60, 90, 150] : [80, 120, 190]);
      p.ell(W / 2, H - 26, 4, 4, [214, 190, 140]);
      p.put(W / 2 - 2, H - 27, [40, 30, 30]); p.put(W / 2 + 1, H - 27, [40, 30, 30]);
      p.rect(W / 2 - 7, H - 30, 14, 2, [226, 190, 110]); p.rect(W / 2 - 4, H - 34, 8, 4, [226, 190, 110]);
    },
    carroca(p, W, H) {
      p.rect(2, H - 18, W - 8, 9, (lx, ly, X, Y) => ly === 0 ? [190, 140, 90] : wood(X, Y, 36));
      p.rect(4, H - 22, W - 12, 5, (lx, ly, X, Y) => hash(X, Y, 37) < 0.5 ? [230, 200, 110] : [210, 176, 90]);
      p.line(W - 6, H - 12, W - 1, H - 8, [120, 84, 52], 2);
      p.ell(9, H - 6, 5, 5, (nx, ny) => (nx * nx + ny * ny < 0.25) ? [80, 60, 40] : (Math.abs(nx) < 0.18 || Math.abs(ny) < 0.18 ? [120, 84, 52] : [0, 0, 0, 0]));
      p.ell(9, H - 6, 5, 5, (nx, ny) => (nx * nx + ny * ny > 0.6) ? [90, 64, 40] : null);
    },
    lampiao(p, W, H) {
      p.rect(W / 2 - 1, H - 24, 2, 23, [50, 50, 56]);
      p.rect(W / 2 - 3, H - 2, 6, 2, [50, 50, 56]);
      p.rect(W / 2 - 3, H - 31, 6, 7, (lx, ly) => (lx === 0 || lx === 5 || ly === 0) ? [50, 50, 56] : [255, 222, 130]);
      p.rect(W / 2 - 4, H - 32, 8, 1, [40, 40, 46]);
    },
    caixa_correio(p, W, H) {
      p.rect(W / 2 - 1, H - 10, 2, 9, [120, 84, 52]);
      p.rect(3, H - 17, 10, 7, (lx, ly) => ly === 0 ? [90, 140, 220] : [60, 100, 190]);
      p.rect(11, H - 22, 1, 6, [80, 80, 80]); p.rect(12, H - 22, 3, 2, [220, 50, 50]);
    },
    barco(p, W, H) {
      for (let y = 0; y < 10; y++) {
        const inset = y * 0.8;
        p.rect(2 + inset, H - 14 + y, W - 4 - inset * 2, 1, () => y < 2 ? [240, 236, 226] : (y < 4 ? [200, 60, 52] : [150, 100, 60]));
      }
      p.rect(W / 2 - 1, 2, 2, H - 16, [110, 74, 46]);
      for (let y = 0; y < 18; y++) p.rect(W / 2 + 1, 4 + y, Math.floor(y * 0.9) + 2, 1, y % 6 === 2 ? [210, 70, 60] : [246, 242, 232]);
      p.rect(W / 2 - 1, 0, 8, 3, [240, 200, 60]);
    },
    ordenha(p, W, H) {
      const wallT = H - 34, wallB = H - 2;
      p.rect(3, wallT, W - 6, wallB - wallT, (lx, ly, X, Y) => (Y % 6 === 0) ? [214, 222, 228] : [238, 242, 246]);
      p.rect(3, wallB - 3, W - 6, 3, [150, 160, 170]);
      p.rect(W / 2 - 8, wallB - 20, 16, 20, (lx, ly) => lx % 4 === 0 ? [120, 130, 140] : [160, 172, 184]);
      for (const wx of [8, W - 20]) { p.rect(wx, wallT + 8, 12, 9, [120, 172, 212]); p.rect(wx, wallT + 12, 12, 1, [238, 242, 246]); }
      p.rect(0, 2, W, wallT, (lx, ly) => ly % 4 === 3 ? [40, 80, 140] : [70, 120, 190]);
      p.rect(0, wallT, W, 2, [30, 60, 110]);
      // latão de leite (placa)
      p.rect(W / 2 - 4, 6, 8, 10, [200, 206, 212]); p.rect(W / 2 - 3, 3, 6, 3, [170, 176, 184]); p.rect(W / 2 - 4, 9, 8, 2, [60, 110, 180]);
    },
    laticinio(p, W, H) {
      const wallT = H - 32, wallB = H - 2;
      p.rect(3, wallT, W - 6, wallB - wallT, (lx, ly, X, Y) => (X % 6 === 0) ? [222, 196, 120] : [244, 220, 150]);
      p.rect(W / 2 - 6, wallB - 16, 12, 16, [134, 88, 52]); p.rect(W / 2 + 2, wallB - 9, 1, 2, [230, 200, 80]);
      p.rect(0, 2, W, wallT, (lx, ly) => ly % 4 === 3 ? [150, 90, 40] : [196, 124, 60]);
      p.rect(0, wallT, W, 2, [120, 70, 30]);
      // queijo na placa
      for (let y = 0; y < 8; y++) p.rect(W / 2 - 7 + Math.floor(y / 2), 8 + y, 14 - Math.floor(y / 2), 1, [250, 210, 60]);
      p.put(W / 2 - 2, 11, [220, 170, 30]); p.put(W / 2 + 2, 13, [220, 170, 30]);
    },
    laboratorio(p, W, H) {
      const wallT = H - 34, wallB = H - 2;
      p.rect(3, wallT, W - 6, wallB - wallT, (lx, ly, X, Y) => (Y % 5 === 0) ? [190, 196, 204] : [222, 228, 234]);
      p.rect(W / 2 - 5, wallB - 16, 10, 16, [80, 120, 150]);
      p.rect(8, wallT + 8, 10, 8, [150, 230, 200]); p.rect(W - 18, wallT + 8, 10, 8, [150, 230, 200]);
      p.rect(0, 4, W, wallT - 2, (lx, ly) => ly % 4 === 3 ? [70, 80, 90] : [100, 112, 124]);
      p.rect(0, wallT, W, 2, [60, 68, 78]);
      // frasco
      p.rect(W / 2 - 1, 5, 3, 5, [220, 240, 250]); p.ell(W / 2 + 0.5, 14, 5, 4, (nx, ny) => ny > 0 ? [80, 220, 140] : [220, 240, 250]);
    },
    quarentena(p, W, H) {
      p.rect(16, H - 16 * 4 + 16, W - 32, 16 * 4 - 32, (lx, ly, X, Y) => { const n = hash(X, Y, 61); return n < 0.15 ? [210, 200, 190, 150] : [190, 180, 170, 80]; });
      const cx = W / 2, cy = H - 32;
      p.rect(cx - 2, cy - 7, 5, 15, [220, 50, 50, 210]); p.rect(cx - 7, cy - 2, 15, 5, [220, 50, 50, 210]);
    },
    casinha(p, W, H) {
      const b = H - 2;
      p.rect(3, b - 12, W - 6, 12, (lx, ly, X, Y) => X % 4 === 0 ? [150, 50, 40] : [190, 70, 56]);
      p.ell(W / 2, b - 4, 3, 4, [40, 26, 20]);
      for (let y = 0; y < 8; y++) p.rect(W / 2 - 2 - y, b - 20 + y, 4 + 2 * y, 1, y === 7 ? [90, 60, 40] : [120, 80, 50]);
    },
    trofeus(p, W, H) {
      const b = H - 2;
      p.rect(2, b - 24, W - 4, 24, (lx, ly) => (ly % 11 === 0 || lx < 2 || lx > W - 7) ? [110, 72, 44] : [150, 104, 62]);
      for (const [x, y] of [[7, b - 20], [16, b - 20], [24, b - 9], [10, b - 9]]) {
        p.rect(x - 2, y, 5, 4, [240, 200, 60]); p.rect(x - 1, y + 4, 3, 2, [200, 160, 40]); p.rect(x - 2, y + 6, 5, 1, [160, 120, 30]);
        p.put(x - 3, y + 1, [240, 200, 60]); p.put(x + 3, y + 1, [240, 200, 60]);
      }
    },
    curral(p, W, H) {
      // piso do curral (decal): palha + coração
      p.rect(16, H - 16 * 5 + 16, W - 32, 16 * 5 - 32, (lx, ly, X, Y) => {
        const n = hash(X, Y, 51);
        return n < 0.12 ? [214, 186, 110, 160] : (n < 0.25 ? [190, 156, 90, 120] : [176, 140, 90, 70]);
      });
      const cx = W / 2, cy = H - 16 * 2.5;
      p.ell(cx - 4, cy - 3, 5, 5, [230, 200, 120, 200]); p.ell(cx + 4, cy - 3, 5, 5, [230, 200, 120, 200]);
      for (let y = 0; y < 9; y++) p.rect(cx - 9 + y, cy - 2 + y, 18 - 2 * y, 1, [230, 200, 120, 200]);
    },
  };

  const OBJ_SIZE_CACHE = {};
  function drawObject(def, flip) {
    const W = def.sw || def.w * 16, H = def.h * 16 + (def.extra || 0);
    const p = new Pix(W, H);
    OBJ_DRAW[def.draw || def.id](p, W, H);
    if (!def.decal) p.outline(0.38);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    if (!def.decal && !def.noShadow) {
      ctx.fillStyle = 'rgba(20,30,10,0.22)';
      ctx.beginPath();
      ctx.ellipse(W / 2, H - 2.5, Math.min(W, def.w * 16) * 0.46, Math.max(2.5, Math.min(6, def.h * 3)), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (flip) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    ctx.drawImage(p.canvas(), 0, 0);
    return cv;
  }

  function drawWindmillBlades() {
    const p = new Pix(44, 44);
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2;
      for (let r = 3; r < 21; r++) {
        for (let w = -2; w <= 3; w++) {
          const x = 22 + Math.cos(a) * r - Math.sin(a) * w, y = 22 + Math.sin(a) * r + Math.cos(a) * w;
          p.put(x, y, (w === -2 || r % 4 === 0) ? [120, 84, 52] : [236, 230, 214]);
        }
      }
    }
    p.ell(22, 22, 3, 3, [90, 60, 40]);
    p.outline(0.4);
    return p.canvas();
  }

  // ===== pequenos
  function small(w, h, f) { const p = new Pix(w, h); f(p); return p.canvas(); }
  function miscTextures() {
    const out = {};
    out.shadow = (() => { const cv = document.createElement('canvas'); cv.width = 32; cv.height = 12; const c = cv.getContext('2d'); c.fillStyle = 'rgba(20,30,10,0.28)'; c.beginPath(); c.ellipse(16, 6, 15, 5, 0, 0, 6.29); c.fill(); return cv; })();
    out.glow = (() => { const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const c = cv.getContext('2d'); const g = c.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,214,140,0.9)'); g.addColorStop(0.35, 'rgba(255,180,90,0.4)'); g.addColorStop(1, 'rgba(255,150,60,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); return cv; })();
    out.heart = small(7, 6, p => { const c = [236, 70, 90]; [[1, 0], [2, 0], [4, 0], [5, 0]].forEach(([x, y]) => p.put(x, y, c)); for (let x = 0; x < 7; x++) p.put(x, 1, c); for (let x = 0; x < 7; x++) p.put(x, 2, c); for (let x = 1; x < 6; x++) p.put(x, 3, c); for (let x = 2; x < 5; x++) p.put(x, 4, c); p.put(3, 5, c); p.put(1, 1, [255, 170, 180]); });
    out.drop = small(1, 6, p => { for (let y = 0; y < 6; y++) p.put(0, y, [180, 210, 240, 120 + y * 20]); });
    out.spark = small(3, 3, p => { p.put(1, 0, [255, 255, 255]); p.put(0, 1, [255, 255, 255]); p.put(1, 1, [255, 255, 255]); p.put(2, 1, [255, 255, 255]); p.put(1, 2, [255, 255, 255]); });
    out.dust = small(2, 2, p => p.rect(0, 0, 2, 2, [200, 180, 140]));
    out.arrow = small(9, 9, p => { const c = [255, 214, 60]; for (let y = 0; y < 5; y++) p.rect(3, y, 3, 1, c); for (let y = 0; y < 4; y++) p.rect(y, 5 + y, 9 - 2 * y, 1, c); p.outline(0.3); });
    out.alert = small(5, 10, p => { p.rect(1, 0, 3, 6, [240, 60, 60]); p.rect(1, 7, 3, 2, [240, 60, 60]); p.outline(0.3); });
    out.zz = small(7, 7, p => { const c = [220, 230, 255]; p.rect(0, 0, 4, 1, c); p.put(2, 1, c); p.put(1, 2, c); p.rect(0, 3, 4, 1, c); p.rect(4, 4, 3, 1, c); p.put(5, 5, c); p.rect(4, 6, 3, 1, c); });
    out.ring = small(24, 10, p => p.ell(12, 5, 11, 4.2, (nx, ny) => (nx * nx + ny * ny > 0.6) ? [255, 230, 90, 230] : null));
    out.pixel = small(1, 1, p => p.put(0, 0, [255, 255, 255]));
    out.blades = drawWindmillBlades();
    // cachorro pastor (3 vistas × 2 frames)
    for (const d of ['side', 'down', 'up']) for (let f = 0; f < 2; f++) out[`dog_${d}_${f}`] = drawDog(d, f);
    // ícones de estado sobre as vacas
    out.sick = small(7, 7, p => { p.ell(3, 3, 3, 3, [120, 200, 90]); p.put(2, 2, [40, 80, 30]); p.put(4, 2, [40, 80, 30]); p.rect(2, 4, 3, 1, [40, 80, 30]); p.outline(0.3); });
    out.hungry = small(7, 7, p => { p.rect(1, 3, 5, 3, [150, 104, 62]); p.rect(2, 1, 1, 2, [226, 196, 110]); p.rect(4, 0, 1, 3, [226, 196, 110]); p.outline(0.3); });
    out.thirsty = small(5, 7, p => { p.ell(2, 4, 2, 2.4, [90, 160, 230]); p.put(2, 1, [90, 160, 230]); p.outline(0.3); });
    out.preg = small(7, 6, p => { const c = [250, 160, 190]; [[1, 0], [2, 0], [4, 0], [5, 0]].forEach(([x, y]) => p.put(x, y, c)); for (let x = 0; x < 7; x++) { p.put(x, 1, c); p.put(x, 2, c); } for (let x = 1; x < 6; x++) p.put(x, 3, c); for (let x = 2; x < 5; x++) p.put(x, 4, c); p.put(3, 5, c); p.outline(0.3); });
    out.ready = small(7, 6, p => { const c = [240, 70, 90]; [[1, 0], [2, 0], [4, 0], [5, 0]].forEach(([x, y]) => p.put(x, y, c)); for (let x = 0; x < 7; x++) { p.put(x, 1, c); p.put(x, 2, c); } for (let x = 1; x < 6; x++) p.put(x, 3, c); for (let x = 2; x < 5; x++) p.put(x, 4, c); p.put(3, 5, c); p.put(1, 1, [255, 200, 210]); p.outline(0.3); });
    out.gold = small(5, 5, p => { const c = [255, 220, 80]; p.put(2, 0, c); p.rect(1, 1, 3, 3, c); p.put(0, 2, c); p.put(4, 2, c); p.put(2, 4, c); p.put(2, 2, [255, 255, 220]); });
    out.mud = small(6, 3, p => { p.ell(3, 1.5, 3, 1.5, [104, 74, 44, 200]); });
    out.rainbow = (() => { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const c = cv.getContext('2d'); ['#ff5a5a', '#ffa64d', '#ffe45a', '#6ddb6d', '#5ab4ff', '#7a6cff', '#c46cff'].forEach((col, i) => { c.strokeStyle = col; c.globalAlpha = 0.55; c.lineWidth = 6; c.beginPath(); c.arc(128, 128, 120 - i * 6, Math.PI, 0); c.stroke(); }); return cv; })();
    return out;
  }
  function drawDog(dir, frame) {
    const p = new Pix(14, 12);
    const C = [176, 120, 62], D = [120, 76, 40], W2 = [240, 230, 210], N = [30, 24, 24];
    const step = frame ? 1 : 0;
    if (dir === 'side') {
      p.rect(2, 5, 8, 4, C); p.rect(3, 8, 5, 1, W2);
      p.rect(3 + step, 9, 1, 2, D); p.rect(8 - step, 9, 1, 2, D); p.rect(4 - step, 9, 1, 2, C); p.rect(9 + step, 9, 1, 2, C);
      p.rect(9, 2, 4, 4, C); p.rect(12, 4, 2, 2, W2); p.put(13, 4, N); p.put(11, 3, N); p.rect(9, 1, 2, 2, D);
      p.line(2, 6, 0, 3 + step, C, 1.2);
    } else {
      const back = dir === 'up';
      p.rect(4, 4, 6, 6, C); p.rect(5, 9, 1, 2 - step, D); p.rect(8, 9, 1, 1 + step, D);
      if (!back) { p.rect(4, 1, 6, 5, C); p.rect(5, 4, 4, 2, W2); p.put(6, 4, N); p.put(5, 2, N); p.put(8, 2, N); p.rect(3, 1, 2, 3, D); p.rect(9, 1, 2, 3, D); }
      else { p.rect(4, 2, 6, 4, C); p.rect(3, 1, 2, 3, D); p.rect(9, 1, 2, 3, D); p.line(7, 9, 7 + (frame ? 2 : -2), 11, C, 1.2); }
    }
    p.outline(0.35);
    return p.canvas();
  }

  window.Art = { Pix, hash, vnoise, fbm, sh, mix, lite, T, isWaterT, cowGeom, drawCow, cowPortrait, COW_FRAMES, drawFarmer, drawDog, groundColor, paintGround, drawFence, drawObject, miscTextures };
})();
