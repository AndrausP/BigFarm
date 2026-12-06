// Save/load (localStorage), migração de versões, jogo novo (Carreira/Criativo/Desafio) e configurações.
// Mixin da cena Main (game.js aplica em Main.prototype).
(function () {
  'use strict';
  const { SAVE_KEY, SET_KEY } = VAU;
  const NEWMODE_KEY = 'voxelanimals.web.newmode';
  const SAVE_V = 3;
  const DEFAULT_SETTINGS = { mode: 'jogo', muted: false, zoom: 3, music: false, musicVol: 0.35, fontScale: 1, uiScale: 1,
    noParticles: false, noShake: false, cb: false, touch: 'auto', online: { url: '', key: '' } };

  function readJSON(key) { try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : null; } catch (e) { return null; } }

  window.MainMixins = window.MainMixins || [];
  MainMixins.push({
    loadState() {
      const saved = readJSON(SAVE_KEY);
      this.settings = Object.assign({}, DEFAULT_SETTINGS, readJSON(SET_KEY) || {});
      Sfx.setMuted(!!this.settings.muted);
      this.notices = [];
      if (saved && saved.world && saved.herd) {
        this.world = WorldLib.World.deserialize(saved.world);
        this.herd = saved.herd;
        this.dock = saved.dock;
        this.time01 = saved.time ?? 0.3; this.day = saved.day || 1;
        this.savedCows = saved.cows || {};
        this.playerStart = saved.player ? { x: saved.player[0], y: saved.player[1] } : saved.playerStart;
        this.weather = saved.weather || { kind: 'sol', t: 200 };
        this.econ = Economy.normalize(saved.econ);
        this.farm = Life.normalizeFarm(saved.farm);
        this.penState = saved.penState || {};
        if (!saved.econ) this.notices.push('Novidade: economia! Você ganhou 🪙500 para começar. Abra 💰 Mercado (tecla P).');
        if ((saved.v || 1) < 3) this.notices.push('🎉 Atualização grande: saúde, leite, estações, raças novas, vila (V), missões e muito mais. Veja ❓ Controles.');
      } else {
        const g = WorldLib.generate();
        this.world = g.world; this.herd = Herd.create(); this.dock = g.dock; this.playerStart = g.playerStart;
        this.time01 = 0.3; this.day = 1; this.savedCows = {}; this.firstRun = true;
        this.weather = { kind: 'sol', t: 240 };
        this.econ = Economy.create();
        this.farm = Life.createFarm();
        this.penState = {};
        let mode = 'carreira';
        try { mode = localStorage.getItem(NEWMODE_KEY) || 'carreira'; localStorage.removeItem(NEWMODE_KEY); } catch (e) { /* ignora */ }
        this.farm.mode = mode;
        if (mode === 'desafio') {
          const ch = Goals.weeklyChallenge();
          this.farm.challenge = { wk: ch.wk, key: ch.key, text: ch.text, days: ch.days, start: 1, done: false, failed: false };
          this.challengeFounders = ch.founders;
        }
        if (mode === 'criativo') { this.econ.coins = 999999; this.farm.mild = true; }
      }
      // ---- migração / saneamento
      if (!this.herd.max) this.herd.max = Herd.MAX;
      const now = this.now();
      this.herd.animals.forEach(a => {
        Genome.ensure(a);
        if (!a.born) a.born = now;
        Life.ensureAnimal(a, now, false);
        const p = this.herd.ped[a.id];
        if (p && !p.n) { p.n = a.name; p.x = a.sex; const t = Genome.topBreeds(a.purity)[0]; p.b = t ? t[0] : ''; }
      });
      Economy.setFarm(this.farm);
      Herd.namer = purity => { const c = Goals.compositeOf(this.farm, purity); return c ? c.name : null; };
      if (!this.econ.orders.length || (this.econ.ordersDay || 0) < this.day) Economy.refreshOrders(this.econ, this.day);
      this.applyAccessibility();
    },

    spawnStartFounders() {
      if (!this.firstRun) return;
      const now = this.now();
      const put = a => { Life.ensureAnimal(a, now, false); const pos = this.randomFreeIn(30, 46, 42, 53); this.spawnCow(a, pos.x, pos.y); };
      if (this.challengeFounders) {
        this.challengeFounders.forEach(f => { const r = Herd.adopt(this.herd, Object.assign({ born: now }, f)); if (r.ok) put(r.animals[0]); });
        return;
      }
      [[0, 'F'], [1, 'M'], [2, 'F']].forEach(([b, s]) => { const r = Herd.addFounder(this.herd, b, s, now); if (r.ok) put(r.animals[0]); });
    },

    afterLoad() {
      if (this.firstRun) {
        const m = this.farm.mode;
        if (m === 'desafio') UI.toast(`🏁 Desafio da semana: ${this.farm.challenge.text} em ${this.farm.challenge.days} dias!`, 'gold');
        else if (m === 'criativo') UI.toast('🎨 Modo Criativo: tudo grátis, sem mortes. Divirta-se!');
        else UI.toast('Bem-vindo à fazenda! 🐄 Siga as 🎯 missões no canto da tela.');
        UI.open('help');
        this.saveGame();
      }
      this.notices.forEach(n => UI.toast(n, 'gold'));
      const ev = Life.realEvent();
      if (ev) UI.toast(`${ev.label}! Acessório grátis na Loja da vila e marca rara nos bezerros.`);
    },

    applyAccessibility() {
      const s = this.settings, root = document.documentElement;
      root.style.setProperty('--fs', String(s.fontScale || 1));
      root.style.setProperty('--ui', String(s.uiScale || 1));
      document.body.classList.toggle('cb', !!s.cb);
    },

    saveGame() {
      if (this.noSave || !this.ready) return;
      const cows = {};
      this.cows.forEach(c => { cows[c.id] = [Math.round(c.x), Math.round(c.y)]; });
      if (this.farm.notes.length > 100) this.farm.notes.splice(0, this.farm.notes.length - 100);
      const data = { v: SAVE_V, econ: this.econ, farm: this.farm, herd: this.herd, world: this.world.serialize(), cows,
        player: [Math.round(this.player.x), Math.round(this.player.y)], dock: this.dock, time: this.time01, day: this.day, weather: this.weather,
        penState: this.penState };
      try {
        const txt = JSON.stringify(data);
        // localStorage costuma ter ~5 MB: avisa antes de estourar
        if (txt.length > 4.2e6 && !this.warnedSize) { this.warnedSize = true; UI.toast(`⚠ Save grande (${(txt.length / 1e6).toFixed(1)} MB de ~5 MB). Exporte um backup (Menu) e venda animais antigos.`, 'warn'); }
        localStorage.setItem(SAVE_KEY, txt);
      } catch (e) { UI.toast('Falha ao salvar: ' + e.message + ' — exporte o save pelo Menu.', 'warn'); }
    },
    saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify(this.settings)); } catch (e) { /* ignora */ } },
    newGame(mode) {
      this.noSave = true;
      try { localStorage.setItem(NEWMODE_KEY, mode || 'carreira'); localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignora */ }
      location.reload();
    },
  });
})();
