// Life: vida na fazenda — individualidade (nome, personalidade, vínculo, marcas, acessórios, função, histórico),
// estações, saúde/doenças/vacinas, comida e água, leite, carne, idade e aposentadoria.
// Só regras e dados (sem Phaser). O tick diário recebe do jogo funções de posição (abrigo, sombra, vizinhos).
(function () {
  'use strict';
  const rnd = Math.random;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const NAMES_F = ['Mimosa', 'Estrela', 'Malhada', 'Pintada', 'Florzinha', 'Boneca', 'Princesa', 'Jabuticaba', 'Canela', 'Pipoca', 'Margarida',
    'Formosa', 'Lua', 'Cereja', 'Brisa', 'Pérola', 'Rosinha', 'Manhosa', 'Cacau', 'Paçoca', 'Bolota', 'Neblina', 'Garoa', 'Aurora', 'Violeta'];
  const NAMES_M = ['Trovão', 'Valente', 'Barão', 'Sultão', 'Bandido', 'Faísca', 'Tufão', 'Brutus', 'Pirata', 'Coronel', 'Ventania', 'Xodó',
    'Rajado', 'Fubá', 'Torresmo', 'Capitão', 'Zangão', 'Relâmpago', 'Marechal', 'Tição', 'Pingo', 'Chumbo', 'Teimoso', 'Bisão', 'Guri'];

  const TRAITS = {
    comilona: { label: 'Comilona', icon: '🍽️', desc: 'Come mais e engorda mais rápido.', price: 1.0 },
    lider: { label: 'Líder', icon: '👑', desc: 'As outras vacas seguem ela pelo pasto.', price: 1.08 },
    fujona: { label: 'Fujona', icon: '🏃', desc: 'Às vezes acha a porteira aberta…', price: 0.95 },
    dorminhoca: { label: 'Dorminhoca', icon: '😴', desc: 'Deita muito mais.', price: 0.98 },
    carinhosa: { label: 'Carinhosa', icon: '💕', desc: 'Vem até o jogador e cria vínculo mais rápido.', price: 1.05 },
    mandona: { label: 'Mandona', icon: '💢', desc: 'Empurra as outras no cocho.', price: 1.0 },
    medrosa: { label: 'Medrosa', icon: '🙈', desc: 'Corre para o abrigo quando chove.', price: 0.97 },
  };
  const TRAIT_KEYS = Object.keys(TRAITS);

  const ROLES = {
    nenhuma: { label: 'Sem função', icon: '·' },
    leiteira: { label: 'Leiteira', icon: '🥛', sex: 'F' },
    reprodutor: { label: 'Reprodutor', icon: '🐂', sex: 'M' },
    exposicao: { label: 'De exposição', icon: '🏆' },
    guia: { label: 'Guia do rebanho', icon: '🧭' },
    estimacao: { label: 'De estimação', icon: '🐾' },
  };

  const ACCESSORIES = {
    sino: { label: 'Sino', icon: '🔔', cost: 40 },
    coleira: { label: 'Coleira colorida', icon: '🎗️', cost: 25, colors: ['#d33a2c', '#2c6bd3', '#2ca44a', '#e0b020', '#a23ad3'] },
    fita: { label: 'Fita na orelha', icon: '🎀', cost: 20 },
    brinco: { label: 'Brinco numerado', icon: '🏷️', cost: 10 },
    manta: { label: 'Manta', icon: '🧣', cost: 60, colors: ['#b8322a', '#2a4fb8', '#2f8a3a', '#7a3ab8'] },
    gorro: { label: 'Gorro de Natal', icon: '🎅', cost: 0, event: 'natal' },
    chapeu: { label: 'Chapéu de palha', icon: '👒', cost: 0, event: 'junina' },
  };

  const SEASONS = [
    { name: 'Primavera', icon: '🌸' }, { name: 'Verão', icon: '☀️' }, { name: 'Outono', icon: '🍂' }, { name: 'Inverno', icon: '❄️' },
  ];
  const SEASON_LEN = 7;
  function season(day) { const i = Math.floor(((day || 1) - 1) / SEASON_LEN) % 4; return Object.assign({ i }, SEASONS[i]); }

  const DISEASES = {
    pneumonia: { label: 'Pneumonia', icon: '🤧', dmg: 8, symptom: 'tosse', contagious: false },
    verminose: { label: 'Verminose', icon: '🪱', dmg: 4, symptom: 'magreza', contagious: false },
    mastite: { label: 'Mastite', icon: '🔥', dmg: 6, symptom: 'úbere inflamado', contagious: false },
    febre: { label: 'Febre do gado (epidemia)', icon: '🦠', dmg: 12, symptom: 'deita demais', contagious: true },
  };

  // eventos do calendário real
  function realEvent(d) {
    d = d || new Date();
    const m = d.getMonth() + 1;
    if (m === 12) return { key: 'natal', label: '🎄 Natal', acc: 'gorro', mark: 'estrela' };
    if (m === 6) return { key: 'junina', label: '🎉 Festa Junina', acc: 'chapeu', mark: 'bandeirinha' };
    return null;
  }

  // ===== estado da fazenda (salvo junto)
  function createFarm() {
    return {
      mode: 'carreira', mild: false,
      feed: { racao: 20, feno: 20, sal: 5, petisco: 5, remedio: 1, vacina: 0 },
      water: 100,
      lab: {}, semen: [], gene: {}, missions: { done: {}, idx: 0 }, show: { last: 0, trophies: [] },
      composites: [], village: { vet: 0, gen: 0, loja: 0, pref: 0, projects: {} },
      notes: [], unread: 0, events: { stormDay: 0, rainbowDay: 0, frostDay: 0 },
      farmer: { shirt: '#c4463a', overalls: '#3e64ac', hat: '#e2be6e' },
      auction: { day: 0, lots: [], done: false }, rare: { day: 0, idx: -1, sold: false },
      challenge: null, wx: { rain: 0, storm: 0, frost: 0, sun: 0 }, dog: true, mini: {},
      stats: { milk: 0, vacc: 0, treated: 0, deaths: 0, shows: 0, auctions: 0, expeditions: 0 },
    };
  }
  function normalizeFarm(f) {
    const d = createFarm();
    if (!f || typeof f !== 'object') return d;
    const out = Object.assign(d, f);
    ['feed', 'village', 'events', 'farmer', 'stats', 'wx', 'missions', 'show'].forEach(k => { out[k] = Object.assign(createFarm()[k], f[k] || {}); });
    ['semen', 'notes', 'composites'].forEach(k => { if (!Array.isArray(out[k])) out[k] = []; });
    ['lab', 'gene', 'mini'].forEach(k => { if (!out[k] || typeof out[k] !== 'object') out[k] = {}; });
    return out;
  }

  // ===== individualidade
  function ensureAnimal(a, now, isNew) {
    if (!a.nick) { const L = a.sex === 'M' ? NAMES_M : NAMES_F; a.nick = L[Math.floor(rnd() * L.length)]; }
    if (!a.trait) a.trait = TRAIT_KEYS[Math.floor(rnd() * TRAIT_KEYS.length)];
    if (a.bond === undefined) a.bond = 0;
    if (a.health === undefined) a.health = 100;
    if (a.body === undefined) a.body = 0.5;
    if (!Array.isArray(a.badges)) a.badges = [];
    if (!a.acc || typeof a.acc !== 'object') a.acc = {};
    if (!a.role) a.role = 'nenhuma';
    if (a.kids === undefined) a.kids = 0;
    if (!a.env) a.env = { ca: rnd(), cu: rnd(), pg: rnd() };
    if (a.env.sz === undefined) a.env.sz = 0;
    if (isNew && a.mark === undefined) {
      const ev = realEvent();
      if (rnd() < 1 / 150) a.mark = 'coracao';
      else if (ev && rnd() < 0.1) a.mark = ev.mark;
      else a.mark = null;
    }
    return a;
  }
  function displayName(a) { return a.nick ? `${a.nick} · ${a.name}` : a.name; }

  function ageDays(a, now) { return Math.max(0, now - (a.born || now)); }
  function ageRate(a) { return Genome.phenotype(a).info.badges.includes('⭐ Gigante') ? 1.5 : 1; }
  const RETIRE_AT = 40, OLD_AT = 30;
  function isOld(a, now) { return ageDays(a, now) * ageRate(a) >= OLD_AT; }
  function maxHealth(a, info) {
    info = info || Genome.phenotype(a).info;
    let m = 100;
    if (info.defects.includes('Ossos frágeis')) m = 70;
    if (info.badges.includes('⭐ Anão')) m = Math.min(m, 90);
    return m;
  }
  function lactating(a, now) { return a.sex === 'F' && !a.calf && a.lastBirth !== undefined && a.lastBirth !== null && now - a.lastBirth < 20; }

  function coldBreed(a) { const p = a.purity || {}; return (p.Highland || 0) + (p['Belted Galloway'] || 0) + (p.Dexter || 0) * 0.5 >= 0.5 || Genome.count(a.genome, 'Lh', 'lh') === 2; }
  function zebu(a) { return Genome.addScore(a.genome, 'Zb') >= 0.5; }
  function seasonFactor(a, sIdx) {
    if (zebu(a)) return [1, 1.2, 1, 0.9][sIdx];
    if (coldBreed(a)) return [1, 0.85, 1, 1.2][sIdx];
    return 1;
  }

  // leite por dia (litros) — U (úbere) define o potencial
  function milkLiters(a, ctx) {
    if (!lactating(a, ctx.now) || a.disease === 'mastite') return 0;
    const U = Genome.addScore(a.genome, 'U');
    let L = (4 + 20 * U) * ((a.health ?? 100) / 100) * (0.8 + 0.4 * (a.body ?? 0.5)) * seasonFactor(a, ctx.season.i);
    if (a.retired) L *= 0.5;
    if (a.role === 'leiteira') L *= 1.15;
    if (!ctx.waterOk) L *= 0.3;
    return Math.round(L * 10) / 10;
  }
  function milkPrice(a, laticinio) {
    const fat = 1 + 0.25 * ((a.purity || {}).Jersey || 0) + 0.1 * ((a.purity || {}).Gir || 0);
    return 2 * fat * (laticinio ? 1.6 : 1);
  }

  // carne: peso × preço do kg × marmoreio
  function weightKg(a) {
    const { G, info } = Genome.phenotype(a);
    const h = info.adultHeight / 4.4;
    let kg = 480 * h * h * G.bulk * (1 + 0.15 * Genome.count(a.genome, 'Mh', 'Mh')) * (0.8 + 0.4 * (a.body ?? 0.5));
    if (a.calf) kg *= 0.35;
    return Math.round(kg);
  }
  function meatPrice(a) {
    const info = Genome.phenotype(a).info;
    const perKg = 0.55 * (1 + 2.2 * Math.pow(info.marbling, 2));
    return Math.max(10, Math.round(weightKg(a) * perKg * ((a.health ?? 100) / 100) / 5) * 5);
  }

  // badges de histórico (procedência) — cada uma vale +5% (até +25%)
  function history(a) {
    const out = (a.badges || []).slice();
    if (a.kids >= 10) out.push(a.sex === 'M' ? 'Pai de 10+' : 'Mãe de 10+');
    else if (a.kids >= 5) out.push(a.sex === 'M' ? 'Pai de 5+' : 'Mãe de 5+');
    return out;
  }
  function priceFactor(a) {
    let f = 1 + Math.min(0.25, 0.05 * history(a).length);
    f *= (TRAITS[a.trait] || { price: 1 }).price;
    f *= 0.5 + 0.5 * ((a.health ?? 100) / 100);
    if (a.disease) f *= 0.6;
    if (a.retired) f *= 0.5;
    if (a.dna) {
      const d = Genome.phenotype(a).info;
      const carrier = ['Ob', 'Im', 'Cf'].some(id => Genome.count(a.genome, id, id.toLowerCase()) >= 1);
      f *= carrier ? 0.85 : 1.1; // certificado "livre de defeitos" vs portador conhecido
      if (d.defects.length) f *= 0.5;
    }
    return f;
  }
  function certified(a) { return a.dna && !['Ob', 'Im', 'Cf'].some(id => Genome.count(a.genome, id, id.toLowerCase()) >= 1); }

  // vínculo (0..5 corações)
  function bondAction(a, kind, day) {
    a.bondDays = a.bondDays || {};
    if (a.bondDays[kind] === day) return { ok: false, msg: `Já fez isso hoje com ${a.nick}.` };
    a.bondDays[kind] = day;
    const gain = { escovar: 0.5, petisco: 0.5, chamar: 0.25 }[kind] * (a.trait === 'carinhosa' ? 1.5 : 1);
    const before = Math.floor(a.bond);
    a.bond = clamp(a.bond + gain, 0, 5);
    if (kind === 'escovar') a.mud = false;
    const up = Math.floor(a.bond) > before;
    return { ok: true, up, msg: `${a.nick}: ${'❤'.repeat(Math.floor(a.bond))}${'♡'.repeat(5 - Math.floor(a.bond))}${up ? ' (+1 coração!)' : ''}` };
  }

  // efeitos visuais da vida sobre os parâmetros de arte
  function decorate(G, a, ctx) {
    ctx = ctx || {};
    const b = a.body ?? 0.5;
    G.bulk = clamp(G.bulk * (0.9 + 0.2 * b), 0.75, 1.5);
    if (ctx.season && ctx.season.i === 3 && !a.calf) G.shaggy = Math.max(G.shaggy, 0.18);
    if (ctx.now !== undefined && isOld(a, ctx.now)) G.muzzleColor = Art.mix(G.muzzleColor, [190, 190, 190], 0.55);
    G.mud = !!a.mud;
    G.mark = a.mark || null;
    G.acc = a.acc || {};
    if (a.chipped) G.hornLen *= 0.82;
    if (a.calf) G.acc = {};
    return G;
  }

  // ===== tick diário
  // ctx: { herd, farm, now, day, season, wx:{rain,storm,frost,sun}, has:{ordenha,laticinio,cocho,sal,bebedouro},
  //        sheltered(a), shaded(a), quarantined(a), near(a,b), mild }
  function dailyTick(ctx) {
    const { herd, farm } = ctx, out = { events: [], deaths: [], rebuild: new Set(), milk: 0, milkCoins: 0, fees: 0 };
    const ev = (msg, kind) => out.events.push({ msg, kind: kind || '' });
    const list = herd.animals.slice();
    const n = list.length;
    // --- comida
    const need = list.reduce((s, a) => s + (a.calf ? 0.5 : 1) * (a.trait === 'comilona' ? 1.3 : 1), 0);
    let fr = 0, ff = 0;
    if (ctx.has.cocho && need > 0) {
      const r = Math.min(farm.feed.racao, need); farm.feed.racao = Math.round((farm.feed.racao - r) * 10) / 10;
      const f = Math.min(farm.feed.feno, need - r); farm.feed.feno = Math.round((farm.feed.feno - f) * 10) / 10;
      fr = r / need; ff = f / need;
      if (fr + ff < 1) ev(`🌾 A comida do cocho não deu para todos (${Math.round((fr + ff) * 100)}%). Compre ração ou feno na Loja.`, 'warn');
    }
    const fed = fr + ff;
    let salOk = false;
    if (ctx.has.sal && farm.feed.sal >= n * 0.1) { farm.feed.sal = Math.round((farm.feed.sal - n * 0.1) * 10) / 10; salOk = true; }
    // --- água
    let waterOk = true;
    if (ctx.has.bebedouro) {
      if (ctx.wx.rain || ctx.wx.storm) { farm.water = 100; }
      else farm.water = Math.max(0, farm.water - (10 + 2.5 * n) / Math.max(1, ctx.has.bebedouro));
      if (farm.water <= 0) { waterOk = false; ev('💧 O bebedouro secou! Vá até ele e aperte E para encher.', 'warn'); }
    }
    ctx.waterOk = waterOk;
    // --- epidemia: surto raro
    const vacc = a => (a.vaccUntil || 0) > ctx.now;
    if (n > 3 && rnd() < 0.004 * (ctx.mult || 1)) {
      const pool = list.filter(a => !vacc(a) && !a.disease);
      if (pool.length) { const a = pool[Math.floor(rnd() * pool.length)]; a.disease = 'febre'; a.diseaseDay = ctx.day; ev(`🦠 Surto de Febre do gado! ${displayName(a)} adoeceu. Isole na quarentena e vacine o rebanho.`, 'warn'); }
    }
    const sickFebre = list.filter(a => a.disease === 'febre' && !ctx.quarantined(a));
    // --- por animal
    list.forEach(a => {
      const info = Genome.phenotype(a).info;
      const mx = maxHealth(a, info);
      const before = { body: Math.round((a.body ?? 0.5) * 3), mud: !!a.mud, old: isOld(a, ctx.now - 1), ret: !!a.retired };
      // corpo
      let db = (0.06 * fr + 0.02 * ff) * (a.trait === 'comilona' ? 1.6 : 1);
      if (fed < 1) db -= 0.025 * (1 - fed) * ((a.body ?? 0.5) > 0.42 ? 1 : 0);
      if (a.disease === 'verminose') db -= 0.05;
      a.body = clamp((a.body ?? 0.5) + db, 0.15, 1);
      if (a.calf) a.env.sz = clamp((a.env.sz || 0) + 0.012 * ((a.body - 0.5) * 2), -0.05, 0.05);
      // risco de doença
      const rf = (1.4 - 0.8 * info.resist) * (1 + 2 * info.F) * (info.defects.includes('Imunidade fraca') ? 3 : 1) * (1 - 2.5 * info.vigor) * (ctx.mult || 1);
      if (!a.disease) {
        const wet = ctx.wx.rain || ctx.wx.storm || ctx.wx.frost;
        if (wet && !ctx.sheltered(a) && rnd() < 0.05 * (ctx.wx.storm ? 2 : 1) * (ctx.wx.frost ? 1.5 : 1) * (vacc(a) ? 0.5 : 1) * rf) a.disease = 'pneumonia';
        else if (n > 8 && rnd() < (salOk ? 0.004 : 0.03) * rf) a.disease = 'verminose';
        else if (lactating(a, ctx.now) && Genome.addScore(a.genome, 'U') >= 0.6 && !ctx.has.ordenha && rnd() < 0.06 * rf) a.disease = 'mastite';
        else if (!vacc(a) && !ctx.quarantined(a) && sickFebre.some(s => s !== a && ctx.near(a, s)) && rnd() < 0.35 * rf) a.disease = 'febre';
        if (a.disease) { a.diseaseDay = ctx.day; ev(`${DISEASES[a.disease].icon} ${displayName(a)} pegou ${DISEASES[a.disease].label.toLowerCase()} (${DISEASES[a.disease].symptom}).`, 'warn'); }
      }
      // saúde
      let dh = 0;
      if (a.disease) dh -= DISEASES[a.disease].dmg;
      else dh += fed >= 0.5 ? 5 : 2;
      if (!waterOk) dh -= 5;
      if (info.badges.includes('⭐ Albino') && (ctx.season.i === 1 || ctx.wx.sun > 0.6) && !ctx.shaded(a)) { dh -= 4; if (rnd() < 0.3) ev(`☀️ ${displayName(a)} (albina) sofreu com o sol. Deixe sombra por perto (árvore ou galpão).`, 'warn'); }
      if (ctx.season.i === 1 && coldBreed(a)) dh -= 2;
      if (info.badges.includes('⭐ Anão') && rnd() < 0.03) { dh -= 15; ev(`🦵 ${displayName(a)} teve um problema na perna (nanismo).`, 'warn'); }
      if (info.defects.includes('Coração fraco') && rnd() < 0.05) { dh -= 20; ev(`💔 ${displayName(a)} teve uma crise (coração fraco).`, 'warn'); }
      a.health = clamp((a.health ?? 100) + dh, 0, mx);
      if (a.health <= 0) {
        if (ctx.mild) { a.health = 5; a.weak = true; ev(`😵 ${displayName(a)} está muito fraca. Trate logo (modo tranquilo: não morre).`, 'warn'); }
        else out.deaths.push(a);
      } else if (a.weak && a.health >= 30) a.weak = false;
      // idade
      if (!a.retired && !a.calf && ageDays(a, ctx.now) * ageRate(a) >= RETIRE_AT) { a.retired = true; ev(`🌅 ${displayName(a)} se aposentou: fica no pasto, sem cruzar.`); }
      // leite
      const L = ctx.has.ordenha ? milkLiters(a, ctx) : 0;
      if (L > 0) { out.milk += L; out.milkCoins += L * milkPrice(a, ctx.has.laticinio); }
      // reprodutor recebe para cruzar com vacas de vizinhos
      if (a.role === 'reprodutor' && a.sex === 'M' && !a.calf && !a.retired && !a.disease && a.health >= 50 && ctx.price) out.fees += Math.round(ctx.price(a) * 0.03);
      // lama
      if ((ctx.wx.rain || ctx.wx.storm) && !ctx.sheltered(a)) a.mud = true;
      const after = { body: Math.round(a.body * 3), mud: !!a.mud, old: isOld(a, ctx.now), ret: !!a.retired };
      if (after.body !== before.body || after.mud !== before.mud || after.old !== before.old || after.ret !== before.ret) out.rebuild.add(a.id);
    });
    out.milk = Math.round(out.milk);
    out.milkCoins = Math.round(out.milkCoins);
    return out;
  }

  function treat(a) {
    if (!a.disease) return { ok: false, msg: `${displayName(a)} não está doente.` };
    const d = DISEASES[a.disease];
    a.disease = null; a.health = Math.min(100, (a.health ?? 100) + 10);
    return { ok: true, msg: `💊 ${displayName(a)} foi tratada de ${d.label.toLowerCase()}.` };
  }
  function vaccinate(a, now) { a.vaccUntil = now + 30; }

  window.Life = {
    NAMES_F, NAMES_M, TRAITS, ROLES, ACCESSORIES, SEASONS, SEASON_LEN, DISEASES, RETIRE_AT,
    season, realEvent, createFarm, normalizeFarm, ensureAnimal, displayName, ageDays, ageRate, isOld, maxHealth,
    lactating, coldBreed, zebu, seasonFactor, milkLiters, milkPrice, weightKg, meatPrice, history, priceFactor, certified,
    bondAction, decorate, dailyTick, treat, vaccinate,
  };
})();
