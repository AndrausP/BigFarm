// Modo construção: fantasma, colocar, mover, apagar, pintar chão, cercas e desfazer.
// Mixin da cena Main (game.js aplica em Main.prototype).
(function () {
  'use strict';
  const { TS, dist, rnd, mFmt, upscaleURL, SAVE_KEY, SET_KEY, DAY_LEN } = VAU;
  const { DEFS } = WorldLib;
  const T = Art.T;
  window.MainMixins = window.MainMixins || [];
  MainMixins.push({
    // ======================================================================
    // construção
    toggleBuild() {
      const b = this.build;
      if (b.moving) this.cancelMove();
      b.on = !b.on; b.sel = null; b.tool = 'place';
      UI.showBuild(b.on);
      UI.label(null);
      if (b.on) UI.closeAll();
      this.updateHint();
    },
    selectBuild(id, tool) {
      if (this.build.moving) this.cancelMove();
      if (id && !this.creative() && DEFS[id].lvl > Economy.level(this.econ.xp)) { UI.toast(`${DEFS[id].name} libera no nível ${DEFS[id].lvl} da fazenda.`, 'warn'); id = null; UI.clearBuildSel(); }
      this.build.sel = id; this.build.tool = tool || 'place';
    },
    // custo de construção (grátis no Criativo); n = quantidade (tiles de chão/cerca)
    buildPay(def, n) {
      const c = (def.cost || 0) * (n || 1);
      if (this.creative() || c <= 0) return 0;
      if (!Economy.spend(this.econ, c)) { if (!this.build.warnedCoins) { UI.toast(`Faltam moedas: ${def.name} custa 🪙${def.cost}${def.paint !== undefined || def.fence ? ' por tile' : ''}.`, 'warn'); this.build.warnedCoins = true; } return -1; }
      return c;
    },
    pushUndo(u) { const b = this.build; b.undo.push(u); if (b.undo.length > 100) b.undo.shift(); },
    refund(n) { if (n > 0 && !this.creative()) this.econ.coins += n; },
    flipBuild() {
      const b = this.build;
      b.flip = !b.flip;
      if (b.moving) b.moving.ob.flip = !b.moving.ob.flip;
    },
    ghostPos(def, tx, ty) { return { x: tx - Math.floor(def.w / 2), y: ty - def.h + 1 }; },
    footprintFree(def, x, y) {
      if (!def.solid && !def.pen) return true;
      for (let j = 0; j < def.h; j++) for (let i = 0; i < def.w; i++) {
        if (def.pen && i > 0 && j > 0 && i < def.w - 1 && j < def.h - 1) continue;
        if (this.entityOn(x + i, y + j)) return false;
      }
      return true;
    },
    updateBuildGhost() {
      const b = this.build, g = this.ghostG;
      const cam = this.cameras.main, ptr = this.input.activePointer;
      const wp = cam.getWorldPoint(ptr.x, ptr.y);
      const tx = Math.floor(wp.x / TS), ty = Math.floor(wp.y / TS);
      g.clear();
      // grade
      this.gridG.clear();
      if (b.grid) {
        const v = cam.worldView;
        this.gridG.lineStyle(1 / cam.zoom, 0xffffff, 0.12);
        for (let x = Math.floor(v.x / TS) * TS; x < v.right; x += TS) this.gridG.lineBetween(x, v.y, x, v.bottom);
        for (let y = Math.floor(v.y / TS) * TS; y < v.bottom; y += TS) this.gridG.lineBetween(v.x, y, v.right, y);
      }
      if (ptr.isDown && b.stroke) this.strokeAt(tx, ty);
      const def = b.moving ? DEFS[b.moving.ob.id] : (b.sel ? DEFS[b.sel] : null);
      if (b.tool === 'place' && def && !def.paint && !def.fence || b.moving) {
        const pos = this.ghostPos(def, tx, ty);
        const flip = b.moving ? b.moving.ob.flip : b.flip;
        const ok = this.world.canPlace(def, pos.x, pos.y) && this.footprintFree(def, pos.x, pos.y);
        this.ghost.setTexture(this.objTex(def.id, flip)).setOrigin(0.5, 1).setVisible(true)
          .setPosition(pos.x * TS + def.w * TS / 2, (pos.y + def.h) * TS).setTint(ok ? 0xffffff : 0xff5050);
        g.lineStyle(1, ok ? 0x80ff80 : 0xff4040, 0.9).strokeRect(pos.x * TS, pos.y * TS, def.w * TS, def.h * TS);
      } else {
        this.ghost.setVisible(false);
        if (b.tool === 'erase') g.lineStyle(1, 0xff6060, 1).strokeRect(tx * TS, ty * TS, TS, TS);
        else if (b.tool === 'move') {
          const ob = this.world.objectAt(tx, ty);
          if (ob && ob.id !== 'barco') { const d = DEFS[ob.id]; g.lineStyle(1, 0xffe060, 1).strokeRect(ob.x * TS, ob.y * TS, d.w * TS, d.h * TS); }
        } else if (def) g.lineStyle(1, 0xffffa0, 1).strokeRect(tx * TS, ty * TS, TS, TS);
      }
    },
    buildDown(p) {
      const b = this.build;
      if (p.rightButtonDown()) {
        if (b.moving) this.cancelMove();
        else { b.sel = null; b.tool = 'place'; UI.clearBuildSel(); }
        return;
      }
      const { tx, ty } = this.worldPt(p);
      const w = this.world;
      if (b.moving) {
        const ob = b.moving.ob, def = DEFS[ob.id];
        const pos = this.ghostPos(def, tx, ty);
        if (!w.canPlace(def, pos.x, pos.y) || !this.footprintFree(def, pos.x, pos.y)) { UI.toast('Não cabe aí.'); return; }
        w.place(ob.id, pos.x, pos.y, ob.flip, ob.uid);
        this.addObjSprite(w.objects.get(ob.uid));
        this.refreshObjFences(w.objects.get(ob.uid));
        this.pushUndo({ type: 'move', uid: ob.uid, id: ob.id, from: b.moving.from, to: { x: pos.x, y: pos.y, flip: ob.flip } });
        b.moving = null;
        this.lightsList = w.lights();
        Sfx.place();
        return;
      }
      if (b.tool === 'move') {
        const ob = w.objectAt(tx, ty);
        if (!ob || ob.id === 'barco') return;
        if (DEFS[ob.id].pen && this.penHasCows(ob)) { UI.toast('Tire os animais do curral antes de mover.'); return; }
        w.remove(ob.uid); this.removeObjSprite(ob.uid); this.refreshObjFences(ob);
        b.moving = { ob: { ...ob }, from: { x: ob.x, y: ob.y, flip: ob.flip } };
        this.lightsList = w.lights();
        return;
      }
      if (b.tool === 'erase') {
        const ob = w.objectAt(tx, ty);
        const i = w.inside(tx, ty) ? w.idx(tx, ty) : -1;
        if (i >= 0 && w.fence[i] && !w.fenceOwner[i]) { b.stroke = { type: 'fences', list: [], cost: 0 }; this.strokeAt(tx, ty); return; }
        if (ob && ob.id !== 'barco') {
          if (DEFS[ob.id].pen && this.penHasCows(ob)) { UI.toast('Tire os animais do curral antes de apagar.'); return; }
          w.remove(ob.uid); this.removeObjSprite(ob.uid); this.refreshObjFences(ob);
          const back = this.creative() ? 0 : Math.floor((DEFS[ob.id].cost || 0) / 2);
          this.refund(back);
          if (back) UI.toast(`🧹 Desmontou ${DEFS[ob.id].name}: +🪙${back} de volta.`);
          this.pushUndo({ type: 'remove', ob: { ...ob }, back });
          this.lightsList = w.lights();
          Sfx.erase();
        }
        return;
      }
      if (!b.sel) return;
      const def = DEFS[b.sel];
      b.warnedCoins = false;
      if (def.paint !== undefined) { b.stroke = { type: 'tiles', list: [], cost: 0 }; this.strokeAt(tx, ty); return; }
      if (def.fence) { b.stroke = { type: 'fences', list: [], cost: 0 }; this.strokeAt(tx, ty); return; }
      const pos = this.ghostPos(def, tx, ty);
      if (!w.canPlace(def, pos.x, pos.y)) { UI.toast('Não dá para colocar aí (ocupado, água ou fora da ilha).'); return; }
      if (!this.footprintFree(def, pos.x, pos.y)) { UI.toast('Tem alguém no caminho.'); return; }
      const paid = this.buildPay(def, 1);
      if (paid < 0) return;
      const ob = w.place(def.id, pos.x, pos.y, b.flip);
      this.addObjSprite(ob);
      this.refreshObjFences(ob);
      this.pushUndo({ type: 'place', uid: ob.uid, paid });
      if (paid) UI.toast(`🔨 ${def.name} construído (−🪙${paid}).`);
      this.lightsList = w.lights();
      Sfx.place();
    },
    penHasCows(ob) {
      const d = DEFS[ob.id];
      for (const c of this.cows.values()) {
        const tx = Math.floor(c.x / TS), ty = Math.floor(c.y / TS);
        if (tx >= ob.x && tx < ob.x + d.w && ty >= ob.y && ty < ob.y + d.h) return true;
      }
      return false;
    },
    cancelMove() {
      const b = this.build, m = b.moving;
      if (!m) return;
      const w = this.world;
      w.place(m.ob.id, m.from.x, m.from.y, m.from.flip, m.ob.uid);
      const ob = w.objects.get(m.ob.uid);
      this.addObjSprite(ob); this.refreshObjFences(ob);
      b.moving = null;
      this.lightsList = w.lights();
    },
    strokeAt(tx, ty) {
      const b = this.build;
      if (!b.stroke) return;
      const last = b.lastCell;
      const cells = [];
      if (!last) cells.push([tx, ty]);
      else {
        let x0 = last[0], y0 = last[1];
        if (x0 === tx && y0 === ty) return;
        const dx = Math.abs(tx - x0), dy = -Math.abs(ty - y0), sx = x0 < tx ? 1 : -1, sy = y0 < ty ? 1 : -1;
        let err = dx + dy;
        for (let k = 0; k < 200; k++) {
          const e2 = 2 * err;
          // passo em L (sem diagonal) para a cerca ficar contínua
          if (e2 >= dy && x0 !== tx) { err += dy; x0 += sx; }
          else if (e2 <= dx && y0 !== ty) { err += dx; y0 += sy; }
          else if (x0 !== tx) x0 += sx; else if (y0 !== ty) y0 += sy;
          cells.push([x0, y0]);
          if (x0 === tx && y0 === ty) break;
        }
      }
      b.lastCell = [tx, ty];
      const w = this.world;
      const def = b.sel ? DEFS[b.sel] : null;
      for (const [x, y] of cells) {
        if (!w.inside(x, y)) continue;
        const i = w.idx(x, y);
        if (b.tool === 'erase') {
          if (w.fence[i] && !w.fenceOwner[i]) { b.stroke.list.push([i, w.fence[i], w.gate[i], 0]); w.fence[i] = 0; w.gate[i] = 0; this.refreshFenceAround(x, y); Sfx.erase(); }
        } else if (def && def.paint !== undefined) {
          const t = def.paint, old = w.tiles[i];
          if (old === t) continue;
          const toWater = Art.isWaterT(t);
          if (toWater && (w.occ[i] || w.fence[i] || this.entityOn(x, y))) continue;
          if (t === T.DOCK && !Art.isWaterT(old)) continue;
          if (w.occ[i] && DEFS[w.objects.get(w.occ[i]).id].water) continue;
          if (x < 1 || y < 1 || x >= w.W - 1 || y >= w.H - 1) continue;
          const pd = this.buildPay(def, 1);
          if (pd < 0) break;
          b.stroke.cost += pd;
          w.tiles[i] = t;
          b.stroke.list.push([i, old, t]);
          this.markDirty(x, y);
        } else if (def && def.fence) {
          if (!w.walkableTile(x, y) || w.occ[i] || w.fenceOwner[i] || w.fence[i] === def.fence) continue;
          if (Math.floor(this.player.x / TS) === x && Math.floor(this.player.y / TS) === y) continue;
          const pd = this.buildPay(def, 1);
          if (pd < 0) break;
          b.stroke.cost += pd;
          b.stroke.list.push([i, w.fence[i], w.gate[i], def.fence]);
          w.fence[i] = def.fence; w.gate[i] = 0;
          this.refreshFenceAround(x, y);
          Sfx.place();
        }
      }
    },
    undo() {
      const b = this.build, w = this.world;
      if (b.moving) { this.cancelMove(); return; }
      const u = b.undo.pop();
      if (!u) { UI.toast('Nada para desfazer.'); return; }
      if (u.cost) this.refund(u.cost);
      if (u.type === 'tiles') u.list.slice().reverse().forEach(([i, old]) => { w.tiles[i] = old; this.markDirty(i % w.W, Math.floor(i / w.W)); });
      else if (u.type === 'fences') u.list.slice().reverse().forEach(([i, of, og]) => { w.fence[i] = of; w.gate[i] = og; this.refreshFenceAround(i % w.W, Math.floor(i / w.W)); });
      else if (u.type === 'place') {
        const ob = w.objects.get(u.uid);
        if (ob) { if (DEFS[ob.id].pen && this.penHasCows(ob)) { UI.toast('Tire os animais do curral antes.'); b.undo.push(u); return; } w.remove(u.uid); this.removeObjSprite(u.uid); this.refreshObjFences(ob); this.refund(u.paid); }
      } else if (u.type === 'remove') {
        const ob = u.ob;
        if (!w.canPlace(DEFS[ob.id], ob.x, ob.y)) { UI.toast('O lugar foi ocupado, não dá para desfazer.'); return; }
        if (u.back && !this.creative() && !Economy.spend(this.econ, u.back)) { UI.toast(`Precisa devolver 🪙${u.back} para desfazer.`, 'warn'); b.undo.push(u); return; }
        w.place(ob.id, ob.x, ob.y, ob.flip, ob.uid); this.addObjSprite(w.objects.get(ob.uid)); this.refreshObjFences(ob);
      } else if (u.type === 'move') {
        const ob = w.objects.get(u.uid);
        if (ob) {
          w.remove(u.uid); this.removeObjSprite(u.uid); this.refreshObjFences(ob);
          if (w.canPlace(DEFS[u.id], u.from.x, u.from.y)) w.place(u.id, u.from.x, u.from.y, u.from.flip, u.uid);
          else w.place(u.id, ob.x, ob.y, ob.flip, u.uid);
          const nob = w.objects.get(u.uid);
          this.addObjSprite(nob); this.refreshObjFences(nob);
        }
      }
      this.lightsList = w.lights();
      this.cows.forEach(c => this.unstick(c));
      Sfx.erase();
    },
  });
})();
