// World: dados da ilha (tiles, cercas, objetos), catálogo, colisão e geração da ilha inicial.
(function () {
  'use strict';
  const T = Art.T;
  const TS = 16;

  // ===== catálogo de construção
  // w,h = footprint em tiles; extra = px de sprite acima do footprint; sw = largura do sprite (centrado)
  const CATALOG = [
    { tab: 'Chão', id: 'p_grass', name: 'Grama', paint: T.GRASS, icon: '🟩' },
    { tab: 'Chão', id: 'p_dirt', name: 'Terra arada', paint: T.DIRT, icon: '🟫' },
    { tab: 'Chão', id: 'p_path', name: 'Caminho de pedra', paint: T.PATH, icon: '⬜' },
    { tab: 'Chão', id: 'p_sand', name: 'Areia', paint: T.SAND, icon: '🟨' },
    { tab: 'Chão', id: 'p_water', name: 'Água', paint: T.WATER, icon: '🟦' },
    { tab: 'Chão', id: 'p_dock', name: 'Ponte / cais', paint: T.DOCK, icon: '🪵' },

    { tab: 'Cercas', id: 'cerca', name: 'Cerca de madeira', fence: 1, icon: '🪵' },
    { tab: 'Cercas', id: 'muro', name: 'Cerca de pedra', fence: 2, icon: '🪨' },
    { tab: 'Cercas', id: 'porteira', name: 'Porteira', fence: 3, icon: '🚪' },

    { tab: 'Estruturas', id: 'curral', name: 'Curral de cruza', w: 7, h: 5, extra: 0, decal: true, pen: true, icon: '💞' },
    { tab: 'Estruturas', id: 'casa', name: 'Casa', w: 5, h: 4, extra: 22, solid: true, icon: '🏠', lights: [[19, -24], [61, -24]] },
    { tab: 'Estruturas', id: 'celeiro', name: 'Celeiro', w: 5, h: 4, extra: 24, solid: true, icon: '🛖' },
    { tab: 'Estruturas', id: 'galpao', name: 'Galpão', w: 3, h: 3, extra: 14, solid: true, icon: '🏚️' },
    { tab: 'Estruturas', id: 'silo', name: 'Silo', w: 2, h: 2, extra: 30, solid: true, icon: '🛢️' },
    { tab: 'Estruturas', id: 'moinho', name: 'Moinho', w: 2, h: 2, extra: 32, solid: true, icon: '🌬️', blades: [16, 22] },
    { tab: 'Estruturas', id: 'ordenha', name: 'Sala de ordenha', w: 4, h: 3, extra: 18, solid: true, icon: '🥛' },
    { tab: 'Estruturas', id: 'laticinio', name: 'Laticínio', w: 3, h: 3, extra: 18, solid: true, icon: '🧀' },
    { tab: 'Estruturas', id: 'laboratorio', name: 'Laboratório', w: 3, h: 3, extra: 20, solid: true, icon: '🔬', lights: [[24, -30]] },
    { tab: 'Estruturas', id: 'quarentena', name: 'Curral de quarentena', w: 5, h: 4, extra: 0, decal: true, pen: true, quar: true, icon: '🏥' },

    { tab: 'Animais', id: 'cocho', name: 'Cocho', w: 2, h: 1, extra: 6, solid: true, icon: '🌾' },
    { tab: 'Animais', id: 'bebedouro', name: 'Bebedouro', w: 2, h: 1, extra: 6, solid: true, icon: '💧' },
    { tab: 'Animais', id: 'feno', name: 'Fardo de feno', w: 1, h: 1, extra: 6, solid: true, icon: '🟨' },
    { tab: 'Animais', id: 'sal', name: 'Cocho de sal', w: 1, h: 1, extra: 6, solid: true, icon: '🧂' },
    { tab: 'Animais', id: 'balanca', name: 'Balança', w: 2, h: 2, extra: 6, solid: false, icon: '⚖️' },
    { tab: 'Animais', id: 'placa', name: 'Placa', w: 1, h: 1, extra: 10, solid: true, icon: '🪧' },
    { tab: 'Animais', id: 'casinha', name: 'Casinha do cachorro', w: 1, h: 1, extra: 10, sw: 20, solid: true, icon: '🐕' },

    { tab: 'Natureza', id: 'macieira', name: 'Macieira', w: 1, h: 1, extra: 30, sw: 36, solid: true, icon: '🍎' },
    { tab: 'Natureza', id: 'pinheiro', name: 'Pinheiro', w: 1, h: 1, extra: 36, sw: 30, solid: true, icon: '🌲' },
    { tab: 'Natureza', id: 'palmeira', name: 'Palmeira', w: 1, h: 1, extra: 40, sw: 40, solid: true, icon: '🌴' },
    { tab: 'Natureza', id: 'arbusto', name: 'Arbusto', w: 1, h: 1, extra: 4, sw: 20, solid: true, icon: '🌳' },
    { tab: 'Natureza', id: 'flores', name: 'Flores', w: 1, h: 1, extra: 0, solid: false, noShadow: true, icon: '🌼' },
    { tab: 'Natureza', id: 'pedra', name: 'Pedra', w: 1, h: 1, extra: 2, sw: 18, solid: true, icon: '🪨' },

    { tab: 'Decoração', id: 'espantalho', name: 'Espantalho', w: 1, h: 1, extra: 20, sw: 18, solid: true, icon: '🧑‍🌾' },
    { tab: 'Decoração', id: 'carroca', name: 'Carroça', w: 2, h: 1, extra: 12, solid: true, icon: '🛒' },
    { tab: 'Decoração', id: 'lampiao', name: 'Lampião', w: 1, h: 1, extra: 18, solid: true, icon: '🏮', lights: [[8, -28]] },
    { tab: 'Decoração', id: 'caixa_correio', name: 'Caixa de correio', w: 1, h: 1, extra: 8, solid: true, icon: '📫' },
    { tab: 'Decoração', id: 'trofeus', name: 'Estante de troféus', w: 2, h: 1, extra: 16, solid: true, icon: '🏆' },
  ];
  // custo (🪙 por item, por tile em chão/cerca) e nível da fazenda para liberar
  const COST = { p_grass: 1, p_dirt: 1, p_path: 2, p_sand: 1, p_water: 3, p_dock: 4, cerca: 2, muro: 4, porteira: 15,
    curral: 300, casa: 800, celeiro: 600, galpao: 250, silo: 200, moinho: 300, ordenha: 700, laticinio: 900, laboratorio: 1200, quarentena: 250,
    cocho: 60, bebedouro: 60, feno: 10, sal: 30, balanca: 120, placa: 10, casinha: 80,
    macieira: 15, pinheiro: 10, palmeira: 15, arbusto: 5, flores: 3, pedra: 3,
    espantalho: 20, carroca: 40, lampiao: 30, caixa_correio: 15, trofeus: 150 };
  const LEVEL = { ordenha: 2, quarentena: 2, laticinio: 3, laboratorio: 4, trofeus: 3 };
  CATALOG.forEach(d => { d.cost = COST[d.id] || 0; d.lvl = LEVEL[d.id] || 1; });
  const SHELTER = ['celeiro', 'galpao', 'ordenha', 'laticinio'];
  const SHADE = SHELTER.concat(['macieira', 'pinheiro', 'palmeira', 'silo', 'casa', 'laboratorio']);
  const SPECIAL = [
    { id: 'barco', name: 'Barco da Feira', w: 3, h: 2, extra: 20, sw: 56, solid: true, water: true, icon: '⛵' },
  ];
  const DEFS = {};
  CATALOG.concat(SPECIAL).forEach(d => { DEFS[d.id] = d; });
  const TABS = ['Chão', 'Cercas', 'Estruturas', 'Animais', 'Natureza', 'Decoração'];

  class World {
    constructor(W, H) {
      this.W = W; this.H = H;
      this.tiles = new Uint8Array(W * H);
      this.fence = new Uint8Array(W * H);      // 0 nada, 1 madeira, 2 pedra, 3 porteira
      this.gate = new Uint8Array(W * H);       // porteira aberta
      this.fenceOwner = new Int32Array(W * H); // uid do curral dono (0 = livre)
      this.occ = new Int32Array(W * H);        // uid do objeto no tile
      this.objects = new Map();
      this.nextUid = 1;
    }
    idx(tx, ty) { return ty * this.W + tx; }
    inside(tx, ty) { return tx >= 0 && ty >= 0 && tx < this.W && ty < this.H; }
    tile(tx, ty) { return this.inside(tx, ty) ? this.tiles[ty * this.W + tx] : T.DEEP; }
    setTile(tx, ty, t) { if (this.inside(tx, ty)) this.tiles[ty * this.W + tx] = t; }
    isLand(tx, ty) { const t = this.tile(tx, ty); return !Art.isWaterT(t); }
    walkableTile(tx, ty) { const t = this.tile(tx, ty); return t === T.DOCK || !Art.isWaterT(t); }
    // passGates: porteira fechada conta como livre (vaca guiada até o curral: o peão abre e fecha)
    blocked(tx, ty, passGates) {
      if (!this.inside(tx, ty)) return true;
      const i = ty * this.W + tx;
      if (!this.walkableTile(tx, ty)) return true;
      const f = this.fence[i];
      if (f && !(f === 3 && (this.gate[i] || passGates))) return true;
      const o = this.occ[i];
      if (o) { const ob = this.objects.get(o); if (ob && DEFS[ob.id].solid) return true; }
      return false;
    }
    blockedPx(x, y, passGates) { return this.blocked(Math.floor(x / TS), Math.floor(y / TS), passGates); }
    // A* em 4 direções na grade de tiles; devolve lista de tiles [[tx,ty],...] sem o inicial, ou null
    findPath(sx, sy, gx, gy, passGates, maxNodes) {
      const W = this.W, H = this.H, N = W * H;
      if (this.blocked(gx, gy, passGates)) return null;
      maxNodes = maxNodes || 6000;
      const g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
      const heap = [];
      const push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
      const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
      const s = sy * W + sx, goal = gy * W + gx;
      g[s] = 0; push(s, Math.abs(gx - sx) + Math.abs(gy - sy));
      let n = 0;
      while (heap.length && n++ < maxNodes) {
        const k = pop()[1];
        if (closed[k]) continue;
        if (k === goal) {
          const out = []; let c = k;
          while (c !== s) { out.push([c % W, Math.floor(c / W)]); c = from[c]; }
          return out.reverse();
        }
        closed[k] = 1;
        const x = k % W, y = Math.floor(k / W);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const nk = ny * W + nx;
          if (closed[nk] || this.blocked(nx, ny, passGates)) continue;
          const ng = g[k] + 1;
          if (ng < g[nk]) { g[nk] = ng; from[nk] = k; push(nk, ng + Math.abs(gx - nx) + Math.abs(gy - ny)); }
        }
      }
      return null;
    }
    fenceMask(tx, ty) {
      const f = (x, y) => this.inside(x, y) && this.fence[this.idx(x, y)] > 0;
      return (f(tx, ty - 1) ? 1 : 0) | (f(tx + 1, ty) ? 2 : 0) | (f(tx, ty + 1) ? 4 : 0) | (f(tx - 1, ty) ? 8 : 0);
    }
    gateVertical(tx, ty) {
      const m = this.fenceMask(tx, ty);
      return (m & 5) && !(m & 10);
    }

    canPlace(def, x, y, ignoreUid) {
      for (let j = 0; j < def.h; j++) for (let i = 0; i < def.w; i++) {
        const tx = x + i, ty = y + j;
        if (!this.inside(tx, ty)) return false;
        const k = this.idx(tx, ty);
        if (def.water ? this.isLand(tx, ty) : !this.isLand(tx, ty)) return false;
        if (this.occ[k] && this.occ[k] !== ignoreUid) return false;
        if (this.fence[k] && !(ignoreUid && this.fenceOwner[k] === ignoreUid)) return false;
      }
      return true;
    }
    place(id, x, y, flip, uid) {
      const def = DEFS[id];
      uid = uid || this.nextUid++;
      this.nextUid = Math.max(this.nextUid, uid + 1);
      const ob = { uid, id, x, y, flip: !!flip };
      this.objects.set(uid, ob);
      for (let j = 0; j < def.h; j++) for (let i = 0; i < def.w; i++) this.occ[this.idx(x + i, y + j)] = uid;
      if (def.pen) {
        const gx = x + Math.floor(def.w / 2);
        for (let j = 0; j < def.h; j++) for (let i = 0; i < def.w; i++) {
          const edge = i === 0 || j === 0 || i === def.w - 1 || j === def.h - 1;
          if (!edge) continue;
          const k = this.idx(x + i, y + j);
          this.fence[k] = (j === def.h - 1 && x + i === gx) ? 3 : 1;
          this.gate[k] = 0;
          this.fenceOwner[k] = uid;
        }
      }
      return ob;
    }
    remove(uid) {
      const ob = this.objects.get(uid);
      if (!ob) return null;
      const def = DEFS[ob.id];
      for (let j = 0; j < def.h; j++) for (let i = 0; i < def.w; i++) {
        const k = this.idx(ob.x + i, ob.y + j);
        if (this.occ[k] === uid) this.occ[k] = 0;
        if (this.fenceOwner[k] === uid) { this.fence[k] = 0; this.gate[k] = 0; this.fenceOwner[k] = 0; }
      }
      this.objects.delete(uid);
      return ob;
    }
    objectAt(tx, ty) { if (!this.inside(tx, ty)) return null; const u = this.occ[this.idx(tx, ty)]; return u ? this.objects.get(u) : null; }
    pens() {
      const out = [];
      this.objects.forEach(ob => {
        const d = DEFS[ob.id];
        if (d.pen && !d.quar) out.push({ uid: ob.uid, x0: ob.x + 1, y0: ob.y + 1, x1: ob.x + d.w - 2, y1: ob.y + d.h - 2, gx: ob.x + Math.floor(d.w / 2), gy: ob.y + d.h - 1 });
      });
      return out;
    }
    quarantines() {
      const out = [];
      this.objects.forEach(ob => { const d = DEFS[ob.id]; if (d.quar) out.push({ uid: ob.uid, quar: true, x0: ob.x + 1, y0: ob.y + 1, x1: ob.x + d.w - 2, y1: ob.y + d.h - 2 }); });
      return out;
    }
    count(id) { let n = 0; this.objects.forEach(ob => { if (ob.id === id) n++; }); return n; }
    // algum objeto da lista a até r tiles (borda do footprint) do ponto em px
    near(px, py, ids, r) {
      const tx = px / 16, ty = py / 16;
      for (const ob of this.objects.values()) {
        if (!ids.includes(ob.id)) continue;
        const d = DEFS[ob.id];
        const dx = Math.max(ob.x - tx, 0, tx - (ob.x + d.w)), dy = Math.max(ob.y - ty, 0, ty - (ob.y + d.h));
        if (Math.hypot(dx, dy) <= r) return ob;
      }
      return null;
    }
    sheltered(px, py) { return !!this.near(px, py, SHELTER, 3); }
    shaded(px, py) { return !!this.near(px, py, SHADE, 4); }
    // áreas cercadas (pastos): regiões fechadas por cerca/porteira fechada
    pastures() {
      const W = this.W, N = W * this.H, lab = new Int32Array(N).fill(-1), out = [];
      for (let i = 0; i < N; i++) {
        if (lab[i] >= 0 || this.blocked(i % W, Math.floor(i / W))) continue;
        const id = out.length, q = [i], tiles = [];
        lab[i] = id;
        let open = false;
        while (q.length) {
          const k = q.pop(); tiles.push(k);
          if (tiles.length > 3000) open = true;
          const x = k % W, y = Math.floor(k / W);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy, nk = ny * W + nx;
            if (nx < 0 || ny < 0 || nx >= W || ny >= this.H || lab[nk] >= 0 || this.blocked(nx, ny)) continue;
            lab[nk] = id; q.push(nk);
          }
        }
        out.push({ id, tiles, open });
      }
      return out.filter(r => !r.open && r.tiles.length >= 20);
    }
    lights() {
      const out = [];
      this.objects.forEach(ob => {
        const d = DEFS[ob.id];
        if (!d.lights) return;
        const W = d.sw || d.w * 16;
        const left = ob.x * 16 + (d.w * 16 - W) / 2, bottom = (ob.y + d.h) * 16;
        d.lights.forEach(([lx, ly]) => out.push({ x: left + (ob.flip ? W - lx : lx), y: bottom + ly, big: d.id === 'lampiao' }));
      });
      return out;
    }

    serialize() {
      let tiles = '', fence = '';
      for (let i = 0; i < this.tiles.length; i++) tiles += String.fromCharCode(48 + this.tiles[i]);
      const gates = [];
      for (let i = 0; i < this.fence.length; i++) {
        fence += String.fromCharCode(48 + (this.fenceOwner[i] ? 0 : this.fence[i]));
        if (this.gate[i]) gates.push(i);
      }
      const objs = [];
      this.objects.forEach(o => objs.push([o.uid, o.id, o.x, o.y, o.flip ? 1 : 0]));
      return { W: this.W, H: this.H, tiles, fence, gates, objs, nextUid: this.nextUid };
    }
    static deserialize(s) {
      const w = new World(s.W, s.H);
      for (let i = 0; i < w.tiles.length; i++) w.tiles[i] = s.tiles.charCodeAt(i) - 48;
      for (let i = 0; i < w.fence.length; i++) w.fence[i] = s.fence.charCodeAt(i) - 48;
      s.objs.forEach(([uid, id, x, y, f]) => { if (DEFS[id]) w.place(id, x, y, !!f, uid); });
      (s.gates || []).forEach(i => { if (w.fence[i] === 3) w.gate[i] = 1; });
      w.nextUid = Math.max(w.nextUid, s.nextUid || 1);
      return w;
    }
  }

  // ===== geração da ilha inicial
  function generate() {
    const W = 96, H = 96;
    const w = new World(W, H);
    const seed = 1 + Math.floor(Math.random() * 9999);
    const cx = 48, cy = 50;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const d = Math.hypot((x - cx) * 1.0, (y - cy) * 1.08);
      let h = 1 - d / 40 + (Art.fbm(x / 9, y / 9, seed) - 0.5) * 0.55;
      if (d < 30) h = Math.max(h, 0.2);
      let t = h < -0.14 ? T.DEEP : (h < 0 ? T.WATER : (h < 0.08 ? T.SAND : T.GRASS));
      w.setTile(x, y, t);
    }
    // lago
    for (let y = 30; y < 44; y++) for (let x = 60; x < 74; x++) {
      const e = ((x - 66.5) / 4.6) ** 2 + ((y - 36.5) / 3.6) ** 2;
      if (e < 1) w.setTile(x, y, T.WATER);
      else if (e < 1.5 && w.tile(x, y) === T.GRASS) w.setTile(x, y, T.SAND);
    }
    // caminhos
    for (let x = 26; x <= 60; x++) w.setTile(x, 40, T.PATH);
    for (let y = 38; y <= 39; y++) { w.setTile(32, y, T.PATH); w.setTile(40, y, T.PATH); }
    // descida até a praia + cais
    let y = 41;
    while (y < H && w.isLand(58, y)) { if (w.tile(58, y) === T.GRASS) w.setTile(58, y, T.PATH); y++; }
    const dockY0 = y;
    for (let k = 0; k < 5; k++) { w.setTile(58, dockY0 + k, T.DOCK); w.setTile(59, dockY0 + k, T.DOCK); }
    const boatY = dockY0 + 3;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) if (w.isLand(60 + i, boatY + j)) w.setTile(60 + i, boatY + j, T.WATER);
    // horta
    for (let yy = 47; yy <= 52; yy++) for (let xx = 60; xx <= 66; xx++) w.setTile(xx, yy, T.DIRT);

    // pasto inicial (cerca de madeira) com porteira em cima
    for (let x = 27; x <= 45; x++) for (const yy of [42, 55]) w.fence[w.idx(x, yy)] = 1;
    for (let yy = 42; yy <= 55; yy++) for (const x of [27, 45]) w.fence[w.idx(x, yy)] = 1;
    w.fence[w.idx(36, 42)] = 3;

    const P = (id, x, y, f) => { if (w.canPlace(DEFS[id], x, y)) return w.place(id, x, y, f); return null; };
    P('casa', 30, 34); P('celeiro', 38, 33); P('silo', 43, 35); P('galpao', 47, 36); P('moinho', 54, 31);
    P('curral', 49, 43);
    P('cocho', 29, 44); P('bebedouro', 29, 46); P('feno', 43, 44); P('feno', 43, 45); P('sal', 43, 47);
    P('placa', 34, 41); P('lampiao', 38, 41); P('lampiao', 57, 41); P('caixa_correio', 29, 39); P('carroca', 51, 38);
    P('balanca', 60, 43); P('espantalho', 63, 49); P('lampiao', 28, 37);
    P('barco', 60, boatY);
    for (let i = 0; i < 6; i++) P('flores', 31 + i * 3, 41);

    // natureza aleatória fora da área da fazenda
    const inFarm = (x, y) => x >= 24 && x <= 70 && y >= 28 && y <= 58;
    let tries = 0, trees = 0;
    while (trees < 120 && tries < 6000) {
      tries++;
      const x = Math.floor(Math.random() * W), yy = Math.floor(Math.random() * H);
      const t = w.tile(x, yy);
      if (inFarm(x, yy) && Math.random() < 0.9) continue;
      if (t === T.GRASS) {
        const r = Math.random();
        const id = r < 0.38 ? 'pinheiro' : (r < 0.62 ? 'macieira' : (r < 0.78 ? 'arbusto' : (r < 0.9 ? 'flores' : 'pedra')));
        if (P(id, x, yy)) trees++;
      } else if (t === T.SAND && Math.random() < 0.25) {
        if (P(Math.random() < 0.7 ? 'palmeira' : 'pedra', x, yy)) trees++;
      }
    }
    const spawn = { x: 58 * 16 + 16, y: (dockY0 + 1) * 16 + 8 };
    return { world: w, dock: spawn, playerStart: { x: 36 * 16 + 8, y: 40 * 16 + 10 } };
  }

  window.WorldLib = { World, CATALOG, DEFS, TABS, generate, TS, SHELTER, SHADE };
})();
