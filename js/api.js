// API da cena para a UI (painéis HTML chamam só isto).
// Mixin da cena Main (game.js aplica em Main.prototype).
(function () {
  'use strict';
  const { rnd, upscaleURL, SAVE_KEY } = VAU;
  window.MainMixins = window.MainMixins || [];
  MainMixins.push({
    makeApi() {
      const S = this;
      const F = () => S.farm, E = () => S.econ;
      const find = id => Herd.find(S.herd, id);
      const creative = () => S.farm.mode === 'criativo';
      const level = () => Economy.level(S.econ.xp);
      // cobra moedas (grátis no Criativo); devolve false e avisa se faltar
      const pay = (n, what) => {
        if (creative() || n <= 0) return true;
        if (Economy.spend(S.econ, n)) return true;
        UI.toast(`Faltam moedas: ${what || 'isso'} custa 🪙${n}.`, 'warn');
        return false;
      };
      const done = () => { S.saveGame(); UI.refresh(); };
      const friend = (npc, n) => { const v = F().village; v[npc] = Math.min(60, (v[npc] || 0) + (n || 1)); };
      const arrive = (a, where) => {
        Life.ensureAnimal(a, S.now(), true);
        const x = where ? where.x : S.dock.x + (rnd() - 0.5) * 12, y = where ? where.y : S.dock.y + (rnd() - 0.5) * 12;
        const c = S.spawnCow(a, x, y);
        Sfx.moo(c.info.height, a.calf);
        return c;
      };
      const afterBirthLike = a => {
        Goals.discoverSeen(F(), a);
        Economy.checkAlbum(E(), a, S.day).forEach(en => { S.gainXp(30); UI.toast(`📖 Álbum: ${en.label}! Recompensa 🪙${en.reward}`, 'gold'); });
      };
      // cruza (gestação de 1 dia; Criativo nasce na hora)
      const doCross = (sire, dam, opts, pen) => {
        opts = opts || {};
        if (creative()) {
          const r = Herd.conceive(S.herd, sire, dam, S.now(), Object.assign({ sure: true }, opts));
          if (!r.ok) { UI.toast(r.msg, 'warn'); return r; }
          S.birth(r.carrier);
        } else {
          const r = Herd.conceive(S.herd, sire, dam, S.now(), Object.assign({ gestation: 1 }, opts));
          if (!r.ok) { UI.toast(r.msg, 'warn'); return r; }
          UI.toast(`💞 ${r.msg}. O parto vem em 1 dia de jogo (ícone 💗 sobre a vaca).`);
        }
        E().stats.crosses++;
        S.gainXp(10);
        const dc = S.cows.get((opts.carrier || dam).id);
        if (dc) S.hearts(dc.x, dc.y - 16);
        Sfx.birth();
        done();
        return { ok: true };
      };

      return {
        get mode() { return S.settings.mode; },
        set mode(v) { S.settings.mode = v; },
        herdSort: 'id',
        animals: () => S.herd.animals,
        animal: find,
        portrait: id => S.portrait(id),
        portraitBig: id => S.portraitBig(id),
        whereIs: id => S.whereIs(id),
        isLassoed: id => !!(S.lassoCow && S.lassoCow.id === id),
        itemIcon: d => d.icon || '•',
        breedSample: i => {
          const a = { sex: rnd() < 0.5 ? 'M' : 'F', calf: false, genome: Genome.random(BREEDS[i].pool), purity: { [BREEDS[i].name]: 1 }, seed: 5 };
          return upscaleURL(Art.cowPortrait(Genome.phenotype(a).G).canvas, 2);
        },
        get econ() { return S.econ; },
        get farm() { return S.farm; },
        get settings() { return S.settings; },
        get herdMax() { return S.herd.max; },
        get level() { return level(); },
        get creative() { return creative(); },
        portraitOf: snap => upscaleURL(Art.cowPortrait(Genome.phenotype(snap).G).canvas, 2),
        get day() { return S.day; },
        get now() { return S.now(); },
        season: () => Life.season(S.day),
        price: a => Economy.price(a, S.day),
        meatPrice: a => Life.meatPrice(a),
        founderCost: b => Economy.founderCost(b, S.day),
        known: a => !!(a && (a.dna || S.settings.mode === 'lab' || S.farm.lab.portador)),
        predict: (s, d) => {
          const A = typeof s === 'object' ? s : find(s), B = find(d);
          if (!A || !B) return null;
          const known = x => !!(x.dna || x.semen || S.settings.mode === 'lab' || S.farm.lab.portador);
          const pr = Genome.predict(A, B, known, A.id ? Genome.kinship(A.id, B.id, S.herd.ped) : 0);
          if (pr && S.farm.lab.previsao) pr.detail = Genome.predictAdd ? ['U', 'Ca', 'Hl', 'Mb'].filter(id => Genome.ADDI[id]).map(id => Object.assign({ id }, Genome.predictAdd(A, B, id))) : null;
          return pr;
        },
        sendToPen: (id, pen) => S.sendToPen(id, pen),
        pens: () => S.world.pens(),
        has: id => S.world.count(id) > 0,

        // ---------------- venda / pedidos / celeiro
        sell: id => {
          const a = find(id);
          if (!a) return;
          const p = Math.round(Economy.price(a, S.day));
          const r = Herd.discard(S.herd, id);
          if (!r.ok) { UI.toast(r.msg, 'warn'); return; }
          S.removeCow(id);
          Economy.earn(E(), p); E().stats.sold++;
          S.gainXp(Math.max(2, Math.round(p / 40)));
          Sfx.coin();
          UI.toast(`💰 Vendeu ${Life.displayName(a)} por 🪙${p}.`);
          done();
        },
        sellMeat: id => {
          const a = find(id);
          if (!a) return;
          const p = Life.meatPrice(a);
          Herd.discard(S.herd, id); S.removeCow(id);
          Economy.earn(E(), p); E().stats.sold++;
          S.gainXp(Math.max(2, Math.round(p / 50)));
          Sfx.coin();
          UI.toast(`🥩 ${Life.displayName(a)} foi para o corte: ${Life.weightKg(a)} kg · 🪙${p}.`);
          done();
        },
        deliver: (orderId, animalId) => {
          const e = E(), o = e.orders.find(x => x.id === orderId), a = find(animalId);
          if (!o || !a) return;
          if (!Economy.matches(o, a)) { UI.toast('Esse animal não atende ao pedido.', 'warn'); return; }
          Herd.discard(S.herd, animalId); S.removeCow(animalId);
          e.orders = e.orders.filter(x => x.id !== orderId);
          Economy.earn(e, o.reward); e.stats.orders++;
          S.gainXp(o.xp);
          Sfx.coin();
          UI.toast(`📜 ${o.name} recebeu ${Life.displayName(a)} e pagou 🪙${o.reward}! (+${o.xp} XP)`);
          done();
        },
        buySlots: () => {
          const h = S.herd;
          if (h.max >= Herd.LIMIT) { UI.toast('O celeiro já está no tamanho máximo.'); return; }
          const n = (h.max - Herd.MAX) / 10, cost = Economy.COST.slots(n);
          if (!pay(cost, 'a ampliação')) return;
          h.max += 10; Sfx.place();
          UI.toast(`🛖 Celeiro ampliado: agora cabem ${h.max} animais.`);
          done();
        },
        grow: id => {
          const cost = Economy.COST.grow;
          const ga = find(id);
          if (ga && ga.calf && !pay(cost, 'a ração de engorda')) return;
          const r = Herd.grow(S.herd, id);
          UI.toast(r.msg, r.ok ? '' : 'warn');
          const c = S.cows.get(id);
          if (r.ok && c) { S.buildCowTex(c); S.unstick(c); Sfx.moo(c.info.height, false); }
        },
        dnaCost: () => S.farm.lab.dna ? 10 : Economy.COST.dna,
        dna: id => {
          const cost = S.farm.lab.dna ? 10 : Economy.COST.dna;
          if (!pay(cost, 'o Teste de DNA')) return;
          const r = Herd.dna(S.herd, id);
          if (r.ok) {
            E().stats.dna++;
            const got = Goals.discoverDNA(F(), r.animals[0]);
            if (got.length) UI.toast(`📚 Genépedia: ${got.join(', ')}`, 'gold');
          }
          UI.toast(r.msg + ` (−🪙${cost})`, r.ok ? '' : 'warn');
          done();
        },
        discard: id => { const r = Herd.discard(S.herd, id); UI.toast(r.msg, r.ok ? '' : 'warn'); if (r.ok) S.removeCow(id); UI.refresh(); },
        moo: id => { const c = S.cows.get(id); if (c) Sfx.moo(c.info.height, c.a.calf); },
        locate: id => {
          const c = S.cows.get(id);
          if (!c) return;
          S.arrowCow = id; S.arrowT = 4;
          const cam = S.cameras.main;
          cam.stopFollow();
          cam.pan(c.x, c.y, 500, 'Sine.easeInOut');
          S.time.delayedCall(2200, () => { cam.pan(S.player.x, S.player.y, 400, 'Sine.easeInOut', false, (cm, prog) => { if (prog >= 1) cam.startFollow(S.player.spr, true, 0.15, 0.15); }); });
        },
        addFounder: (b, sex) => {
          if (!creative() && !Goals.breedUnlocked(BREEDS[b].name, level())) { UI.toast(`${BREEDS[b].name} libera no nível ${Goals.BREED_LEVEL[BREEDS[b].name]}.`, 'warn'); return; }
          const cost = Economy.founderCost(b, S.day);
          if (!creative() && S.econ.coins < cost) { UI.toast(`Faltam moedas: esse animal custa 🪙${cost}.`, 'warn'); return; }
          const r = Herd.addFounder(S.herd, b, sex, S.now());
          if (!r.ok) { UI.toast(r.msg, 'warn'); return; }
          pay(cost);
          E().stats.bought++;
          arrive(r.animals[0]);
          UI.toast(r.msg + ` — está no cais 🛶 (−🪙${cost})`);
          done();
        },

        // ---------------- cruza
        penAnimals: pen => S.cowsInPen(pen).map(c => c.a),
        pairFert: (s, d) => (Genome.phenotype(find(s)).info.fert + Genome.phenotype(find(d)).info.fert) / 2,
        kinship: (s, d) => Genome.kinship(s, d, S.herd.ped),
        cross: (s, d) => doCross(find(s), find(d), {}),

        // ---------------- vida: vínculo, nome, função, acessórios, saúde
        bond: (id, kind) => {
          const a = find(id);
          if (!a) return;
          const c = S.cows.get(id);
          if (c && Math.hypot(c.x - S.player.x, c.y - S.player.y) > 5 * 16 && kind !== 'chamar') { UI.toast(`Chegue perto de ${a.nick} para ${kind === 'escovar' ? 'escovar' : 'dar petisco'}.`); return; }
          if (kind === 'petisco') { if (S.farm.feed.petisco < 1) { UI.toast('Sem petiscos. Compre na 🏪 Loja da vila (V).', 'warn'); return; } }
          const r = Life.bondAction(a, kind, S.day);
          if (r.ok && kind === 'petisco') S.farm.feed.petisco--;
          if (r.ok && kind === 'chamar' && c) S.sendCowTo(c, Math.floor(S.player.x / 16), Math.floor(S.player.y / 16) + 1, 'você');
          UI.toast(r.msg, r.ok ? (r.up ? 'gold' : '') : 'warn');
          if (r.ok && c) { S.hearts(c.x, c.y - 12); if (kind === 'escovar') S.buildCowTex(c); }
          done();
        },
        follow: id => {
          const a = find(id); if (!a) return;
          if ((a.bond || 0) < 4 && !a.following) { UI.toast(`${a.nick} só segue você com 4 corações de vínculo.`); return; }
          a.following = !a.following;
          UI.toast(a.following ? `💕 ${a.nick} está seguindo você.` : `${a.nick} parou de seguir.`);
          done();
        },
        rename: (id, nick) => { const a = find(id); if (!a) return; nick = String(nick || '').trim().slice(0, 18); if (!nick) return; a.nick = nick; done(); },
        favorite: id => { const a = find(id); if (a) { a.fav = !a.fav; done(); } },
        setRole: (id, role) => {
          const a = find(id), R = Life.ROLES[role];
          if (!a || !R) return;
          if (R.sex && R.sex !== a.sex) { UI.toast(`Função só para ${R.sex === 'M' ? 'touros' : 'vacas'}.`, 'warn'); return; }
          if (role === 'guia') S.herd.animals.forEach(x => { if (x.role === 'guia') x.role = 'nenhuma'; });
          a.role = role; if (role === 'guia') a.trait = 'lider';
          done();
        },
        accessory: (id, key, color) => {
          const a = find(id), A = Life.ACCESSORIES[key];
          if (!a || !A) return;
          if (a.acc[key]) { delete a.acc[key]; }
          else {
            if (A.event) { const ev = Life.realEvent(); if (!ev || ev.key !== A.event) { UI.toast(`${A.label} só durante o evento.`, 'warn'); return; } }
            if (!pay(A.cost, A.label)) return;
            a.acc[key] = color || (A.colors ? A.colors[0] : true);
          }
          const c = S.cows.get(id); if (c) S.buildCowTex(c);
          done();
        },
        treat: id => {
          const a = find(id);
          if (!a || !a.disease) return;
          if (S.farm.feed.remedio >= 1) S.farm.feed.remedio--;
          else if (!pay(Math.round(40 * Goals.discount(S.farm, 'vet')), 'o remédio')) return;
          const r = Life.treat(a); S.farm.stats.treated++; friend('vet');
          UI.toast(r.msg);
          const c = S.cows.get(id); if (c) S.buildCowTex(c);
          done();
        },
        vaccinate: id => {
          const a = find(id); if (!a) return;
          if ((a.vaccUntil || 0) > S.now()) { UI.toast(`${a.nick} já está vacinada (até o dia ${Math.floor(a.vaccUntil)}).`); return; }
          if (S.farm.feed.vacina >= 1) S.farm.feed.vacina--;
          else if (!pay(Math.round(20 * Goals.discount(S.farm, 'vet')), 'a vacina')) return;
          Life.vaccinate(a, S.now()); S.farm.stats.vacc++; friend('vet');
          UI.toast(`💉 ${a.nick} vacinada por 30 dias.`);
          done();
        },
        vaccinateAll: () => {
          const list = S.herd.animals.filter(a => (a.vaccUntil || 0) <= S.now());
          if (!list.length) { UI.toast('Todo o rebanho já está vacinado.'); return; }
          const each = Math.round(20 * Goals.discount(S.farm, 'vet'));
          let n = 0;
          for (const a of list) {
            if (S.farm.feed.vacina >= 1) S.farm.feed.vacina--;
            else if (!creative() && !Economy.spend(S.econ, each)) break;
            Life.vaccinate(a, S.now()); n++;
          }
          S.farm.stats.vacc += n; friend('vet', 2);
          UI.toast(`💉 ${n} animal(is) vacinado(s)${n < list.length ? ' (faltou dinheiro para o resto)' : ''}.`);
          done();
        },
        treatAll: () => { S.herd.animals.filter(a => a.disease).forEach(a => { const c = S.econ.coins; if (S.farm.feed.remedio < 1 && !creative() && c < 40) return; if (S.farm.feed.remedio >= 1) S.farm.feed.remedio--; else pay(Math.round(40 * Goals.discount(S.farm, 'vet'))); Life.treat(a); S.farm.stats.treated++; const cw = S.cows.get(a.id); if (cw) S.buildCowTex(cw); }); friend('vet'); UI.toast('👩‍⚕️ A veterinária tratou quem estava doente.'); done(); },

        // ---------------- vila
        shopBuy: itemId => {
          const it = Goals.SHOP.find(x => x.id === itemId); if (!it) return;
          const cost = Math.round(it.cost * Goals.discount(S.farm, 'loja'));
          if (!pay(cost, it.label)) return;
          S.farm.feed[it.id] = Math.round(((S.farm.feed[it.id] || 0) + it.qty) * 10) / 10;
          friend('loja'); Sfx.coin();
          UI.toast(`🛒 Comprou ${it.label} (−🪙${cost}).`);
          done();
        },
        fundProject: pid => {
          const P = Goals.PROJECTS.find(x => x.id === pid); if (!P || S.farm.village.projects[pid]) return;
          if (!pay(P.cost, P.name)) return;
          S.farm.village.projects[pid] = S.day; friend('pref', 10);
          S.gainXp(100);
          UI.toast(`🎩 Projeto concluído: ${P.name}! ${P.desc}`, 'gold');
          done();
        },
        talk: npc => { friend(npc, 0.5); done(); },

        // ---------------- laboratório
        research: id => {
          const L = Goals.LAB.find(x => x.id === id); if (!L || S.farm.lab[id]) return;
          if (!S.world.count('laboratorio') && !creative()) { UI.toast('Construa um 🔬 Laboratório primeiro (B → Estruturas, nível 4).', 'warn'); return; }
          if (L.req && !S.farm.lab[L.req]) { UI.toast('Pesquise o item anterior primeiro.', 'warn'); return; }
          if (!pay(L.cost, L.name)) return;
          S.farm.lab[id] = S.day; friend('gen', 3); S.gainXp(50);
          UI.toast(`🔬 Pesquisa concluída: ${L.name}!`, 'gold');
          done();
        },
        collectSemen: id => {
          const a = find(id);
          if (!S.farm.lab.semen) { UI.toast('Pesquise o 🧊 Banco de sêmen no laboratório.', 'warn'); return; }
          if (!a || a.sex !== 'M' || a.calf) { UI.toast('Só touros adultos.', 'warn'); return; }
          if (!pay(30, 'a coleta')) return;
          S.farm.semen.push({ semen: true, name: Life.displayName(a), sex: 'M', gen: a.gen, F: a.F || 0, genome: JSON.parse(JSON.stringify(a.genome)), purity: Object.assign({}, a.purity), seed: a.seed, from: a.id, doses: 3 });
          UI.toast(`🧊 3 doses de sêmen de ${a.nick} no botijão.`);
          done();
        },
        famousBull: () => Economy.famousBull(),
        buyFamous: () => {
          if (!S.farm.lab.semen) { UI.toast('Pesquise o 🧊 Banco de sêmen no laboratório.', 'warn'); return; }
          const b = Economy.famousBull();
          if (S.farm.semen.some(x => x.name === b.name && x.day === Economy.todayStr())) { UI.toast('Você já comprou a dose de hoje.'); return; }
          if (!pay(b.price, 'a dose')) return;
          S.farm.semen.push(Object.assign({}, b, { doses: 1, day: Economy.todayStr() }));
          UI.toast(`🧊 Dose de ${b.name} comprada!`);
          done();
        },
        sellSemen: i => {
          const d = S.farm.semen[i]; if (!d) return;
          const p = Math.max(10, Math.round(Economy.price(d, S.day) * 0.1 / 5) * 5);
          d.doses--; if (d.doses <= 0) S.farm.semen.splice(i, 1);
          Economy.earn(S.econ, p); Sfx.coin();
          UI.toast(`🧊 Vendeu 1 dose por 🪙${p}.`);
          done();
        },
        semenCross: (i, damId) => {
          const d = S.farm.semen[i], dam = find(damId); if (!d || !dam) return;
          const r = doCross(d, dam, { fertBonus: 1.1 });
          if (r.ok) { d.doses--; if (d.doses <= 0) S.farm.semen.splice(i, 1); done(); }
        },
        embryo: (sireId, damId, carrierIds) => {
          if (!S.farm.lab.embriao) { UI.toast('Pesquise 🧫 Transferência de embrião.', 'warn'); return; }
          const sire = typeof sireId === 'string' && sireId.startsWith('s') ? S.farm.semen[+sireId.slice(1)] : find(+sireId);
          const dam = find(damId);
          if (!sire || !dam) return;
          let n = 0;
          for (const cid of carrierIds.slice(0, 3)) {
            const car = find(cid);
            if (!car || car.id === dam.id) continue;
            if (!pay(200, 'cada transferência')) break;
            const r = Herd.conceive(S.herd, sire, dam, S.now(), { carrier: car, gestation: creative() ? 0 : 1, sure: true, single: true });
            if (r.ok) n++; else UI.toast(r.msg, 'warn');
          }
          if (n) { E().stats.crosses += n; S.gainXp(10 * n); UI.toast(`🧫 ${n} embrião(ões) de ${dam.nick} transferido(s).`, 'gold'); if (creative()) S.periodic(); }
          done();
        },
        clone: id => {
          const a = find(id);
          if (!S.farm.lab.clone) { UI.toast('Pesquise 🧬 Clonagem.', 'warn'); return; }
          if (!a) return;
          if (!pay(Goals.CLONE_COST, 'o clone')) return;
          const r = Herd.adopt(S.herd, { sex: a.sex, calf: true, gen: a.gen, genome: JSON.parse(JSON.stringify(a.genome)), purity: Object.assign({}, a.purity), F: a.F || 0, seed: a.seed, born: S.now(), extra: { badges: ['Clone de ' + a.nick], trait: a.trait } });
          if (!r.ok) { UI.toast(r.msg, 'warn'); return; }
          const c = S.cows.get(a.id);
          arrive(r.animals[0], c ? { x: c.x + 10, y: c.y + 4 } : null);
          UI.toast(`🧬 Clone de ${a.nick} nasceu!`, 'gold');
          done();
        },

        // ---------------- leilão, barco raro, expedição
        lotAnimal: lot => Goals.lotAnimal(lot),
        lotPrice: lot => Math.round(Economy.price(Goals.lotAnimal(lot), S.day) * lot.npcMax * (S.farm.village.projects.feira ? 1.1 : 1) / 10) * 10,
        bidLot: i => {
          const au = S.farm.auction, lot = au.lots[i];
          if (!lot || lot.sold || au.day !== S.day) { UI.toast('Esse lote não está mais disponível.'); return; }
          const pr = Math.round(Economy.price(Goals.lotAnimal(lot), S.day) * lot.npcMax * (S.farm.village.projects.feira ? 1.1 : 1) / 10) * 10 + 10;
          if (!pay(pr, 'o lance vencedor')) return;
          const r = Herd.adopt(S.herd, Object.assign(Goals.lotAnimal(lot), { born: S.now() }));
          if (!r.ok) { if (!creative()) Economy.earn(S.econ, pr); UI.toast(r.msg, 'warn'); return; }
          lot.sold = true; S.farm.stats.auctions++; E().stats.bought++;
          arrive(r.animals[0]);
          UI.toast(`🔨 Arrematou ${r.animals[0].name} por 🪙${pr}! Está no cais.`, 'gold');
          done();
        },
        auctionSell: id => {
          const au = S.farm.auction, a = find(id);
          if (!a || au.day !== S.day) { UI.toast('Hoje não tem leilão.'); return null; }
          if (au.soldMine) { UI.toast('Você já leiloou um animal hoje.'); return null; }
          const base = Economy.price(a, S.day) * (S.farm.village.projects.feira ? 1.1 : 1);
          const res = Goals.auctionResult(a, base, S.day);
          Herd.discard(S.herd, id); S.removeCow(id);
          Economy.earn(S.econ, res.final); E().stats.sold++; au.soldMine = true;
          S.gainXp(Math.round(res.final / 30));
          Sfx.coin();
          UI.toast(`🔨 ${Life.displayName(a)} arrematada por 🪙${res.final} (tabela 🪙${Math.round(base)}).`, 'gold');
          done();
          return res;
        },
        buyRare: sex => {
          const rr = S.farm.rare;
          if (!rr || rr.day !== S.day || rr.sold) { UI.toast('O Barco raro não está aqui hoje.'); return; }
          if (level() < 3 && !creative()) { UI.toast('O Barco raro só vende para fazendas nível 3+.', 'warn'); return; }
          const bi = BREEDS.findIndex(b => b.name === rr.breed);
          const cost = Math.round((Economy.BASE[rr.breed] || 1500) / 5) * 5;
          if (!pay(cost, rr.breed)) return;
          const r = Herd.addFounder(S.herd, bi, sex, S.now());
          if (!r.ok) { if (!creative()) Economy.earn(S.econ, cost); UI.toast(r.msg, 'warn'); return; }
          rr.sold = true; E().stats.bought++;
          arrive(r.animals[0]);
          UI.toast(`🚢 ${r.animals[0].name} desembarcou!`, 'gold');
          done();
        },
        expedition: island => {
          if (!S.farm.village.projects.ponte && !creative()) { UI.toast('Precisa do projeto 🌉 Consertar a ponte (Prefeitura).', 'warn'); return; }
          if (S.farm.lastExp === S.day) { UI.toast('Só uma expedição por dia.'); return; }
          if (Herd.load(S.herd) + 2 > Herd.cap(S.herd)) { UI.toast('Precisa de 2 vagas livres.', 'warn'); return; }
          if (!pay(Goals.EXPEDITION_COST, 'a expedição')) return;
          const list = Goals.expedition(island) || [];
          S.farm.lastExp = S.day; S.farm.stats.expeditions++;
          list.forEach(f => { const r = Herd.adopt(S.herd, Object.assign(f, { born: S.now() })); if (r.ok) arrive(r.animals[0]); });
          const sick = list.filter(f => f.extra.disease).length;
          UI.toast(`⛵ Voltou da ${island} com ${list.length} animais selvagens!${sick ? ` ⚠ ${sick} veio doente: use a quarentena.` : ''}`, sick ? 'warn' : 'gold');
          done();
        },

        // ---------------- raça composta, genépedia, notificações, código
        compositeCheck: id => Goals.compositeCheck(S.herd, find(id)),
        registerComposite: (id, name) => {
          const a = find(id); const ck = Goals.compositeCheck(S.herd, a);
          if (!ck.ok) { UI.toast(ck.msg, 'warn'); return; }
          const r = Goals.registerComposite(S.farm, name, a);
          UI.toast(r.msg, r.ok ? 'gold' : 'warn');
          if (r.ok) { const nm = S.farm.composites[S.farm.composites.length - 1].name; ck.fam.forEach(x => { x.name = x.name.replace(/^[^♂♀]+/, nm + ' '); }); S.gainXp(120); S.rebuildAll(); done(); }
        },
        markRead: () => { S.farm.unread = 0; },
        exportCode: id => { const a = find(id); return a ? Goals.encodeAnimal(a) : ''; },
        importCode: code => {
          const f = Goals.decodeAnimal(code);
          if (!f) { UI.toast('Código inválido.', 'warn'); return; }
          const key = 'imp:' + code.slice(-12);
          if (S.farm.mini[key]) { UI.toast('Esse código já foi usado nesta fazenda.'); return; }
          if (!pay(100, 'o frete')) return;
          const r = Herd.adopt(S.herd, Object.assign(f, { born: S.now() }));
          if (!r.ok) { UI.toast(r.msg, 'warn'); return; }
          S.farm.mini[key] = 1;
          arrive(r.animals[0]); afterBirthLike(r.animals[0]);
          UI.toast(`📦 Chegou do amigo: ${Life.displayName(r.animals[0])} (no cais).`, 'gold');
          done();
        },
        lastShow: () => S.lastShow,
        ped: id => S.herd.ped[id],
        npcLevel: npc => Goals.friendLevel(S.farm.village[npc]),

        // ---------------- minigames
        miniReward: (game, score) => {
          const k = game + ':' + S.day;
          const got = S.farm.mini[k] || 0, cap = 3;
          if (got >= cap) { UI.toast('Já ganhou o máximo de prêmios desse minigame hoje.'); return 0; }
          S.farm.mini[k] = got + 1;
          const coins = Math.max(5, Math.min(150, Math.round(score)));
          Economy.earn(S.econ, coins); S.gainXp(Math.round(coins / 10));
          if (game === 'ordenha') S.farm.stats.milk += Math.round(score / 10);
          Sfx.coin();
          UI.toast(`🎮 Prêmio: 🪙${coins}!`);
          done();
          return coins;
        },

        // ---------------- fazendeiro, configurações, tempo
        setFarmer: (k, col) => { S.farm.farmer[k] = col; S.buildFarmerTex(); done(); },
        setSetting: (k, v) => { S.settings[k] = v; S.saveSettings(); S.applyAccessibility(); if (k === 'music' || k === 'musicVol') Sfx.setMusic(!!S.settings.music, S.settings.musicVol); },
        setSpeed: s => S.setSpeed(s),
        togglePhoto: () => S.togglePhoto(),
        snapshot: () => S.snapshot(),
        herdDog: () => S.herdDog(),
        toggleDog: () => { S.farm.dog = S.farm.dog === false; S.dog.spr.setVisible(S.farm.dog); S.dog.shadow.setVisible(S.farm.dog); done(); },
        newGame: mode => S.newGame(mode),

        // ---------------- construção / save
        toggleBuild: () => S.toggleBuild(),
        selectBuild: (id, tool) => S.selectBuild(id, tool),
        undo: () => S.undo(),
        toggleGrid: () => { S.build.grid = !S.build.grid; },
        flip: () => S.flipBuild(),
        setMuted: m => { Sfx.setMuted(m); S.settings.muted = m; S.saveSettings(); },
        save: () => S.saveGame(),
        saveSettings: () => S.saveSettings(),
        exportSave: () => { S.saveGame(); return localStorage.getItem(SAVE_KEY) || '{}'; },
        importSave: txt => {
          try {
            const d = JSON.parse(txt);
            if (!d.world || !d.herd || !Array.isArray(d.herd.animals) || !d.herd.ped || typeof d.world !== 'object') throw new Error('arquivo inválido');
            if (d.herd.animals.some(a => !a || !a.genome || !a.purity || typeof a.id !== 'number')) throw new Error('animal com dados faltando');
            S.noSave = true;
            localStorage.setItem(SAVE_KEY, JSON.stringify(d));
            location.reload();
          } catch (e) { UI.toast('Não consegui importar: ' + e.message, 'warn'); }
        },
        reset: () => { S.noSave = true; localStorage.removeItem(SAVE_KEY); location.reload(); },
      };
    },
    gainXp(n) {
      const lv = Economy.addXp(this.econ, n);
      if (lv) { UI.toast(`🎉 Fazenda subiu para o nível ${lv}! Novas raças e prédios liberados.`, 'gold'); Sfx.birth(); }
    },
    hearts(x, y) {
      if (this.settings.noParticles) return;
      const em = this.add.particles(x, y, 'heart', { speed: { min: 15, max: 40 }, angle: { min: 230, max: 310 }, lifespan: 1400, gravityY: -8, alpha: { start: 1, end: 0 }, emitting: false });
      em.setDepth(2e5);
      em.explode(8);
      this.time.delayedCall(1600, () => em.destroy());
    },
  });
})();
