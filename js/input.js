// Entrada: teclado, mouse, interação (E/C), dicas e hover.
// Mixin da cena Main (game.js aplica em Main.prototype).
(function () {
  'use strict';
  const { TS, dist, rnd, mFmt, upscaleURL, SAVE_KEY, SET_KEY, DAY_LEN } = VAU;
  const { DEFS } = WorldLib;
  const T = Art.T;
  window.MainMixins = window.MainMixins || [];
  MainMixins.push({
    // ---- interação (E)
    findInteract() {
      const p = this.player, w = this.world;
      const ptx = Math.floor(p.x / TS), pty = Math.floor((p.y - 2) / TS);
      let gate = null, gd = 1e9;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const tx = ptx + dx, ty = pty + dy;
        if (!w.inside(tx, ty) || w.fence[w.idx(tx, ty)] !== 3) continue;
        const d = Math.hypot(tx * TS + 8 - p.x, ty * TS + 10 - p.y);
        if (d < 26 && d < gd) { gd = d; gate = { tx, ty }; }
      }
      let found = null, penOb = null;
      w.objects.forEach(ob => {
        const d = DEFS[ob.id];
        const cx = (ob.x + d.w / 2) * TS, cy = (ob.y + d.h / 2) * TS;
        const near = Math.max(0, Math.abs(p.x - cx) - d.w * 8) + Math.max(0, Math.abs(p.y - cy) - d.h * 8);
        if (d.pen && !d.quar && near < 1.5 * TS) penOb = ob;
        if (found) return;
        if (ob.id === 'barco' && near < 4.5 * TS) found = { kind: 'fair', text: '<b>E</b> Barco da Feira (comprar animais, leilão, barco raro)' };
        else if (d.pen && !d.quar && near < 1.5 * TS) found = { kind: 'pen', ob, text: '<b>E</b> Curral de cruza' };
        else if (d.quar && near < 1.5 * TS) found = { kind: 'quar', text: '🏥 Quarentena: animais aqui não passam doença' };
        else if (ob.id === 'bebedouro' && near < 1.5 * TS) found = { kind: 'water', text: `<b>E</b> encher bebedouro (${Math.round(this.farm.water)}%)` };
        else if (ob.id === 'cocho' && near < 1.5 * TS) found = { kind: 'feed', text: `🌾 Cocho: ração ${this.farm.feed.racao} · feno ${this.farm.feed.feno} (compre na vila: V)` };
        else if (ob.id === 'ordenha' && near < 1.5 * TS) found = { kind: 'milk', text: '<b>E</b> minigame de ordenha' };
        else if (ob.id === 'laboratorio' && near < 1.5 * TS) found = { kind: 'lab', text: '<b>E</b> 🔬 laboratório' };
        else if (ob.id === 'casinha' && near < 1.5 * TS) found = { kind: 'dog', text: '<b>E</b> chamar/guardar o cachorro · <b>Q</b> juntar vacas' };
        else if (ob.id === 'caixa_correio' && near < 1.5 * TS) found = { kind: 'mail', text: '<b>E</b> 📬 notificações' };
        else if (ob.id === 'trofeus' && near < 1.5 * TS) found = { kind: 'trophy', text: '<b>E</b> 🏆 troféus' };
        else if (Art.isWaterT(w.tile(Math.floor(p.x / TS) + (p.flip ? -1 : 1), Math.floor(p.y / TS))) && ob.id === 'barco') found = { kind: 'fish', text: '<b>E</b> pescar' };
        else if (ob.id === 'balanca' && near < 1.5 * TS) found = { kind: 'scale', ob, text: '<b>E</b> pesar / medir animais na balança' };
        else if (ob.id === 'casa' && near < 1.2 * TS) found = { kind: 'house', text: '<b>E</b> descansar e salvar' };
      });
      if (gate) {
        const open = w.gate[w.idx(gate.tx, gate.ty)];
        found = { kind: 'gate', ...gate, text: `<b>E</b> ${open ? 'fechar' : 'abrir'} porteira` };
      }
      if (found && penOb) { found.penOb = penOb; if (found.kind !== 'pen') found.text += ' · <b>C</b> curral de cruza'; }
      return found;
    },
    openPen(ob) {
      const pen = this.world.pens().find(x => x.uid === ob.uid);
      if (!pen) return;
      const st = this.penState[pen.uid] || (this.penState[pen.uid] = {});
      UI.open('pen', Object.assign(st, pen));
    },
    interact(penOnly) {
      const it = this.findInteract();
      if (!it) return;
      if (penOnly) { if (it.penOb) this.openPen(it.penOb); return; }
      const w = this.world;
      if (it.kind === 'gate') {
        const i = w.idx(it.tx, it.ty);
        if (w.gate[i] && this.entityOn(it.tx, it.ty)) { UI.toast('Tem alguém no caminho da porteira.'); return; }
        w.gate[i] = w.gate[i] ? 0 : 1;
        this.updateFenceCell(it.tx, it.ty);
        Sfx.gate();
      } else if (it.kind === 'fair') { UI.open('fair'); }
      else if (it.kind === 'pen') this.openPen(it.ob);
      else if (it.kind === 'water') { this.farm.water = 100; Sfx.place(); UI.toast('💧 Bebedouro cheio.'); }
      else if (it.kind === 'milk') UI.open('mini', 'ordenha');
      else if (it.kind === 'lab') UI.open('lab');
      else if (it.kind === 'dog') this.makeApi().toggleDog();
      else if (it.kind === 'mail') UI.open('notes');
      else if (it.kind === 'trophy') UI.open('trophies');
      else if (it.kind === 'fish') UI.open('mini', 'pescaria');
      else if (it.kind === 'scale') {
        const ob = it.ob;
        const on = Array.from(this.cows.values()).filter(c => c.x >= (ob.x - 1) * TS && c.x <= (ob.x + 3) * TS && c.y >= (ob.y - 1) * TS && c.y <= (ob.y + 3) * TS);
        if (!on.length) UI.toast('⚖️ Nenhum animal na balança. Leve um com o laço.');
        on.forEach(c => UI.toast(`⚖️ ${c.a.name}: ${mFmt(c.info.height)} de altura${c.a.calf ? ` (adulto: ${mFmt(c.info.adultHeight)})` : ''}`));
      } else if (it.kind === 'house') { this.saveGame(); UI.toast('🏠 Jogo salvo. Bom descanso!'); }
    },
    updateHint() {
      if (this.build.on) {
        const b = this.build;
        let t = b.moving ? 'Clique para soltar o objeto · R espelha · Esc cancela' : (b.tool === 'move' ? 'Clique num objeto para mover' : (b.tool === 'erase' ? 'Clique/arraste para apagar' : (b.sel ? 'Clique para colocar · arraste em cerca e chão · R espelha · botão direito cancela' : 'Escolha um item na barra')));
        UI.hint(t + ' · <b>B</b> sair');
        return;
      }
      const it = this.findInteract();
      const parts = [];
      if (it) parts.push(it.text);
      if (this.lassoCow) parts.push('<b>L</b> soltar a vaca');
      else {
        let near = false;
        this.cows.forEach(c => { if (dist(c, this.player) < 3.5 * TS) near = true; });
        if (near) parts.push('<b>L</b> laçar');
      }
      UI.hint(parts.join(' · '));
    },
    // ---- teclado
    onKey(e) {
      const code = e.code;
      if (this.photo) {
        if (code === 'KeyO' || code === 'Escape') this.togglePhoto();
        else if (code === 'KeyF') this.snapshot();
        return;
      }
      if (code === 'Escape') {
        if (this.build.moving) { this.cancelMove(); return; }
        if (UI.isOpen()) { UI.closeAll(); return; }
        if (this.build.on) { this.toggleBuild(); return; }
        UI.open('menu');
        return;
      }
      if (code === 'KeyE') this.interact();
      else if (code === 'KeyC') this.interact(true);
      else if (code === 'KeyL') this.toggleLasso();
      else if (code === 'KeyH') UI.toggle('herd');
      else if (code === 'KeyP') UI.toggle('market');
      else if (code === 'KeyV') UI.toggle('village');
      else if (code === 'KeyN') UI.toggle('notes');
      else if (code === 'KeyG' && !this.build.on) UI.toggle('genepedia');
      else if (code === 'KeyO') this.togglePhoto();
      else if (code === 'KeyQ') this.herdDog();
      else if (code === 'KeyJ') UI.toggle('minis');
      else if (!this.build.on && ['Digit1', 'Digit2', 'Digit3', 'Digit0'].includes(code)) this.setSpeed({ Digit0: 0, Digit1: 1, Digit2: 2, Digit3: 4 }[code]);
      else if (code === 'KeyB') this.toggleBuild();
      else if (code === 'KeyM') { Sfx.setMuted(!Sfx.muted); this.settings.muted = Sfx.muted; this.saveSettings(); document.getElementById('btn-sound').textContent = Sfx.muted ? '🔇' : '🔊'; }
      else if (this.build.on && code === 'KeyR') this.flipBuild();
      else if (this.build.on && code === 'KeyG') this.build.grid = !this.build.grid;
      else if (this.build.on && code === 'KeyZ' && (e.ctrlKey || e.metaKey)) this.undo();
    },
    // ---- mouse
    worldPt(p) { return { x: p.worldX, y: p.worldY, tx: Math.floor(p.worldX / TS), ty: Math.floor(p.worldY / TS) }; },
    cowAt(x, y) {
      let best = null;
      this.cows.forEach(c => {
        const b = c.spr.getBounds();
        if (b.contains(x, y) && (!best || c.y > best.y)) best = c;
      });
      return best;
    },
    updateHover() {
      const p = this.input.activePointer;
      const cam = this.cameras.main;
      const wp = cam.getWorldPoint(p.x, p.y);
      const c = this.cowAt(wp.x, wp.y);
      if (c && !UI.isOpen()) {
        const sx = (c.x - cam.worldView.x) * cam.zoom, sy = (c.y - c.spr.displayHeight * c.spr.originY - cam.worldView.y) * cam.zoom;
        UI.label(`${c.a.fav ? '★ ' : ''}${Life.displayName(c.a)} · ${mFmt(c.info.height)}${c.a.disease ? ' · ' + Life.DISEASES[c.a.disease].icon : ''}`, sx, sy - 8);
        this.game.canvas.style.cursor = 'pointer';
      } else { UI.label(null); this.game.canvas.style.cursor = 'default'; }
    },
    onPointerDown(p) {
      if (this.build.on) { this.buildDown(p); return; }
      if (p.rightButtonDown()) return;
      const wp = this.worldPt(p);
      const c = this.cowAt(wp.x, wp.y);
      if (c) { UI.openSheet(c.id); Sfx.moo(c.info.height, c.a.calf); return; }
      const ob = this.world.objectAt(wp.tx, wp.ty);
      if (ob && DEFS[ob.id].pen && !DEFS[ob.id].quar) { this.openPen(ob); Sfx.click(); }
    },
    onPointerUp() {
      const b = this.build;
      if (b.stroke) {
        if (b.stroke.list.length) { this.pushUndo(b.stroke); if (b.stroke.cost) UI.toast(`🔨 ${b.stroke.list.length} tile(s) · −🪙${b.stroke.cost}`); }
        b.stroke = null; b.lastCell = null;
      }
    },
  });
})();
