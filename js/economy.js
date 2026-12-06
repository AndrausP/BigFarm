// Economy: moedas, preço dos animais, Mercado Global (seed da data real), pedidos de compradores,
// álbum de raridades, XP/nível e ampliação do rebanho. Só regras e dados — sem Phaser, sem DOM.
(function () {
  'use strict';

  const START_COINS = 500;
  const COST = { dna: 25, grow: 40, slots: n => 1500 + 1000 * n };
  const BASE = { Holandesa: 180, Angus: 200, Hereford: 190, Jersey: 160, Highland: 220, Nelore: 170,
    Dexter: 170, Gir: 230, 'Charolês': 260, Simental: 250, Brahman: 240, 'Belted Galloway': 260, 'Azul Belga': 300, Wagyu: 420, 'Texas Longhorn': 380, Watusi: 450, Selvagem: 200 };
  let FARM = null; // estado da fazenda (projetos, raças compostas) — setFarm() no load
  function setFarm(f) { FARM = f; }
  const RARITY = [
    { key: 'albino', label: 'Albino', mult: 8, test: (a, p) => p.badges.includes('⭐ Albino') },
    { key: 'melanico', label: 'Melânico', mult: 10, test: (a, p) => p.badges.includes('⭐ Melânico') },
    { key: 'anao', label: 'Anão', mult: 4, test: (a, p) => p.badges.includes('⭐ Anão') },
    { key: '4chifres', label: '4 chifres', mult: 6, test: (a, p) => p.badges.includes('⭐ 4 chifres') },
    { key: 'gigante', label: 'Gigante', mult: 5, test: (a, p) => p.badges.includes('⭐ Gigante') },
    { key: 'musculo', label: 'Musculatura dupla', mult: 2, test: (a, p) => p.badges.includes('💪 Musculatura dupla') },
  ];
  const NAMES = ['Dona Lúcia', 'Seu Bento', 'Dona Cida', 'Seu Zé Pedro', 'Tia Rosa', 'Seu Arlindo', 'Dona Marta', 'Seu Tonho',
    'Dona Fátima', 'Seu Juca', 'Dona Neide', 'Seu Valdir', 'Dona Iara', 'Seu Quim', 'Dona Benta', 'Seu Orlando'];

  // ===== RNG com seed (todo jogador vê o mesmo mercado no mesmo dia)
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function todayStr(d) {
    d = d || new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // ===== traços que o mercado e os compradores procuram (sempre visíveis, sem precisar de DNA)
  const C = (a, id, al) => Genome.count(a.genome, id, al);
  const TRAITS = [
    { key: 'mocho', label: 'sem chifre (mocho)', pl: 'sem chifre', test: a => C(a, 'P', 'P') > 0 },
    { key: 'malhada', label: ['malhado', 'malhada'], pl: 'malhados', test: a => C(a, 'S', 's') === 2 && C(a, 'Ml', 'Ml') === 0 },
    { key: 'carabranca', label: 'de cara branca', pl: 'de cara branca', test: a => C(a, 'H', 'H') > 0 && C(a, 'Ml', 'Ml') === 0 },
    { key: 'preta', label: ['preto', 'preta'], pl: 'pretos', test: a => C(a, 'E', 'E') > 0 || C(a, 'Ml', 'Ml') > 0 },
    { key: 'vermelha', label: ['vermelho', 'vermelha'], pl: 'vermelhos', test: a => C(a, 'E', 'E') === 0 && C(a, 'Ml', 'Ml') === 0 && C(a, 'A', 'a') < 2 },
    { key: 'pelolongo', label: 'de pelo longo', pl: 'de pelo longo', test: a => C(a, 'Lh', 'lh') === 2 },
    { key: 'ubere', label: 'de úbere grande', pl: 'de úbere grande', test: a => a.sex === 'F' && Genome.addScore(a.genome, 'U') >= 0.6 },
    { key: 'calma', label: ['calmo', 'calma'], pl: 'calmos', test: a => Genome.phenotype(a).info.temper.calm >= 0.6 },
    { key: 'zebu', label: 'com corcova (zebuíno)', pl: 'com corcova (zebuínos)', test: a => Genome.addScore(a.genome, 'Zb') >= 0.5 },
    { key: 'chifrudo', label: 'de chifre comprido', pl: 'de chifre comprido', test: a => C(a, 'P', 'P') === 0 && Genome.addScore(a.genome, 'Hl') >= 0.6 },
  ];
  const TRAIT = {}; TRAITS.forEach(t => { TRAIT[t.key] = t; });
  const tLabel = (k, sex) => { const l = TRAIT[k].label; return Array.isArray(l) ? l[sex === 'F' ? 1 : 0] : l; };

  // ===== Mercado Global do dia
  const mktMemo = {};
  function market(dateStr) {
    dateStr = dateStr || todayStr();
    return mktMemo[dateStr] || (mktMemo[dateStr] = computeMarket(dateStr));
  }
  function computeMarket(dateStr) {
    const r = rng(hashStr('VoxelAnimals-mercado-' + dateStr));
    const breed = {};
    BREEDS.forEach(b => { breed[b.name] = Math.round((0.7 + r() * 0.7) * 100) / 100; });
    const names = BREEDS.map(b => b.name);
    const hot = names[Math.floor(r() * names.length)];
    breed[hot] = Math.round((1.3 + r() * 0.3) * 100) / 100;
    const cold = names.filter(n => n !== hot)[Math.floor(r() * (names.length - 1))];
    breed[cold] = Math.round((0.6 + r() * 0.15) * 100) / 100;
    const want = TRAITS[Math.floor(r() * TRAITS.length)].key;
    const wantBonus = Math.round((1.25 + r() * 0.25) * 100) / 100;
    breed.Selvagem = 1;
    return { date: dateStr, breed, hot, cold, want, wantBonus };
  }
  // ruído leve dentro do dia de jogo (mesma seed para todos no mesmo dia de jogo)
  function dayNoise(gameDay) { return 1 + 0.05 * Math.sin(gameDay * 1.7 + 0.4); }

  // ===== preço
  function breedFactor(a, mk) {
    let base = 0, mult = 0, tot = 0;
    Object.keys(a.purity || {}).forEach(k => {
      const v = a.purity[k];
      base += v * (BASE[k] || 180); mult += v * (mk.breed[k] || 1); tot += v;
    });
    if (!tot) return { base: 180, mult: 1 };
    return { base: base / tot, mult: mult / tot };
  }
  function rarities(a, info) {
    info = info || Genome.phenotype(a).info;
    return RARITY.filter(r => r.test(a, info));
  }
  function price(a, gameDay) {
    const mk = market();
    const { info } = Genome.phenotype(a);
    const bf = breedFactor(a, mk);
    const hNorm = Math.max(0, Math.min(1, (info.adultHeight / (a.sex === 'M' ? 1.12 : 1) - 3.45) / 1.6));
    const U = a.sex === 'F' ? Genome.addScore(a.genome, 'U') : 0.5;
    const R = Genome.addScore(a.genome, 'R');
    const Mh = Genome.count(a.genome, 'Mh', 'Mh');
    const quality = 0.75 + 0.35 * hNorm + 0.15 * U + 0.15 * R + 0.1 * Mh;
    let rar = 1;
    rarities(a, info).forEach(r => { rar *= r.mult; });
    let p = bf.base * bf.mult * quality * rar * (1 - info.F) * dayNoise(gameDay || 1);
    if (TRAIT[mk.want] && TRAIT[mk.want].test(a)) p *= mk.wantBonus;
    if (a.calf) p *= 0.6;
    if (a.sex === 'M') p *= 1.05;
    if (window.Life && a.health !== undefined) p *= Life.priceFactor(a) * Life.seasonFactor(a, Life.season(gameDay || 1).i);
    if (FARM && window.Goals && Goals.compositeOf(FARM, a.purity || {})) p *= 1.3;
    if (FARM && FARM.village && FARM.village.projects.estrada) p *= 1.05;
    return Math.max(10, Math.round(p / 5) * 5);
  }
  // nota de 1 a 5 estrelas (preço relativo à base da raça)
  function stars(a, gameDay) {
    const r = price(a, gameDay) / (breedFactor(a, market()).base || 180);
    return r >= 6 ? 5 : r >= 2.5 ? 4 : r >= 1.3 ? 3 : r >= 0.8 ? 2 : 1;
  }
  // histórico do Mercado Global: últimos n dias reais (determinístico)
  function marketHistory(n) {
    const out = [], d = new Date();
    for (let k = n - 1; k >= 0; k--) {
      const dd = new Date(d.getFullYear(), d.getMonth(), d.getDate() - k);
      out.push(market(todayStr(dd)));
    }
    return out;
  }
  // touro famoso do dia (banco de sêmen): mesmo para todos no mesmo dia
  function famousBull(dateStr) {
    dateStr = dateStr || todayStr();
    const seed = hashStr('touro-famoso-' + dateStr);
    const r = rng(seed);
    const bi = Math.floor(r() * BREEDS.length);
    const b = BREEDS[bi];
    const NAMES = ['Imperador', 'Sansão', 'Golias', 'Faraó', 'Hércules', 'Zeus', 'Barão Vermelho', 'Rei Leão', 'Tornado', 'Netuno'];
    const name = NAMES[Math.floor(r() * NAMES.length)] + ' (' + b.name + ')';
    const g = window.Goals ? Goals.withSeed(seed, () => Genome.random(b.pool)) : Genome.random(b.pool);
    // touro famoso: bom tamanho e fertilidade
    for (let i = 1; i <= 10; i++) if (r() < 0.6) g['T' + i] = [1, 1];
    for (let i = 1; i <= 3; i++) g['F' + i] = [1, 1];
    const bull = { semen: true, famous: true, name, sex: 'M', calf: false, gen: 0, genome: g, purity: { [b.name]: 1 }, F: 0, seed: 1 + seed % 997 };
    bull.price = Math.round(price(bull, 1) * 0.25 / 5) * 5;
    return bull;
  }
  function founderCost(breedIdx, gameDay) {
    const b = BREEDS[breedIdx], mk = market();
    return Math.round((BASE[b.name] || 180) * (mk.breed[b.name] || 1) * dayNoise(gameDay || 1) / 5) * 5;
  }

  // ===== estado salvo
  function create() {
    return { coins: START_COINS, xp: 0, album: {}, orders: [], orderSeq: 1, ordersDay: 0, stats: { sold: 0, earned: 0, orders: 0, bought: 0, crosses: 0, sentPen: 0, dna: 0 } };
  }
  function normalize(e) {
    const d = create();
    if (!e || typeof e !== 'object') return d;
    const out = Object.assign(d, e);
    if (typeof out.coins !== 'number' || !isFinite(out.coins)) out.coins = START_COINS;
    if (typeof out.xp !== 'number') out.xp = 0;
    if (!out.album || typeof out.album !== 'object') out.album = {};
    if (!Array.isArray(out.orders)) out.orders = [];
    out.stats = Object.assign({ sold: 0, earned: 0, orders: 0, bought: 0, crosses: 0, sentPen: 0, dna: 0 }, out.stats || {});
    return out;
  }
  function level(xp) { return 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 40)); }
  function levelRange(lv) { return [40 * (lv - 1) * (lv - 1), 40 * lv * lv]; }
  function spend(e, n) { if (e.coins < n) return false; e.coins -= n; return true; }
  function earn(e, n) { e.coins += n; e.stats.earned += n; }
  function addXp(e, n) {
    if (FARM && FARM.village && FARM.village.projects.escola) n = Math.round(n * 1.2);
    const before = level(e.xp); e.xp += n; return level(e.xp) > before ? level(e.xp) : 0;
  }

  // ===== pedidos de compradores
  function makeOrder(e, gameDay, slot) {
    const r = rng(hashStr(`pedido-${todayStr()}-${gameDay}-${slot}-${e.orderSeq}`));
    const pick = arr => arr[Math.floor(r() * arr.length)];
    const o = { id: e.orderSeq++, name: pick(NAMES), day: gameDay, expires: gameDay + 2, want: {} };
    const w = o.want;
    if (r() < 0.6) w.sex = r() < 0.5 ? 'M' : 'F';
    if (r() < 0.45) w.breed = pick(BREEDS).name;
    const nTraits = r() < 0.55 ? 1 : 2;
    const pool = TRAITS.filter(t => !(t.key === 'ubere' && w.sex === 'M'));
    w.traits = [];
    while (w.traits.length < nTraits) {
      const t = pick(pool).key;
      if (w.traits.includes(t)) continue;
      if ((t === 'preta' && w.traits.includes('vermelha')) || (t === 'vermelha' && w.traits.includes('preta'))) continue;
      if ((t === 'mocho' && w.traits.includes('chifrudo')) || (t === 'chifrudo' && w.traits.includes('mocho'))) continue;
      w.traits.push(t);
    }
    if (t2(w, 'ubere')) w.sex = 'F';
    if (r() < 0.12) w.rarity = pick(RARITY.slice(0, 5)).key;
    if (w.rarity === 'gigante' || w.rarity === 'anao') w.traits = w.traits.slice(0, 1);
    if (!w.rarity && r() < 0.4) w.minH = Math.round((3.9 + r() * 0.6) * 10) / 10; // em unidades internas (÷3 = metros)
    let base = 260 + 90 * w.traits.length + (w.breed ? 60 : 0) + (w.minH ? 120 : 0) + (w.sex ? 20 : 0);
    if (w.rarity) base *= 4;
    o.reward = Math.round(base * (0.9 + r() * 0.5) / 10) * 10;
    o.xp = 25 + 10 * w.traits.length + (w.rarity ? 60 : 0);
    return o;
  }
  const t2 = (w, k) => w.traits.includes(k);
  function refreshOrders(e, gameDay) {
    e.orders = e.orders.filter(o => o.expires >= gameDay);
    let slot = 0;
    while (e.orders.length < 3) e.orders.push(makeOrder(e, gameDay, slot++));
    e.ordersDay = gameDay;
    return slot; // quantos pedidos novos chegaram
  }
  function orderText(o) {
    const w = o.want;
    let s = w.sex === 'M' ? 'um touro' : (w.sex === 'F' ? 'uma vaca' : 'um animal');
    if (w.breed) s += ' ' + w.breed + ' (≥50%)';
    const tr = w.traits.map(k => tLabel(k, w.sex));
    if (tr.length) s += ' ' + tr.join(' e ');
    if (w.minH) s += ` com ${(w.minH / 3).toFixed(2).replace('.', ',')} m ou mais`;
    if (w.rarity) s += ` — e ${RARITY.find(r => r.key === w.rarity).label.toUpperCase()}!`;
    return s;
  }
  function matches(o, a) {
    if (!a || a.calf) return false;
    const w = o.want;
    if (w.sex && a.sex !== w.sex) return false;
    if (w.breed && (a.purity[w.breed] || 0) < 0.5) return false;
    if (w.traits.some(k => !TRAIT[k].test(a))) return false;
    const { info } = Genome.phenotype(a);
    if (w.minH && info.adultHeight < w.minH) return false;
    if (w.rarity && !rarities(a, info).some(r => r.key === w.rarity)) return false;
    return true;
  }

  // ===== álbum de raridades
  const ALBUM = [];
  RARITY.forEach(r => ALBUM.push({ key: r.key, label: r.label, parts: [r.key], reward: 150 }));
  const R5 = RARITY.slice(0, 5);
  for (let i = 0; i < R5.length; i++) for (let j = i + 1; j < R5.length; j++) {
    if (R5[i].key === 'albino' && R5[j].key === 'melanico') continue; // melânico mascara albino
    ALBUM.push({ key: R5[i].key + '+' + R5[j].key, label: R5[i].label + ' + ' + R5[j].label, parts: [R5[i].key, R5[j].key], reward: 600 });
  }
  [['coracao', '💗 Marca de nascença: coração'], ['estrela', '⭐ Marca de Natal: estrela'], ['bandeirinha', '🎏 Marca junina: bandeirinha']].forEach(([k, l]) => ALBUM.push({ key: 'marca-' + k, label: l, parts: [], mark: k, reward: 300 }));
  ALBUM.push({ key: 'lendaria', label: '🏆 Vaca lendária (albino + 4 chifres + gigante, endogamia < 10%)', parts: ['albino', '4chifres', 'gigante'], reward: 5000, maxF: 0.1 });

  // registra no álbum as conquistas novas de um animal recém-nascido; devolve as entradas novas
  function checkAlbum(e, a, gameDay) {
    const { info } = Genome.phenotype(a);
    const has = new Set(rarities(a, info).map(r => r.key));
    const out = [];
    ALBUM.forEach(en => {
      if (e.album[en.key]) return;
      if (en.mark ? a.mark !== en.mark : !en.parts.every(k => has.has(k))) return;
      if (!en.mark && !en.parts.length) return;
      if (en.maxF !== undefined && info.F >= en.maxF) return;
      e.album[en.key] = { id: a.id, name: a.name, day: gameDay, snap: { sex: a.sex, calf: false, genome: a.genome, purity: a.purity, F: a.F, seed: a.seed } };
      earn(e, en.reward);
      out.push(en);
    });
    return out;
  }

  window.Economy = {
    START_COINS, COST, BASE, RARITY, TRAITS, TRAIT, ALBUM, tLabel,
    todayStr, market, price, founderCost, rarities,
    create, normalize, level, levelRange, spend, earn, addXp, setFarm, stars, marketHistory, famousBull,
    refreshOrders, orderText, matches, checkAlbum,
    _hashStr: hashStr, _rng: rng,
  };
})();
