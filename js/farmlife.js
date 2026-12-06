// Vida da fazenda na cena: tick diário (saúde, leite, comida), partos, eventos de clima (tempestade, geada,
// arco-íris), estações, leilão / Barco raro / exposição, missões, desafio, cachorro pastor, ícones, modo foto, velocidade.
// Mixin da cena Main (game.js aplica em Main.prototype).
(function () {
  'use strict';
  const { TS, dist, rnd } = VAU;

  window.MainMixins = window.MainMixins || [];
  MainMixins.push({
    // ---------------------------------------------------------------- estado
    goalState() {
      return { econ: this.econ, farm: this.farm, herd: this.herd, level: Economy.level(this.econ.xp), has: id => this.world.count(id) > 0, day: this.day };
    },
    note(msg, kind) {
      this.farm.notes.push({ day: this.day, msg, kind: kind || '' });
      if (this.farm.notes.length > 100) this.farm.notes.shift();
      this.farm.unread++;
    },
    tell(msg, kind) { this.note(msg, kind); UI.toast(msg, kind); },
    creative() { return this.farm.mode === 'criativo'; },
    challengeStatus() {
      const ch = this.farm.challenge;
      if (!ch || this.farm.mode !== 'desafio') return null;
      return { text: ch.text, left: ch.start + ch.days - this.day, done: ch.done, failed: ch.failed, code: ch.code };
    },

    // ---------------------------------------------------------------- a cada 0,25 s
    periodic() {
      const now = this.now();
      // bezerros crescem 1 dia depois de nascer
      const grown = [];
      this.herd.animals.forEach(a => {
        if (a.calf && now - (a.born || now) >= 1) {
          Herd.grow(this.herd, a.id);
          const c = this.cows.get(a.id);
          if (c) { this.buildCowTex(c); this.unstick(c); }
          grown.push(a);
        }
      });
      if (grown.length) { UI.toast(`🌱 ${grown.length === 1 ? Life.displayName(grown[0]) + ' cresceu' : grown.length + ' bezerros cresceram'}!`); UI.refresh(); }
      // partos
      this.herd.animals.slice().forEach(a => { if (a.preg && now >= a.preg.due) this.birth(a); });
      // missões
      const done = Goals.checkMissions(this.farm, this.goalState());
      done.forEach(m => {
        if (m.coins) Economy.earn(this.econ, m.coins);
        if (m.xp) this.gainXp(m.xp);
        this.tell(`🎯 Missão concluída: ${m.title}! ${m.coins ? '+🪙' + m.coins : ''} ${m.xp ? '+' + m.xp + ' XP' : ''}`, 'gold');
        Sfx.coin();
      });
      // desafio semanal
      const ch = this.farm.challenge;
      if (ch && this.farm.mode === 'desafio' && !ch.done && !ch.failed) {
        const def = Goals.challengeDef(ch.key);
        if (def && def.check(this.goalState())) {
          ch.done = true; ch.doneDay = this.day; ch.code = Goals.resultCode(ch, this.day - ch.start + 1);
          this.tell(`🏁 Desafio cumprido em ${this.day - ch.start + 1} dias! Código para comparar com amigos: ${ch.code}`, 'gold');
          Sfx.birth();
        } else if (this.day > ch.start + ch.days - 1) { ch.failed = true; this.tell('⌛ O prazo do desafio acabou. Tente de novo na próxima semana!', 'warn'); }
      }
      // tosse de animal doente perto
      if (rnd() < 0.02) {
        for (const c of this.cows.values()) if (c.a.disease === 'pneumonia' && dist(c, this.player) < 7 * TS) { Sfx.cough(); break; }
      }
    },

    // ---------------------------------------------------------------- parto
    birth(mom) {
      const pg = mom.preg;
      const hard = pg.babies.some(b => Genome.count(b.genome, 'Mh', 'Mh') === 2);
      let vetMsg = '';
      if (hard && !this.creative()) {
        const fee = Math.round(150 * Goals.discount(this.farm, 'vet'));
        if (Economy.spend(this.econ, fee)) { vetMsg = ` 👩‍⚕️ Parto difícil (musculatura dupla): a Dra. Helena ajudou (−🪙${fee}).`; this.farm.village.vet = (this.farm.village.vet || 0) + 2; }
        else { mom.health = Math.max(5, (mom.health ?? 100) - 35); vetMsg = ` ⚠ Parto difícil sem veterinária: ${mom.nick} ficou fraca.`; }
      }
      const r = Herd.deliver(this.herd, mom, this.now());
      if (!r.ok) return;
      const mc = this.cows.get(mom.id);
      r.animals.forEach(a => {
        Life.ensureAnimal(a, this.now(), true);
        const x = mc ? mc.x + (rnd() - 0.5) * 14 : this.player.x, y = mc ? mc.y + 4 : this.player.y;
        const c = this.spawnCow(a, x, y);
        this.hearts(c.x, c.y - 10);
        if (a.mark) this.tell(`✨ ${a.nick} nasceu com uma marca rara (${a.mark})!`, 'gold');
        Goals.discoverSeen(this.farm, a).forEach(g => this.note(`📚 Genépedia: novo gene descoberto — ${g}`));
        Economy.checkAlbum(this.econ, a, this.day).forEach(en => { this.gainXp(30); this.tell(`📖 Álbum: ${en.label}! Recompensa 🪙${en.reward}`, 'gold'); });
      });
      Sfx.birth();
      this.tell('🍼 ' + r.msg + vetMsg, hard ? 'warn' : '');
      UI.refresh();
    },

    // ---------------------------------------------------------------- virada do dia
    onNewDay() {
      const f = this.farm, day = this.day, se = Life.season(day), prevSe = Life.season(day - 1);
      Genome.setMutBoost(1);
      const n = Economy.refreshOrders(this.econ, day);
      if (n) UI.toast(`📜 ${n} pedido${n > 1 ? 's' : ''} novo${n > 1 ? 's' : ''} de compradores (tecla P).`);
      // ---- tick diário de vida
      const wx = { rain: f.wx.rain > 0.04, storm: f.wx.storm > 0, frost: f.events.frostDay === day - 1, sun: f.wx.sun };
      f.wx = { rain: 0, storm: 0, frost: 0, sun: 0 };
      const has = { cocho: this.world.count('cocho'), sal: this.world.count('sal'), bebedouro: this.world.count('bebedouro'), ordenha: this.world.count('ordenha'), laticinio: this.world.count('laticinio') };
      const pos = a => this.cows.get(a.id);
      const out = Life.dailyTick({
        herd: this.herd, farm: f, now: this.now(), day, season: prevSe, wx, has, mild: f.mild || this.creative(),
        mult: this.creative() ? 0 : 1,
        sheltered: a => { const c = pos(a); return !!c && this.world.sheltered(c.x, c.y); },
        shaded: a => { const c = pos(a); return !!c && this.world.shaded(c.x, c.y); },
        quarantined: a => { const c = pos(a); return !!c && this.inQuarantine(c); },
        near: (a, b) => { const c1 = pos(a), c2 = pos(b); return !!c1 && !!c2 && dist(c1, c2) < 4 * TS; },
        price: a => Economy.price(a, day),
      });
      out.events.forEach(e => this.note(e.msg, e.kind));
      out.events.slice(0, 3).forEach(e => UI.toast(e.msg, e.kind));
      if (out.events.length > 3) UI.toast(`🔔 +${out.events.length - 3} avisos no 📬 centro de notificações (N).`);
      out.deaths.forEach(a => {
        Herd.discard(this.herd, a.id); this.removeCow(a.id);
        f.stats.deaths++;
        this.tell(`🕊️ ${Life.displayName(a)} morreu (saúde zerada). Cuide da comida, água e doenças.`, 'warn');
      });
      out.rebuild.forEach(id => { const c = this.cows.get(id); if (c) this.queueRebuild(c); });
      if (out.milk > 0) {
        const coins = Math.round(out.milkCoins * (f.village.projects.estrada ? 1.05 : 1));
        Economy.earn(this.econ, coins); f.stats.milk += out.milk;
        this.tell(`🥛 Ordenha do dia: ${out.milk} L de leite vendidos por 🪙${coins}${has.laticinio ? ' (laticínio +60%)' : ''}.`);
      }
      if (out.fees > 0) { Economy.earn(this.econ, out.fees); this.note(`🐂 Taxa de cobertura dos seus reprodutores: +🪙${out.fees}.`); }
      // ---- estação
      if (se.i !== prevSe.i) { this.tell(`${se.icon} Começou ${se.name === 'Verão' || se.name === 'Outono' || se.name === 'Inverno' ? 'o' : 'a'} ${se.name}!`, 'gold'); this.rebuildAll(); }
      // ---- eventos planejados
      Goals.planEvents(f, day, se).forEach(e => this.tell(e.msg, e.kind));
      if (f.events.stormDay !== day) f.events.stormDone = false;
      // ---- leilão (a cada 7 dias)
      if (Goals.auctionDay(day)) {
        f.auction = { day, lots: Goals.makeLots(day, f.village.projects.feira ? 4 : 3), done: false };
        this.tell('🔨 Dia de leilão no cais! Abra pelo 💰 Mercado → 🔨 Leilão (ou E no barco).', 'gold');
      }
      // ---- Barco raro
      if (Goals.rareBoatDay(day)) {
        f.rare = { day, breed: Goals.rareBreedFor(day), sold: false };
        this.tell(`🚢 Barco raro chegou com um ${f.rare.breed}! Só hoje (precisa de nível 3). Abra no cais.`, 'gold');
      }
      // ---- exposição (a cada 28 dias)
      if (Goals.showDue(day) && this.herd.animals.length) {
        const res = Goals.runShow(this.herd, day);
        f.show.last = day;
        let won = 0;
        res.forEach(r => {
          if (!r.animal) return;
          if (r.prize) { Economy.earn(this.econ, r.prize); won += r.prize; }
          if (r.place === 1) {
            f.stats.shows++; f.show.trophies.push({ day, cat: r.cat.label, name: Life.displayName(r.animal) });
            if (!r.animal.badges.includes('Campeã ' + r.cat.label)) r.animal.badges.push('Campeã ' + r.cat.label);
          }
          this.note(`🏆 Exposição — ${r.cat.label}: ${Life.displayName(r.animal)} ficou em ${r.place}º (${r.score} pts; melhor rival ${r.npcBest}).`);
        });
        this.lastShow = res;
        this.tell(`🏆 Exposição de gado! Prêmios: 🪙${won}. Veja no 📬 (N).`, 'gold');
        UI.open('show');
      } else if (Goals.showDue(day + 1)) this.tell('🏆 Amanhã tem Exposição de gado: os melhores animais competem sozinhos.');
      // ---- desafio: dias
      UI.refresh();
      this.saveGame();
    },

    // ---------------------------------------------------------------- clima
    stormDamage() {
      if (this.creative()) return;
      const w = this.world, list = [];
      for (let i = 0; i < w.fence.length; i++) if (w.fence[i] === 1 && !w.fenceOwner[i]) list.push(i);
      if (!list.length) return;
      const k = Math.min(list.length, 2 + Math.floor(rnd() * 4));
      for (let j = 0; j < k; j++) {
        const i = list.splice(Math.floor(rnd() * list.length), 1)[0];
        w.fence[i] = 0; w.gate[i] = 0;
        this.refreshFenceAround(i % w.W, Math.floor(i / w.W));
      }
      this.tell(`⛈️ A tempestade derrubou ${k} pedaço${k > 1 ? 's' : ''} de cerca de madeira! Confira os pastos (B → Cercas).`, 'warn');
    },
    startRainbow() {
      this.farm.events.rainbowDay = this.day;
      Genome.setMutBoost(3);
      this.tell('🌈 Arco-íris! Até o fim do dia, as cruzas têm 3× mais chance de mutação.', 'gold');
    },

    // ---------------------------------------------------------------- ícones sobre as vacas
    updateCowIcon(c, dt) {
      const a = c.a;
      let key = null;
      if (a.disease) key = 'sick';
      else if (this.farm.water <= 0 && this.world.count('bebedouro')) key = 'thirsty';
      else if ((a.body ?? 0.5) < 0.3) key = 'hungry';
      else if (a.preg) key = a.preg.due - this.now() < 0.25 ? 'ready' : 'preg';
      const show = key && c.emoteT <= 0 && !this.photo;
      if (!show) c.icon.setVisible(false);
      else {
        if (c.icon.texture.key !== key) c.icon.setTexture(key);
        c.icon.setVisible(true).setPosition(Math.round(c.x), Math.round(c.y - c.spr.displayHeight * c.spr.originY - 6)).setDepth(c.y + 1e5);
      }
      // brilho de raro
      if (c.rare && !this.settings.noParticles) {
        c.sparkT -= dt;
        if (c.sparkT <= 0) {
          c.sparkT = 1.6 + rnd() * 2.5;
          const sp = this.add.image(c.x + (rnd() - 0.5) * c.geom.bodyL, c.y - rnd() * c.spr.displayHeight * 0.8, 'gold').setDepth(c.y + 2).setAlpha(0.95);
          this.tweens.add({ targets: sp, y: sp.y - 6, alpha: 0, duration: 900, onComplete: () => sp.destroy() });
        }
      }
    },

    // ---------------------------------------------------------------- minimapa
    minimapData() {
      const cows = [];
      this.cows.forEach(c => cows.push([c.x, c.y, c.a.disease ? 2 : (c.rare ? 1 : 0)]));
      return { W: this.world.W * TS, H: this.world.H * TS, src: this.groundTex.getSourceImage(), ver: this.worldVer || 0, cows, player: [this.player.x, this.player.y], dog: this.dog ? [this.dog.x, this.dog.y] : null };
    },

    // ---------------------------------------------------------------- velocidade e foto
    setSpeed(s) { this.speed = s; UI.toast(s === 0 ? '⏸ Tempo pausado' : `⏩ Velocidade ${s}×`); },
    togglePhoto() {
      this.photo = !this.photo;
      document.body.classList.toggle('photo', this.photo);
      UI.closeAll(); UI.label(null); UI.hint(null);
      if (!this.photo) this.zoomBy(0);
      UI.toast(this.photo ? '📷 Modo foto: tempo parado, HUD escondido. Roda = zoom, F = salvar PNG, O = sair.' : 'Saiu do modo foto.');
    },
    snapshot() {
      this.game.renderer.snapshot(img => {
        const ln = document.createElement('a');
        ln.href = img.src; ln.download = `fazenda-dia${this.day}.png`; ln.click();
      });
      Sfx.click();
    },

    // ---------------------------------------------------------------- cachorro pastor
    initDog() {
      const p = this.player;
      this.dog = { x: p.x - 14, y: p.y + 4, dir: 'side', flip: false, frame: 0, animT: 0, task: [], cur: null, barkT: 0 };
      this.dog.shadow = this.add.image(this.dog.x, this.dog.y, 'shadow').setScale(0.4, 0.45).setDepth(-4e5);
      this.dog.spr = this.add.image(this.dog.x, this.dog.y, 'dog_side_0').setOrigin(0.5, 11 / 12);
      this.dog.spr.setVisible(this.farm.dog !== false); this.dog.shadow.setVisible(this.farm.dog !== false);
    },
    // Q: o cachorro busca as vacas soltas num raio de 14 tiles e traz até você
    herdDog() {
      const d = this.dog;
      if (!d || this.farm.dog === false) return;
      const list = Array.from(this.cows.values()).filter(c => !c.lassoed && !c.goto && dist(c, this.player) < 14 * TS && dist(c, this.player) > 3 * TS)
        .sort((a, b) => dist(a, this.player) - dist(b, this.player)).slice(0, 8);
      if (!list.length) { UI.toast('🐕 Nenhuma vaca solta por perto para juntar.'); return; }
      d.task = list.map(c => c.id); d.cur = null;
      Sfx.bark();
      UI.toast(`🐕 Totó foi buscar ${list.length} animal${list.length > 1 ? 'is' : ''}!`);
    },
    updateDog(dt) {
      const d = this.dog;
      if (!d || this.farm.dog === false) return;
      const p = this.player;
      let tgt = null, sp = 70;
      if (!d.cur && d.task.length) d.cur = d.task.shift();
      if (d.cur) {
        const c = this.cows.get(d.cur);
        if (!c || c.lassoed) d.cur = null;
        else {
          tgt = c; sp = 120;
          if (dist(d, c) < 12) {
            const tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS);
            this.sendCowTo(c, tx + Math.round((rnd() - 0.5) * 4), ty + 2, 'você');
            if (!c.goto) this.sendCowTo(c, tx, ty, 'você');
            this.setEmote(c, 'alert', 0.7);
            Sfx.bark();
            d.cur = null;
          }
        }
      } else if (dist(d, p) > 22) { tgt = { x: p.x - (p.flip ? -14 : 14), y: p.y + 4 }; sp = dist(d, p) > 60 ? 115 : 70; }
      let moving = false;
      if (tgt) {
        const dd = dist(d, tgt) || 1;
        if (dd > 4) {
          const vx = (tgt.x - d.x) / dd, vy = (tgt.y - d.y) / dd, step = Math.min(dd, sp * dt);
          // cachorro pula cercas (não usa colisão), mas não entra na água funda
          const nx = d.x + vx * step, ny = d.y + vy * step;
          if (!Art.isWaterT(this.world.tile(Math.floor(nx / TS), Math.floor(ny / TS))) || dd > 200) { d.x = nx; d.y = ny; }
          if (Math.abs(vx) > Math.abs(vy) * 0.8) { d.dir = 'side'; d.flip = vx < 0; } else d.dir = vy < 0 ? 'up' : 'down';
          moving = true;
        }
      }
      if (dist(d, p) > 40 * TS) { d.x = p.x - 14; d.y = p.y + 4; }
      d.animT += dt;
      d.frame = moving ? Math.floor(d.animT * 9) % 2 : 0;
      d.spr.setTexture(`dog_${d.dir}_${d.frame}`).setFlipX(d.dir === 'side' && d.flip).setPosition(Math.round(d.x), Math.round(d.y)).setDepth(d.y);
      d.shadow.setPosition(Math.round(d.x), Math.round(d.y));
    },
  });
})();
