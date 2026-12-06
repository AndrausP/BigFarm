// Game: cenas Phaser (Main = mundo; Overlay = dia/noite, clima, luzes).
// A cena Main é montada por mixins: save.js, cowAI.js, input.js, build.js, farmlife.js, api.js.
(function () {
  'use strict';
  const { TS, dist, rnd, upscaleURL, DAY_LEN } = VAU;
  const { DEFS } = WorldLib;
  const COW_DIRS = ['side', 'down', 'up'];
  const WX_ICON = { nublado: '☁️', chuva: '🌧️', neblina: '🌫️', tempestade: '⛈️' };

  class Main extends Phaser.Scene {
    constructor() { super('Main'); }

    create() {
      this.loadState(); // save.js: world, herd, econ, farm, tempo, clima, settings
      const W = this.world.W, H = this.world.H;

      // ---- texturas
      const misc = Art.miscTextures();
      Object.keys(misc).forEach(k => this.textures.addCanvas(k, misc[k]));
      this.buildFarmerTex();
      for (let m = 0; m < 16; m++) { this.textures.addCanvas('fw' + m, Art.drawFence('wood', m)); this.textures.addCanvas('fs' + m, Art.drawFence('stone', m)); }
      this.textures.addCanvas('gh0', Art.drawFence('gate', 0, false, false)); this.textures.addCanvas('gh1', Art.drawFence('gate', 0, true, false));
      this.textures.addCanvas('gv0', Art.drawFence('gate', 0, false, true)); this.textures.addCanvas('gv1', Art.drawFence('gate', 0, true, true));

      // ---- chão
      this.groundTex = this.textures.createCanvas('ground', W * TS, H * TS);
      Art.paintGround(this.groundTex.getContext(), this.world, 0, 0, W - 1, H - 1);
      this.groundTex.refresh();
      this.add.image(0, 0, 'ground').setOrigin(0, 0).setDepth(-1e6);
      this.dirty = null;

      // ---- objetos e cercas
      this.objSprites = new Map();
      this.world.objects.forEach(ob => this.addObjSprite(ob));
      this.fenceSpr = new Map();
      for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) if (this.world.fence[ty * W + tx]) this.updateFenceCell(tx, ty);
      this.lightsList = this.world.lights();

      // ---- jogador
      const ps = this.playerStart;
      this.player = { x: ps.x, y: ps.y, dir: 'down', frame: 0, animT: 0, moving: false, lastTrail: null };
      this.player.shadow = this.add.image(ps.x, ps.y, 'shadow').setScale(0.42, 0.55).setDepth(-4e5);
      this.player.spr = this.add.image(ps.x, ps.y, 'far_down_0').setOrigin(0.5, 21 / 22);

      // ---- vacas
      this.cows = new Map();
      this.herd.animals.forEach(a => {
        const p = this.savedCows[a.id];
        const pos = p ? { x: p[0], y: p[1] } : this.randomFreeIn(28, 43, 44, 54);
        this.spawnCow(a, pos.x, pos.y);
      });
      this.spawnStartFounders(); // save.js: jogo novo (carreira/criativo/desafio)
      this.lassoCow = null;
      this.rope = this.add.graphics().setDepth(2e5);
      this.gridG = this.add.graphics().setDepth(3e5);
      this.ghostG = this.add.graphics().setDepth(3e5 + 1);
      this.ghost = this.add.image(0, 0, 'pixel').setVisible(false).setDepth(3e5 + 2).setAlpha(0.7);
      this.arrow = this.add.image(0, 0, 'arrow').setVisible(false).setDepth(2e5 + 1);
      this.arrowT = 0; this.arrowCow = null;
      this.initDog(); // farmlife.js

      // ---- câmera
      const cam = this.cameras.main;
      cam.setBounds(0, 0, W * TS, H * TS);
      cam.setZoom(this.settings.zoom || 3);
      cam.startFollow(this.player.spr, true, 0.15, 0.15);
      cam.setRoundPixels(true);

      // ---- construção
      this.build = { on: false, sel: null, tool: 'place', flip: false, grid: true, stroke: null, moving: null, undo: [], lastCell: null };

      // ---- input
      this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SHIFT');
      this.input.keyboard.on('keydown', e => this.onKey(e));
      this.input.on('pointerdown', p => this.onPointerDown(p));
      this.input.on('pointerup', p => this.onPointerUp(p));
      this.input.on('wheel', (p, objs, dx, dy) => this.zoomBy(dy > 0 ? -0.5 : 0.5));
      const unlock = () => { Sfx.ensure(); Sfx.setMusic(!!this.settings.music, this.settings.musicVol); };
      window.addEventListener('pointerdown', unlock, { once: true });
      window.addEventListener('keydown', unlock, { once: true });

      // ---- UI
      this.speed = 1; this.photo = false;
      UI.init(this.makeApi());
      this.hudT = 0; this.saveT = 15; this.slowT = 0; this.iconT = 0;
      window.addEventListener('beforeunload', () => this.saveGame());
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.saveGame(); });
      this.scene.launch('Overlay');
      this.ready = true;
      this.afterLoad(); // save.js: boas-vindas, avisos de migração
    }

    zoomBy(d) {
      const cam = this.cameras.main;
      const z = Phaser.Math.Clamp(cam.zoom + d, 1.5, this.photo ? 10 : 6);
      cam.setZoom(z); this.settings.zoom = Math.min(z, 6); this.saveSettings();
    }
    buildFarmerTex() {
      const pal = this.farm.farmer;
      for (const d of ['down', 'side', 'up']) for (let f = 0; f < 3; f++) {
        const key = `far_${d}_${f}`;
        if (this.textures.exists(key)) this.textures.remove(key);
        this.textures.addCanvas(key, Art.drawFarmer(d, f, pal));
      }
      if (this.player && this.player.spr) this.player.spr.setTexture(`far_${this.player.dir}_${this.player.frame}`);
    }

    // ======================================================================
    // texturas de vaca
    cowG(a) {
      const { G, info } = Genome.phenotype(a);
      Life.decorate(G, a, { season: Life.season(this.day), now: this.now() });
      return { G, info };
    }
    // texturas por direção, sob demanda (cada direção custa ~1/3; as outras são geradas quando a vaca vira)
    buildCowDir(c, dir) {
      for (const [pose, f] of Art.COW_FRAMES) {
        const r = Art.drawCow(c.G, dir, pose, f);
        const key = `c${c.id}_${c.ver}_${dir}_${pose}${f}`;
        this.textures.addCanvas(key, r.canvas);
        c.keys.push(key);
        c.meta[key] = r.footY / r.canvas.height;
      }
      c.dirs.add(dir);
    }
    // reconstrução pesada espalhada: 1 vaca por frame (virada do dia, estação)
    queueRebuild(c) { (this.texQueue || (this.texQueue = new Set())).add(c.id); }
    drainRebuild() {
      if (!this.texQueue || !this.texQueue.size) return;
      const id = this.texQueue.values().next().value;
      this.texQueue.delete(id);
      const c = this.cows.get(id);
      if (c) this.buildCowTex(c);
    }
    buildCowTex(c) {
      const old = c.keys || [];
      c.ver = (c.ver || 0) + 1;
      const { G, info } = this.cowG(c.a);
      c.G = G; c.info = info; c.keys = []; c.meta = {}; c.dirs = new Set(); c.curKey = null;
      this.buildCowDir(c, c.dir || 'side');
      if (this.texQueue) this.texQueue.delete(c.id);
      c.geom = Art.cowGeom(G);
      c.portrait = null;
      const tp = info.temper;
      const bondCalm = 0.15 * (c.a.bond || 0) / 5;
      c.calm = Math.min(1, tp.calm + bondCalm); c.curious = tp.curious; c.lazy = tp.lazy;
      c.rare = info.badges.some(b => b.startsWith('⭐')) || !!c.a.mark;
      c.speed = 22 * (1 - c.lazy * 0.3) * (c.a.calf ? 1.25 : 1) * Math.min(1.35, Math.max(0.75, Math.sqrt(c.geom.s)));
      if (c.spr) this.applyFrame(c);
      old.forEach(k => this.textures.remove(k));
    }
    applyFrame(c) {
      if (!c.dirs.has(c.dir)) this.buildCowDir(c, c.dir);
      const pf = c.pose === 'stand' ? 'stand0' : (c.pose === 'lie' ? 'lie0' : c.pose + c.frame);
      const key = `c${c.id}_${c.ver}_${c.dir}_${pf}`;
      if (c.curKey !== key) {
        c.spr.setTexture(key).setOrigin(0.5, c.meta[key]);
        c.curKey = key;
      }
      c.spr.setFlipX(c.dir === 'side' && c.flip);
      const g = c.geom;
      const sw = c.dir === 'side' ? g.bodyL + 6 * g.s : g.bodyW + 4 * g.s;
      c.shadow.setScale(sw / 32, Math.max(0.35, g.s * 0.75));
    }
    spawnCow(a, x, y) {
      Life.ensureAnimal(a, this.now(), false);
      const c = { a, id: a.id, x, y, dir: 'side', flip: rnd() < 0.5, pose: 'stand', frame: 0, state: 'idle', t: rnd() * 3, animT: 0, react: rnd(), path: [], lassoed: false, resistT: 0, stuck: 0, tgt: null, emoteT: 0, sparkT: rnd() * 3 };
      c.shadow = this.add.image(x, y, 'shadow').setDepth(-4e5);
      c.spr = this.add.image(x, y, 'pixel');
      c.emote = this.add.image(x, y, 'alert').setVisible(false);
      c.icon = this.add.image(x, y, 'sick').setVisible(false);
      this.buildCowTex(c);
      this.cows.set(a.id, c);
      this.unstick(c);
      return c;
    }
    removeCow(id) {
      const c = this.cows.get(id);
      if (!c) return;
      if (this.lassoCow === c) this.lassoCow = null;
      c.spr.destroy(); c.shadow.destroy(); c.emote.destroy(); c.icon.destroy();
      c.keys.forEach(k => this.textures.remove(k));
      this.cows.delete(id);
    }
    portrait(id) {
      const c = this.cows.get(id);
      const a = c ? c.a : Herd.find(this.herd, id);
      if (!a) return '';
      if (c && c.portrait) return c.portrait;
      const url = upscaleURL(Art.cowPortrait(this.cowG(a).G).canvas, 3);
      if (c) c.portrait = url;
      return url;
    }
    // retrato grande da ficha: escala normalizada (~4,5× o tamanho base), vista lado/frente/trás; cache por versão
    // retrato da ficha: renderizador de bovinos (Bovine), recortado e ampliado 4× sem suavizar
    portraitBig(id) {
      const c = this.cows.get(id);
      const a = c ? c.a : Herd.find(this.herd, id);
      if (!a) return '';
      if (c && c.big && c.big.ver === c.ver) return c.big.url;
      const url = Bovine.upscale(Bovine.render(a, this.cowG(a).G).canvas, 4, 3).toDataURL();
      if (c) c.big = { ver: c.ver, url };
      return url;
    }
    rebuildAll() { this.cows.forEach(c => this.queueRebuild(c)); }

    // ======================================================================
    // objetos / cercas
    objTex(id, flip) {
      const key = 'o_' + id + (flip ? '_f' : '');
      if (!this.textures.exists(key)) this.textures.addCanvas(key, Art.drawObject(DEFS[id], flip));
      return key;
    }
    addObjSprite(ob) {
      const d = DEFS[ob.id];
      const W = d.sw || d.w * TS, H = d.h * TS + (d.extra || 0);
      const x = ob.x * TS + d.w * TS / 2, y = (ob.y + d.h) * TS;
      const spr = this.add.image(x, y, this.objTex(ob.id, ob.flip)).setOrigin(0.5, 1);
      spr.setDepth(d.decal ? -5e5 : y - 1);
      const rec = { main: spr, extra: [] };
      if (d.blades) {
        const b = this.add.image(x - W / 2 + d.blades[0], y - H + d.blades[1], 'blades').setDepth(y - 0.5);
        rec.extra.push(b); rec.blades = b;
      }
      this.objSprites.set(ob.uid, rec);
      this.worldVer = (this.worldVer || 0) + 1;
    }
    removeObjSprite(uid) {
      const r = this.objSprites.get(uid);
      if (!r) return;
      r.main.destroy(); r.extra.forEach(e => e.destroy());
      this.objSprites.delete(uid);
      this.worldVer = (this.worldVer || 0) + 1;
    }
    updateFenceCell(tx, ty) {
      const w = this.world;
      if (!w.inside(tx, ty)) return;
      const i = w.idx(tx, ty), f = w.fence[i];
      let spr = this.fenceSpr.get(i);
      this.worldVer = (this.worldVer || 0) + 1;
      if (!f) { if (spr) { spr.destroy(); this.fenceSpr.delete(i); } return; }
      const key = f === 3 ? ((w.gateVertical(tx, ty) ? 'gv' : 'gh') + (w.gate[i] ? 1 : 0)) : ((f === 1 ? 'fw' : 'fs') + w.fenceMask(tx, ty));
      if (!spr) { spr = this.add.image(tx * TS + 8, (ty + 1) * TS + 1, key).setOrigin(0.5, 1).setDepth((ty + 1) * TS - 2); this.fenceSpr.set(i, spr); }
      else spr.setTexture(key);
    }
    refreshFenceAround(tx, ty) { for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) this.updateFenceCell(tx + dx, ty + dy); }
    refreshObjFences(ob) {
      const d = DEFS[ob.id];
      if (!d.pen) return;
      for (let j = -1; j <= d.h; j++) for (let i = -1; i <= d.w; i++) this.updateFenceCell(ob.x + i, ob.y + j);
    }
    markDirty(tx, ty) {
      const d = this.dirty;
      this.worldVer = (this.worldVer || 0) + 1;
      if (!d) this.dirty = { x0: tx, y0: ty, x1: tx, y1: ty };
      else { d.x0 = Math.min(d.x0, tx); d.y0 = Math.min(d.y0, ty); d.x1 = Math.max(d.x1, tx); d.y1 = Math.max(d.y1, ty); }
    }

    // ======================================================================
    // movimento / colisão
    moveEnt(e, dx, dy, r) {
      const w = this.world;
      let moved = 0;
      if (dx) {
        const nx = e.x + dx, ex = nx + Math.sign(dx) * r;
        if (!w.blockedPx(ex, e.y, e.passGates) && !w.blockedPx(ex, e.y - 3, e.passGates)) { e.x = nx; moved += Math.abs(dx); }
      }
      if (dy) {
        const ny = e.y + dy, ey = ny + (dy > 0 ? 1 : -3);
        if (!w.blockedPx(e.x - r * 0.7, ey, e.passGates) && !w.blockedPx(e.x + r * 0.7, ey, e.passGates)) { e.y = ny; moved += Math.abs(dy); }
      }
      return moved;
    }
    unstick(e) {
      const w = this.world;
      if (!w.blockedPx(e.x, e.y, e.passGates)) return;
      const tx = Math.floor(e.x / TS), ty = Math.floor(e.y / TS);
      for (let r = 1; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (!w.blocked(tx + dx, ty + dy)) { e.x = (tx + dx) * TS + 8; e.y = (ty + dy) * TS + 10; return; }
      }
    }
    randomFreeIn(x0, y0, x1, y1) {
      for (let k = 0; k < 200; k++) {
        const tx = x0 + Math.floor(rnd() * (x1 - x0 + 1)), ty = y0 + Math.floor(rnd() * (y1 - y0 + 1));
        if (!this.world.blocked(tx, ty)) return { x: tx * TS + 4 + rnd() * 8, y: ty * TS + 6 + rnd() * 6 };
      }
      return { x: x0 * TS + 8, y: y0 * TS + 8 };
    }
    entityOn(tx, ty) {
      const inT = e => Math.floor(e.x / TS) === tx && Math.floor(e.y / TS) === ty;
      if (inT(this.player)) return true;
      for (const c of this.cows.values()) if (inT(c)) return true;
      return false;
    }

    // ======================================================================
    // tempo / clima
    nightness() {
      const h = this.time01 * 24;
      if (h >= 7 && h < 18) return 0;
      if (h >= 20 || h < 5) return 1;
      if (h >= 18) return (h - 18) / 2;
      return 1 - (h - 5) / 2;
    }
    clockText() {
      const mins = Math.floor(this.time01 * 24 * 60);
      return `Dia ${this.day} · ${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    }
    updateWeather(dt) {
      const w = this.weather, f = this.farm;
      // acumula o clima do dia (o tick diário usa)
      const k = w.kind;
      if (k === 'chuva') f.wx.rain += dt / DAY_LEN;
      if (k === 'tempestade') f.wx.storm += dt / DAY_LEN;
      if (k === 'sol' && this.nightness() < 0.5) f.wx.sun += dt / DAY_LEN * 2;
      w.t -= dt;
      if (w.t > 0) return;
      const h = this.time01 * 24, r = rnd(), se = Life.season(this.day).i;
      const rainP = [0.3, 0.15, 0.3, 0.2][se], cloudP = [0.25, 0.2, 0.3, 0.35][se];
      let nk = 'sol';
      if (f.events.stormDay === this.day && h > 8 && h < 20 && !f.events.stormDone) { nk = 'tempestade'; f.events.stormDone = true; }
      else if (h > 4.5 && h < 9 && r < (se === 3 ? 0.6 : 0.4)) nk = 'neblina';
      else if (r < rainP) nk = 'chuva';
      else if (r < rainP + cloudP) nk = 'nublado';
      if (k === 'tempestade' && nk !== 'tempestade') this.stormDamage(); // farmlife.js
      if ((k === 'chuva' || k === 'tempestade') && nk === 'sol' && h > 7 && h < 18 && rnd() < 0.3) this.startRainbow(); // farmlife.js
      if (nk !== k) UI.toast({ sol: '☀️ O tempo abriu.', nublado: '☁️ Ficou nublado.', chuva: '🌧️ Começou a chover.', neblina: '🌫️ Neblina da manhã.', tempestade: '⛈️ Tempestade! Os animais ficam assustados.' }[nk], nk === 'tempestade' ? 'warn' : '');
      w.kind = nk; w.t = nk === 'tempestade' ? 90 + rnd() * 60 : 120 + rnd() * 200;
    }
    now() { return this.day + this.time01; } // tempo de jogo em dias (fracionário)

    // ======================================================================
    // loop
    update(time, delta) {
      const rdt = Math.min(0.05, delta / 1000);
      const steps = this.photo ? 0 : this.speed;
      for (let i = 0; i < steps; i++) this.simStep(rdt);
      if (!this.photo) this.updatePlayer(rdt);
      this.updateDog(rdt);
      this.drawRope();
      this.updateArrow(rdt);
      this.objSprites.forEach(r => { if (r.blades) r.blades.rotation += rdt * steps * (this.weather.kind === 'chuva' || this.weather.kind === 'tempestade' ? 1.6 : 0.8); });
      if (this.build.on) this.updateBuildGhost(); else { this.ghost.setVisible(false); this.ghostG.clear(); this.gridG.clear(); this.updateHover(); }
      if (this.dirty) {
        const d = this.dirty;
        Art.paintGround(this.groundTex.getContext(), this.world, d.x0 - 1, d.y0 - 1, d.x1 + 1, d.y1 + 1);
        this.groundTex.refresh();
        this.dirty = null;
      }
      this.cows.forEach(c => this.updateCowIcon(c, rdt));
      this.drainRebuild();
      this.hudT -= rdt;
      if (this.hudT <= 0) {
        this.hudT = 0.25;
        const n = this.nightness(), wk = this.weather.kind, se = Life.season(this.day);
        UI.hud({ clock: this.clockText(), weather: wk === 'sol' ? (n > 0.5 ? '🌙' : '☀️') : WX_ICON[wk], season: se, count: Herd.load(this.herd), max: Herd.cap(this.herd),
          coins: this.econ.coins, creative: this.farm.mode === 'criativo', xp: this.econ.xp, orders: this.econ.orders.length, speed: this.photo ? 0 : this.speed,
          mission: Goals.currentMission(this.farm, this.goalState()), order: this.econ.orders[0], unread: this.farm.unread, challenge: this.challengeStatus() });
        this.updateHint();
        this.periodic(); // farmlife.js: crescer, partos, missões, desafio
        Sfx.setMood({ night: n, season: se.i, rain: wk === 'chuva' || wk === 'tempestade' });
      }
      this.slowT -= rdt;
      if (this.slowT <= 0) { this.slowT = 0.5; UI.minimap && UI.minimap(this.minimapData()); }
      // som ambiente
      const ptx = Math.floor(this.player.x / TS), pty = Math.floor(this.player.y / TS);
      let water = 0;
      for (let dy = -5; dy <= 5; dy += 2) for (let dx = -5; dx <= 5; dx += 2) if (Art.isWaterT(this.world.tile(ptx + dx, pty + dy))) water++;
      Sfx.ambient(rdt, this.nightness(), this.weather.kind === 'chuva' || this.weather.kind === 'tempestade', Math.min(1, water / 14));
      Sfx.musicTick();
      this.saveT -= rdt;
      if (this.saveT <= 0) { this.saveT = 15; this.saveGame(); }
    }
    simStep(dt) {
      this.time01 += dt / DAY_LEN;
      if (this.time01 >= 1) { this.time01 -= 1; this.day++; this.onNewDay(); }
      this.updateWeather(dt);
      this.cows.forEach(c => this.updateCow(c, dt));
      this.separateCows();
    }

    updatePlayer(dt) {
      const p = this.player, k = this.keys, tc = window.TouchCtl || {};
      let vx = 0, vy = 0;
      if (k.A.isDown || k.LEFT.isDown) vx -= 1;
      if (k.D.isDown || k.RIGHT.isDown) vx += 1;
      if (k.W.isDown || k.UP.isDown) vy -= 1;
      if (k.S.isDown || k.DOWN.isDown) vy += 1;
      if (tc.vx || tc.vy) { vx += tc.vx; vy += tc.vy; }
      const sp = (k.SHIFT.isDown || tc.run ? 115 : 70) * dt;
      p.moving = !!(Math.abs(vx) > 0.15 || Math.abs(vy) > 0.15);
      if (p.moving) {
        const l = Math.max(1, Math.hypot(vx, vy));
        this.moveEnt(p, vx / l * sp, vy / l * sp, 4);
        if (Math.abs(vx) >= Math.abs(vy) * 0.7) { p.dir = 'side'; p.flip = vx < 0; }
        else p.dir = vy < 0 ? 'up' : 'down';
        p.animT += dt;
        p.frame = 1 + (Math.floor(p.animT * 8) % 2);
        if (this.lassoCow) {
          const c = this.lassoCow;
          if (!p.lastTrail || dist(p, p.lastTrail) >= 6) { p.lastTrail = { x: p.x, y: p.y }; c.path.push(p.lastTrail); if (c.path.length > 400) c.path.shift(); }
        }
      } else { p.frame = 0; p.animT = 0; }
      this.unstick(p);
      p.spr.setTexture(`far_${p.dir}_${p.frame}`).setFlipX(p.dir === 'side' && p.flip);
      p.spr.setPosition(Math.round(p.x), Math.round(p.y)).setDepth(p.y + 0.2);
      p.shadow.setPosition(Math.round(p.x), Math.round(p.y));
    }

    // ======================================================================
    // rebanho
    cowsInPen(pen) {
      return Array.from(this.cows.values()).filter(c => {
        const tx = Math.floor(c.x / TS), ty = Math.floor(c.y / TS);
        return tx >= pen.x0 && tx <= pen.x1 && ty >= pen.y0 && ty <= pen.y1;
      });
    }
    inQuarantine(c) { return this.world.quarantines().some(q => this.cowsInPen(q).includes(c)); }
    // regiões cercadas (cache por versão do mundo) → "no pasto" vs "solta"
    regionMap() {
      if (this._reg && this._reg.ver === this.worldVer) return this._reg;
      const map = new Int32Array(this.world.W * this.world.H).fill(-1);
      const regs = this.world.pastures();
      regs.forEach(r => r.tiles.forEach(k => { map[k] = r.id; }));
      this._reg = { ver: this.worldVer, map, regs };
      return this._reg;
    }
    whereIs(id) {
      const c = this.cows.get(id);
      if (!c) return '?';
      if (c.lassoed) return 'No laço 🪢';
      if (c.goto) return (c.goto.label === 'você' ? 'Vindo até você' : 'Indo para o ' + c.goto.label) + ' 🚶';
      if (c.a.following) return 'Seguindo você 💕';
      for (const pen of this.world.pens()) if (this.cowsInPen(pen).includes(c)) return 'No curral de cruza';
      if (this.inQuarantine(c)) return 'Na quarentena 🏥';
      const rm = this.regionMap(), k = Math.floor(c.y / TS) * this.world.W + Math.floor(c.x / TS);
      return rm.map[k] >= 0 ? 'No pasto cercado' : 'Solta na ilha';
    }
  }

  // ======================================================================
  // Overlay: noite (multiply), luzes (add), neblina, chuva, tempestade, arco-íris — em coordenadas de tela
  class Overlay extends Phaser.Scene {
    constructor() { super('Overlay'); }
    create() {
      this.main = this.scene.get('Main');
      const { width, height } = this.scale;
      this.tint = this.add.rectangle(0, 0, width, height, 0xffffff).setOrigin(0).setBlendMode(Phaser.BlendModes.MULTIPLY);
      this.glows = [];
      this.fog = this.add.rectangle(0, 0, width, height, 0xdfe7ee, 0).setOrigin(0);
      this.flash = this.add.rectangle(0, 0, width, height, 0xffffff, 0).setOrigin(0);
      this.bow = this.add.image(width / 2, height * 0.55, 'rainbow').setAlpha(0).setScale(Math.max(2, width / 260));
      this.makeRain(width);
      this.raining = false;
      this.fogA = 0; this.bowA = 0; this.flashT = 4;
      this.scale.on('resize', size => {
        this.tint.setSize(size.width, size.height); this.fog.setSize(size.width, size.height); this.flash.setSize(size.width, size.height);
        this.bow.setPosition(size.width / 2, size.height * 0.55).setScale(Math.max(2, size.width / 260));
        const was = this.raining; this.rain.destroy(); this.makeRain(size.width); if (was) this.rain.start();
      });
    }
    // faixa de x da chuva acompanha a largura da tela (antes era fixa em 3000 px)
    makeRain(width) {
      this.rain = this.add.particles(0, 0, 'drop', {
        x: { min: -120, max: width + 160 }, y: -20, speedY: { min: 520, max: 640 }, speedX: { min: -110, max: -90 },
        lifespan: { min: 1200, max: 2000 }, quantity: Math.max(2, Math.round(width / 400)), frequency: 10, scale: 3, alpha: 0.65, emitting: false,
      });
    }
    update(t, delta) {
      const m = this.main;
      if (!m || !m.ready) return;
      const dt = delta / 1000;
      const n = m.nightness(), wk = m.weather.kind, se = Life.season(m.day).i;
      let col = lerpColor(0xffffff, 0x34457f, n * 0.85);
      const dusk = n > 0 && n < 1 ? (1 - Math.abs(n - 0.5) * 2) * 0.35 : 0;
      col = lerpColor(col, 0xff9a62, dusk);
      col = lerpColor(col, [0xfff0f4, 0xfff6e0, 0xffe2c0, 0xe4ecff][se], 0.35);
      if (wk === 'chuva') col = lerpColor(col, 0x8a93a6, 0.35);
      else if (wk === 'tempestade') col = lerpColor(col, 0x5a6378, 0.55);
      else if (wk === 'nublado') col = lerpColor(col, 0xa8b0bf, 0.22);
      this.tint.fillColor = col;
      this.fogA += ((wk === 'neblina' ? 0.32 : 0) - this.fogA) * Math.min(1, dt * 0.5);
      this.fog.fillAlpha = this.fogA;
      const rain = (wk === 'chuva' || wk === 'tempestade') && !m.settings.noParticles;
      if (rain !== this.raining) { this.raining = rain; if (rain) this.rain.start(); else this.rain.stop(); }
      // relâmpagos
      if (wk === 'tempestade') { this.flashT -= dt; if (this.flashT <= 0) { this.flashT = 3 + Math.random() * 6; this.flash.fillAlpha = m.settings.noShake ? 0.2 : 0.55; } }
      this.flash.fillAlpha = Math.max(0, this.flash.fillAlpha - dt * 2.5);
      // arco-íris
      const bowOn = m.farm.events.rainbowDay === m.day && wk === 'sol' && n < 0.3;
      this.bowA += ((bowOn ? 0.8 : 0) - this.bowA) * Math.min(1, dt * 0.6);
      this.bow.setAlpha(this.bowA);
      // luzes
      const cam = m.cameras.main, lights = m.lightsList;
      while (this.glows.length < lights.length) this.glows.push(this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD));
      this.glows.forEach((g, i) => {
        const l = lights[i];
        if (!l || n < 0.05) { g.setVisible(false); return; }
        const sx = (l.x - cam.worldView.x) * cam.zoom, sy = (l.y - cam.worldView.y) * cam.zoom;
        const flick = 1 + Math.sin(t / 180 + i * 3) * 0.04;
        g.setVisible(true).setPosition(sx, sy).setAlpha(n * 0.85).setScale((l.big ? 1.1 : 0.7) * cam.zoom / 3 * flick);
      });
      this.children.bringToTop(this.fog);
      this.children.bringToTop(this.flash);
    }
  }
  function lerpColor(a, b, t) {
    t = Math.max(0, Math.min(1, t));
    const ar = a >> 16 & 255, ag = a >> 8 & 255, ab = a & 255, br = b >> 16 & 255, bg = b >> 8 & 255, bb = b & 255;
    return ((ar + (br - ar) * t) << 16) | ((ag + (bg - ag) * t) << 8) | (ab + (bb - ab) * t);
  }

  (window.MainMixins || []).forEach(m => Object.defineProperties(Main.prototype, Object.getOwnPropertyDescriptors(m)));

  window.addEventListener('load', () => {
    window.VA = new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'game',
      backgroundColor: '#3678b6',
      pixelArt: true,
      roundPixels: true,
      preserveDrawingBuffer: true, // modo foto (salvar PNG)
      scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
      disableContextMenu: true,
      scene: [Main, Overlay],
    });
  });
})();
