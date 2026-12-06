// IA das vacas: comportamento, laço, ir sozinha até um destino (A*), separação.
// Mixin da cena Main (game.js aplica em Main.prototype).
(function () {
  'use strict';
  const { TS, dist, rnd, mFmt, upscaleURL, SAVE_KEY, SET_KEY, DAY_LEN } = VAU;
  const { DEFS } = WorldLib;
  const T = Art.T;
  window.MainMixins = window.MainMixins || [];
  MainMixins.push({
    // ---- IA das vacas
    chooseCow(c) {
      const n = this.nightness(), a = c.a, wk = this.weather.kind;
      if (!c.goto) c.passGates = false;
      // medrosa: corre para o abrigo quando chove
      if ((wk === 'chuva' || wk === 'tempestade') && (a.trait === 'medrosa' || wk === 'tempestade') && !this.world.sheltered(c.x, c.y)) {
        const sh = this.world.near(c.x, c.y, WorldLib.SHELTER, 14);
        if (sh) {
          const d = DEFS[sh.id];
          c.state = 'walk'; c.t = 10; c.tgt = { x: (sh.x + d.w / 2) * TS + (rnd() - 0.5) * d.w * TS, y: (sh.y + d.h) * TS + 6 + rnd() * 10 };
          if (wk === 'tempestade' && rnd() < 0.3) this.setEmote(c, 'alert', 0.8);
          return;
        }
      }
      // segue a líder do rebanho
      if (!a.calf && a.trait !== 'lider' && rnd() < 0.3) {
        let lead = null;
        for (const o of this.cows.values()) if (o !== c && o.a.trait === 'lider' && dist(o, c) < 9 * TS && dist(o, c) > 30) { lead = o; break; }
        if (lead) { c.state = 'walk'; c.t = 7; c.tgt = { x: lead.x + (rnd() - 0.5) * 30, y: lead.y + (rnd() - 0.5) * 16 }; return; }
      }
      if (a.calf) {
        const mom = this.cows.get(c.a.dam);
        if (mom && dist(mom, c) < 10 * TS && dist(mom, c) > 20 && rnd() < 0.55) {
          c.state = 'walk'; c.tgt = { x: mom.x + (rnd() - 0.5) * 20, y: mom.y + (rnd() - 0.5) * 10 }; c.t = 6; return;
        }
      }
      const sick = !!a.disease || (a.health ?? 100) < 40;
      const w = { lie: (0.06 + c.lazy * 0.12 + n * 0.8) * (a.trait === 'dorminhoca' ? 3 : 1) * (sick ? 3 : 1) * (a.retired ? 1.6 : 1), eat: 0.35 * (a.trait === 'comilona' ? 1.6 : 1), walk: 0.32 * (1 - c.lazy * 0.5) * (sick ? 0.4 : 1), idle: 0.2 };
      let tot = 0; for (const k in w) tot += w[k];
      let r = rnd() * tot, pick = 'idle';
      for (const k in w) { r -= w[k]; if (r <= 0) { pick = k; break; } }
      c.state = pick;
      if (pick === 'lie') c.t = n > 0.5 ? 25 + rnd() * 30 : 8 + rnd() * 12;
      else if (pick === 'eat') c.t = 3 + rnd() * 6;
      else if (pick === 'idle') c.t = 1.5 + rnd() * 3;
      else {
        c.t = 8;
        c.tgt = null;
        for (let k = 0; k < 8; k++) {
          const a = rnd() * Math.PI * 2, r2 = (1 + rnd() * 4) * TS;
          const tx = c.x + Math.cos(a) * r2, ty = c.y + Math.sin(a) * r2;
          if (!this.world.blockedPx(tx, ty)) { c.tgt = { x: tx, y: ty }; break; }
        }
        if (!c.tgt) { c.state = 'idle'; c.t = 1; }
        // fujona: às vezes "acha a porteira aberta"
        else if (a.trait === 'fujona' && rnd() < 0.04 && !this.creative()) { c.passGates = true; c.t = 14; const ang = rnd() * Math.PI * 2; c.tgt = { x: c.x + Math.cos(ang) * 9 * TS, y: c.y + Math.sin(ang) * 9 * TS }; if (this.world.blockedPx(c.tgt.x, c.tgt.y, true)) { c.passGates = false; c.tgt = null; c.state = 'idle'; c.t = 1; } }
      }
    },
    setEmote(c, key, t) { c.emote.setTexture(key).setVisible(true); c.emoteT = t; },
    updateCow(c, dt) {
      const p = this.player;
      let mv = 0, vx = 0, vy = 0;
      c.t -= dt;
      if (c.lassoed) {
        const dp = dist(c, p);
        if (dp > 14 * TS) { this.releaseLasso(true); }
        else if (c.resistT > 0) {
          c.resistT -= dt; c.pose = 'stand';
          c.spr.x = c.x + Math.sin(c.resistT * 40) * 1;
        } else {
          if (rnd() < dt * (1 - c.calm) * 0.35 && dp > 24) { c.resistT = 0.5 + (1 - c.calm) * 0.8; this.setEmote(c, 'alert', 0.9); }
          while (c.path.length && dist(c, c.path[0]) < 5) c.path.shift();
          if (dp < 22) { c.pose = 'stand'; c.path.length = 0; }
          else {
            const tgt = c.path.length ? c.path[0] : p;
            const d = dist(c, tgt) || 1;
            const sp = (dp > 48 ? 80 : 64) * dt * (c.a.calf ? 1.1 : 1);
            vx = (tgt.x - c.x) / d; vy = (tgt.y - c.y) / d;
            mv = this.moveEnt(c, vx * sp, vy * sp, 4);
            if (mv < sp * 0.2) { c.stuck += dt; if (c.stuck > 0.5) { c.stuck = 0; if (c.path.length) c.path.shift(); } } else c.stuck = 0;
            c.pose = 'walk';
          }
        }
      } else if (c.goto) {
        mv = this.updateGoto(c, dt);
        if (mv) { const g = c.goto && c.goto.path[0]; if (g) { const d = dist(c, g) || 1; vx = (g.x - c.x) / d; vy = (g.y - c.y) / d; } }
      } else if (c.a.following && dist(c, p) > 26) {
        // vínculo ≥ 4: segue o jogador
        const d = dist(c, p);
        const sp = Math.max(c.speed, d > 80 ? 60 : 30) * dt;
        vx = (p.x - c.x) / d; vy = (p.y - c.y) / d;
        mv = this.moveEnt(c, vx * sp, vy * sp, 4);
        c.pose = 'walk'; c.state = 'idle'; c.t = 1;
      } else {
        c.react -= dt;
        if (c.react <= 0) {
          c.react = 0.5;
          const d = dist(c, p) / TS;
          const carinhosa = c.a.trait === 'carinhosa' || (c.a.bond || 0) >= 3;
          if (carinhosa && d < 7 && d > 2.2 && c.state !== 'lie' && c.state !== 'approach' && rnd() < 0.08) { c.state = 'approach'; c.t = 6; }
          else if (c.calm < 0.35 && d < 2.5 && c.state !== 'flee' && (c.a.bond || 0) < 2) {
            c.state = 'flee'; c.t = 1.8; this.setEmote(c, 'alert', 0.8);
            const a = Math.atan2(c.y - p.y, c.x - p.x);
            c.tgt = { x: c.x + Math.cos(a) * 4 * TS, y: c.y + Math.sin(a) * 4 * TS };
          } else if (c.curious > 0.62 && d < 6 && d > 2.2 && c.state !== 'lie' && c.state !== 'approach' && rnd() < 0.12) {
            c.state = 'approach'; c.t = 5;
          }
        }
        switch (c.state) {
          case 'walk': case 'flee': case 'approach': {
            const tgt = c.state === 'approach' ? p : c.tgt;
            if (!tgt) { c.state = 'idle'; break; }
            const d = dist(c, tgt);
            const stopAt = c.state === 'approach' ? 26 : 3;
            if (d < stopAt || c.t <= 0) { c.state = 'idle'; c.t = 1 + rnd() * 2; break; }
            const sp = c.speed * (c.state === 'flee' ? 2.2 : 1) * (c.a.disease ? 0.6 : 1) * dt;
            vx = (tgt.x - c.x) / d; vy = (tgt.y - c.y) / d;
            mv = this.moveEnt(c, vx * sp, vy * sp, 4);
            if (mv < sp * 0.2) { c.stuck += dt; if (c.stuck > 0.6) { c.stuck = 0; c.state = 'idle'; c.t = 0.5; } } else c.stuck = 0;
            c.pose = 'walk';
            break;
          }
          case 'eat': c.pose = 'eat'; if (c.t <= 0) this.chooseCow(c); break;
          case 'lie': c.pose = 'lie'; if (c.t <= 0) this.chooseCow(c); break;
          default: c.pose = 'stand'; if (c.t <= 0) this.chooseCow(c);
        }
      }
      if (mv > 0) {
        if (Math.abs(vx) > Math.abs(vy) * 0.8) { c.dir = 'side'; c.flip = vx < 0; }
        else c.dir = vy < 0 ? 'up' : 'down';
      }
      c.animT += dt;
      if (c.pose === 'walk') c.frame = Math.floor(c.animT * (c.lassoed ? 7 : 5)) % 2;
      else if (c.pose === 'eat') c.frame = Math.floor(c.animT * 1.6) % 2;
      else c.frame = 0;
      this.applyFrame(c);
      const rx = Math.round(c.x), ry = Math.round(c.y);
      if (!(c.lassoed && c.resistT > 0)) c.spr.x = rx;
      c.spr.y = ry; c.spr.setDepth(c.y);
      c.shadow.setPosition(rx, ry);
      // emote
      if (c.pose === 'lie' && (this.nightness() > 0.6 || c.a.trait === 'dorminhoca') && c.emoteT <= 0 && rnd() < 0.02) this.setEmote(c, 'zz', 2.5);
      if (c.emoteT > 0) {
        c.emoteT -= dt;
        c.emote.setPosition(rx + (c.dir === 'side' ? (c.flip ? -1 : 1) * c.geom.bodyL * 0.45 : 0), ry - c.spr.displayHeight * c.spr.originY - 6 - Math.sin(c.emoteT * 6) * 1.5).setDepth(c.y + 1e5);
        if (c.emoteT <= 0) c.emote.setVisible(false);
      }
      // mugido ocasional perto do jogador
      if (rnd() < dt / 70 && dist(c, p) < 9 * TS) Sfx.moo(c.info.height, c.a.calf);
      if (c.a.acc && c.a.acc.sino && c.pose === 'walk' && rnd() < dt / 3 && dist(c, p) < 6 * TS) Sfx.bell();
    },
    // ---- vaca indo sozinha até um destino (mandar ao curral)
    sendCowTo(c, tx, ty, label) {
      const w = this.world;
      const path = w.findPath(Math.floor(c.x / TS), Math.floor(c.y / TS), tx, ty, true, 9000);
      if (!path) return false;
      c.goto = { path: path.map(([x, y]) => ({ x: x * TS + 8, y: y * TS + 10 })), tx, ty, label, tries: 0 };
      c.passGates = true; c.state = 'goto'; c.stuck = 0;
      return true;
    },
    updateGoto(c, dt) {
      const gt = c.goto;
      while (gt.path.length && dist(c, gt.path[0]) < 3) gt.path.shift();
      if (!gt.path.length) { this.endGoto(c); return 0; }
      const tgt = gt.path[0], d = dist(c, tgt) || 1;
      const sp = Math.max(30, c.speed * 1.4) * dt;
      const mv = this.moveEnt(c, (tgt.x - c.x) / d * sp, (tgt.y - c.y) / d * sp, 3);
      c.pose = 'walk';
      if (mv < sp * 0.2) {
        c.stuck += dt;
        if (c.stuck > 1.2) {
          c.stuck = 0; gt.tries++;
          if (gt.tries > 8) { this.endGoto(c); UI.toast(`${c.a.name} não achou caminho até o destino.`, 'warn'); return mv; }
          // 1º recalcula a rota de onde está; se ainda travar, empurrão até o centro do próximo tile (quina de cerca / vaca no caminho)
          const np = gt.tries % 2 === 1 && this.world.findPath(Math.floor(c.x / TS), Math.floor(c.y / TS), gt.tx, gt.ty, true, 9000);
          if (np && np.length) gt.path = np.map(([x, y]) => ({ x: x * TS + 8, y: y * TS + 10 }));
          else if (!this.world.blockedPx(tgt.x, tgt.y, true)) { c.x = tgt.x; c.y = tgt.y; gt.path.shift(); }
        }
      } else c.stuck = 0;
      return mv;
    },
    endGoto(c) {
      c.goto = null; c.passGates = false; c.state = 'idle'; c.t = 2; c.pose = 'stand';
      this.unstick(c);
    },
    nearestPen(c) {
      let best = null, bd = Infinity;
      this.world.pens().forEach(pen => { const d = Math.hypot((pen.x0 + pen.x1) / 2 * TS - c.x, (pen.y0 + pen.y1) / 2 * TS - c.y); if (d < bd) { bd = d; best = pen; } });
      return best;
    },
    sendToPen(id, pen) {
      const c = this.cows.get(id);
      if (!c) return false;
      pen = pen || this.nearestPen(c);
      if (!pen) { UI.toast('Você não tem curral de cruza. Construa um (B → Estruturas).', 'warn'); return false; }
      if (this.cowsInPen(pen).includes(c)) { UI.toast(`${c.a.name} já está no curral.`); return true; }
      if (this.lassoCow === c) this.releaseLasso(false);
      const free = [];
      for (let y = pen.y0; y <= pen.y1; y++) for (let x = pen.x0; x <= pen.x1; x++) if (!this.world.blocked(x, y)) free.push([x, y]);
      if (!free.length) return false;
      const [tx, ty] = free[Math.floor(rnd() * free.length)];
      if (!this.sendCowTo(c, tx, ty, 'curral')) { UI.toast(`Não achei caminho de ${c.a.name} até o curral.`, 'warn'); return false; }
      UI.toast(`🚶 ${Life.displayName(c.a)} está indo para o curral.`);
      this.econ.stats.sentPen++;
      return true;
    },
    // grade espacial de 32 px: só compara vacas em células vizinhas (antes era O(n²))
    separateCows() {
      const G = 32, grid = new Map();
      this.cows.forEach(c => { const k = Math.floor(c.x / G) + ',' + Math.floor(c.y / G); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(c); });
      this.cows.forEach(a => {
        const gx = Math.floor(a.x / G), gy = Math.floor(a.y / G);
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const l = grid.get((gx + ox) + ',' + (gy + oy));
          if (!l) continue;
          for (const b of l) {
            if (b.id <= a.id) continue;
            const dx = b.x - a.x, dy = b.y - a.y;
            const minX = (a.geom.bodyW + b.geom.bodyW) * 0.4, minY = 5;
            if (Math.abs(dx) < minX && Math.abs(dy) < minY) {
              const sx = dx === 0 ? (rnd() - 0.5) : Math.sign(dx);
              // mandona empurra e não é empurrada
              const pa = a.a.trait === 'mandona' && b.a.trait !== 'mandona' ? 0.05 : 0.3, pb = b.a.trait === 'mandona' && a.a.trait !== 'mandona' ? 0.05 : 0.3;
              if (!a.lassoed) this.moveEnt(a, -sx * pa, -Math.sign(dy || 1) * pa * 0.5, 4);
              if (!b.lassoed) this.moveEnt(b, sx * (pb === 0.05 ? 0.05 : (pa === 0.05 ? 0.55 : 0.3)), Math.sign(dy || 1) * pb * 0.5, 4);
            }
          }
        }
      });
    },
    // ---- laço
    toggleLasso() {
      if (this.lassoCow) { this.releaseLasso(false); return; }
      let best = null, bd = 3.5 * TS;
      this.cows.forEach(c => { const d = dist(c, this.player); if (d < bd) { bd = d; best = c; } });
      if (!best) { UI.toast('Nenhuma vaca perto para laçar (chegue mais perto).'); return; }
      if (best.goto) this.endGoto(best);
      best.lassoed = true; best.path = []; best.state = 'follow'; best.resistT = 0;
      this.lassoCow = best;
      this.player.lastTrail = { x: this.player.x, y: this.player.y };
      Sfx.lasso();
      UI.toast(`🪢 ${best.a.name} laçad${best.a.sex === 'M' ? 'o' : 'a'}${best.calm < 0.35 ? ' (é estressad' + (best.a.sex === 'M' ? 'o' : 'a') + ', vai resistir!)' : ''}`);
    },
    releaseLasso(broke) {
      const c = this.lassoCow;
      if (!c) return;
      c.lassoed = false; c.path = []; c.state = 'idle'; c.t = 1.5; c.resistT = 0;
      this.lassoCow = null;
      if (broke) { Sfx.snap(); UI.toast('💥 A corda arrebentou! Chegue mais perto da próxima vez.', 'warn'); }
      else UI.toast(`Soltou ${c.a.name}.`);
    },
    drawRope() {
      const g = this.rope;
      g.clear();
      const c = this.lassoCow;
      if (!c) return;
      const p = this.player;
      const hx = p.x + (p.dir === 'side' ? (p.flip ? -5 : 5) : 5), hy = p.y - 9;
      const nx = c.x + (c.dir === 'side' ? (c.flip ? -1 : 1) * c.geom.bodyL * 0.42 : 0);
      const ny = c.y - c.geom.legH - c.geom.bodyH * (c.dir === 'side' ? 0.9 : 0.5);
      const d = Math.hypot(nx - hx, ny - hy);
      const sag = Math.max(0, 22 - d * 0.12);
      const mx = (hx + nx) / 2, my = (hy + ny) / 2 + sag;
      g.lineStyle(1, 0x7a4e26, 1);
      g.beginPath();
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const x = (1 - t) * (1 - t) * hx + 2 * (1 - t) * t * mx + t * t * nx;
        const y = (1 - t) * (1 - t) * hy + 2 * (1 - t) * t * my + t * t * ny;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.strokePath();
    },
    updateArrow(dt) {
      if (this.arrowT <= 0) { this.arrow.setVisible(false); return; }
      this.arrowT -= dt;
      const c = this.cows.get(this.arrowCow);
      if (!c) { this.arrowT = 0; return; }
      this.arrow.setVisible(true).setPosition(Math.round(c.x), Math.round(c.y - c.spr.displayHeight * c.spr.originY - 10 - Math.abs(Math.sin(this.arrowT * 5)) * 4));
    },
  });
})();
