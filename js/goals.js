// Goals: metas e conteúdo — missões (tutorial), exposição, raça composta, leilão, Barco raro, expedição,
// vila (NPCs e projetos do prefeito), laboratório, Genépedia, eventos de clima, Desafio semanal e código do animal.
// Só regras e dados; o jogo (cena) aplica os efeitos.
(function () {
  'use strict';
  const rnd = Math.random;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const H = s => Economy._hashStr(s);
  const R = s => Economy._rng(H(s));

  // ===== missões: as 5 primeiras ensinam o loop
  // st = { econ, farm, herd, level, has(objId) }
  const MISSIONS = [
    { id: 'm1', title: 'Compre um animal', desc: 'Vá ao ⛵ Barco da Feira no cais (sul) e compre um fundador.', check: st => st.econ.stats.bought >= 1, coins: 100, xp: 20 },
    { id: 'm2', title: 'Mande ao curral', desc: 'Abra a ficha de um animal e use 🚶 Mandar ao curral (ou o laço).', check: st => st.econ.stats.sentPen >= 1, coins: 100, xp: 20 },
    { id: 'm3', title: 'Faça uma cruza', desc: 'No curral (tecla C), escolha touro e vaca e aperte 💞 Cruzar. O parto vem em 1 dia.', check: st => st.econ.stats.crosses >= 1, coins: 150, xp: 25 },
    { id: 'm4', title: 'Venda um animal', desc: 'Na ficha, use 💰 Vender (reprodutor) ou 🥩 Vender para corte.', check: st => st.econ.stats.sold >= 1, coins: 150, xp: 25 },
    { id: 'm5', title: 'Cumpra um pedido', desc: 'Abra 💰 Mercado (P) → 📜 Pedidos e entregue um animal que atenda.', check: st => st.econ.stats.orders >= 1, coins: 300, xp: 40 },
    { id: 'm6', title: 'Monte a ordenha', desc: 'Construa uma 🥛 Sala de ordenha (B → Estruturas) e tenha uma vaca parida.', check: st => st.has('ordenha') && st.farm.stats.milk > 0, coins: 250, xp: 40 },
    { id: 'm7', title: 'Cuide do rebanho', desc: 'Vacine 5 animais (Vila → Veterinário ou ficha).', check: st => st.farm.stats.vacc >= 5, coins: 200, xp: 30 },
    { id: 'm8', title: 'Teste de DNA', desc: 'Faça 3 Testes de DNA para achar portadores escondidos.', check: st => st.econ.stats.dna >= 3, coins: 200, xp: 30 },
    { id: 'm9', title: 'Primeira raridade', desc: 'Faça nascer qualquer raridade ⭐ (veja o 📖 Álbum).', check: st => Object.keys(st.econ.album).length >= 1, coins: 400, xp: 60 },
    { id: 'm10', title: 'Fazenda nível 5', desc: 'Suba a fazenda até o nível 5 (XP por cruza, venda e pedido).', check: st => st.level >= 5, coins: 600, xp: 0 },
    { id: 'm11', title: 'Campeã', desc: 'Ganhe uma categoria da 🏆 Exposição de gado (a cada 28 dias).', check: st => st.farm.stats.shows >= 1, coins: 800, xp: 80 },
    { id: 'm12', title: 'Raça nova', desc: 'Registre uma raça composta (linhagem mestiça estável por 5 gerações).', check: st => st.farm.composites.length >= 1, coins: 1500, xp: 120 },
    { id: 'm13', title: 'A vaca lendária', desc: 'Produza albino + 4 chifres + gigante com endogamia abaixo de 10%.', check: st => !!st.econ.album.lendaria, coins: 0, xp: 300 },
  ];
  function currentMission(farm, st) {
    for (const m of MISSIONS) if (!farm.missions.done[m.id]) return m;
    return null;
  }
  // devolve missões concluídas agora (para dar recompensa)
  function checkMissions(farm, st) {
    const got = [];
    for (const m of MISSIONS) {
      if (farm.missions.done[m.id]) continue;
      if (m.check(st)) { farm.missions.done[m.id] = st.day || 1; got.push(m); }
      else break; // em ordem: uma por vez
    }
    return got;
  }

  // ===== níveis: o que cada nível libera
  const BREED_LEVEL = { Holandesa: 1, Angus: 1, Hereford: 1, Jersey: 1, Highland: 1, Nelore: 1, Dexter: 1, Gir: 2, 'Charolês': 2, Simental: 3, Brahman: 3, 'Belted Galloway': 4, 'Azul Belga': 4, Wagyu: 5, 'Texas Longhorn': 99, Watusi: 99 };
  const RARE_BREEDS = ['Texas Longhorn', 'Watusi'];
  function breedUnlocked(name, level) { return (BREED_LEVEL[name] || 1) <= level; }

  // ===== exposição de gado (a cada 28 dias)
  const SHOW_EVERY = 28;
  const SHOW_CATS = [
    { key: 'maior', label: 'Maior animal', score: (a, info) => info.adultHeight * 20, npc: r => 92 + r() * 14 },
    { key: 'padrao', label: 'Mais fiel ao padrão da raça', score: (a, info) => { const t = Genome.topBreeds(a.purity)[0]; return t[1] >= 0.9 ? 60 + t[1] * 30 + (1 - info.F) * 10 : 0; }, npc: r => 84 + r() * 14 },
    { key: 'ubere', label: 'Melhor úbere', score: (a, info) => a.sex === 'F' ? 50 + Genome.addScore(a.genome, 'U') * 40 + (a.body ?? 0.5) * 10 : 0, npc: r => 78 + r() * 18 },
  ];
  function showDue(day) { return day % SHOW_EVERY === 0; }
  function runShow(herd, day) {
    const r = R('expo-' + day);
    const adults = herd.animals.filter(a => !a.calf && !a.disease);
    return SHOW_CATS.map(cat => {
      let best = null, bs = -1;
      adults.forEach(a => {
        const info = Genome.phenotype(a).info;
        let s = cat.score(a, info);
        if (s <= 0) return;
        s += (a.bond || 0) * 1.5 + (a.role === 'exposicao' ? 4 : 0) + ((a.health ?? 100) - 100) * 0.1;
        if (s > bs) { bs = s; best = a; }
      });
      const npcs = [cat.npc(r), cat.npc(r), cat.npc(r)].sort((x, y) => y - x);
      let place = best ? 1 + npcs.filter(x => x > bs).length : 0;
      return { cat, animal: best, score: Math.round(bs), npcBest: Math.round(npcs[0]), place, prize: place === 1 ? 800 : (place === 2 ? 300 : (place === 3 ? 100 : 0)) };
    });
  }

  // ===== raça composta
  const l1 = (p, q) => { let d = 0; new Set([...Object.keys(p), ...Object.keys(q)]).forEach(k => { d += Math.abs((p[k] || 0) - (q[k] || 0)); }); return d / 2; };
  function compositeCheck(herd, a) {
    const top = Genome.topBreeds(a.purity);
    if (a.gen < 5) return { ok: false, msg: `Precisa de 5 gerações (esta é a geração ${a.gen}).` };
    if (top[0][1] >= 0.75) return { ok: false, msg: 'Precisa ser mestiça (nenhuma raça acima de 75%).' };
    const fam = herd.animals.filter(x => x.gen >= 4 && l1(x.purity, a.purity) <= 0.12);
    if (fam.length < 4) return { ok: false, msg: `Precisa de pelo menos 4 animais da geração 4+ com a mesma composição (tem ${fam.length}).` };
    return { ok: true, fam };
  }
  function registerComposite(farm, name, a) {
    name = String(name || '').trim().slice(0, 24);
    if (!name) return { ok: false, msg: 'Dê um nome à raça.' };
    if (farm.composites.some(c => c.name.toLowerCase() === name.toLowerCase()) || BREEDS.some(b => b.name.toLowerCase() === name.toLowerCase())) return { ok: false, msg: 'Esse nome já existe.' };
    farm.composites.push({ name, profile: Object.assign({}, a.purity), founder: a.id });
    return { ok: true, msg: `📜 Raça "${name}" registrada! Animais com essa composição levam o nome e valem +30%.` };
  }
  function compositeOf(farm, purity) {
    let best = null, bd = 0.15;
    (farm.composites || []).forEach(c => { const d = l1(c.profile, purity); if (d <= bd) { bd = d; best = c; } });
    return best;
  }

  // ===== leilão no cais (a cada 7 dias)
  function auctionDay(day) { return day % 7 === 0; }
  function makeLots(day, nLots) {
    const r = R('leilao-' + Economy.todayStr() + '-' + day);
    const lots = [];
    for (let i = 0; i < nLots; i++) {
      const bi = Math.floor(r() * BREEDS.length);
      lots.push({ id: i + 1, breed: bi, sex: r() < 0.5 ? 'M' : 'F', seed: Math.floor(r() * 1e9), npcMax: 0.85 + r() * 0.7, sold: false });
    }
    return lots;
  }
  // gera o animal do lote de forma determinística (mesma seed → mesmo genoma)
  function lotAnimal(lot) {
    return withSeed(lot.seed, () => ({ sex: lot.sex, calf: false, gen: 0, genome: Genome.random(BREEDS[lot.breed].pool), purity: { [BREEDS[lot.breed].name]: 1 }, seed: 1 + (lot.seed % 997), F: 0 }));
  }
  // venda em leilão: lances de NPCs em cima do preço de tabela
  function auctionResult(a, base, day) {
    const r = R('lance-' + a.id + '-' + day);
    const nRare = Economy.rarities(a).length;
    const f = 0.85 + r() * 0.45 + 0.3 * nRare + 0.05 * Life.history(a).length + (a.mark ? 0.5 : 0);
    const bids = [];
    let cur = Math.round(base * 0.6 / 10) * 10;
    const end = Math.round(base * f / 10) * 10;
    while (cur < end && bids.length < 12) { cur = Math.min(end, Math.round((cur * (1.08 + r() * 0.12)) / 10) * 10); bids.push(cur); }
    if (!bids.length) bids.push(end);
    return { final: bids[bids.length - 1], bids };
  }

  // ===== Barco raro (a cada 7 dias, no dia 3 da semana)
  function rareBoatDay(day) { return day % 7 === 3; }
  function rareBreedFor(day) { const r = R('raro-' + Economy.todayStr() + '-' + day); return RARE_BREEDS[Math.floor(r() * RARE_BREEDS.length)]; }

  // ===== expedição às ilhas vizinhas (precisa do projeto Ponte)
  const EXPEDITION_COST = 300;
  function expedition(island) {
    const w = Genome.WILD.find(x => x.island === island);
    if (!w) return null;
    const out = [];
    for (let i = 0; i < 2; i++) {
      const a = { sex: rnd() < 0.5 ? 'M' : 'F', calf: false, gen: 0, genome: Genome.random(w.pool), purity: { Selvagem: 1 }, F: 0, extra: { badges: ['Selvagem (' + island + ')'] } };
      if (rnd() < 0.3) a.extra.disease = rnd() < 0.5 ? 'verminose' : 'febre';
      out.push(a);
    }
    return out;
  }

  // ===== vila: NPCs com amizade e projetos do prefeito
  const NPCS = {
    vet: { name: 'Dra. Helena', role: 'Veterinária', icon: '👩‍⚕️' },
    gen: { name: 'Prof. Otávio', role: 'Geneticista', icon: '🧑‍🔬' },
    loja: { name: 'Seu Joaquim', role: 'Loja da vila', icon: '🧑‍🌾' },
    pref: { name: 'Prefeita Marta', role: 'Prefeitura', icon: '🎩' },
  };
  function friendLevel(pts) { return clamp(Math.floor((pts || 0) / 10), 0, 4); }
  function discount(farm, npc) { return 1 - 0.05 * friendLevel(farm.village[npc]); }
  const PROJECTS = [
    { id: 'ponte', name: '🌉 Consertar a ponte', cost: 2000, desc: 'Libera a ⛵ expedição às ilhas vizinhas (gado selvagem).' },
    { id: 'feira', name: '🎪 Feira maior', cost: 1500, desc: 'O leilão ganha 1 lote a mais e lances 10% maiores.' },
    { id: 'estrada', name: '🛣️ Estrada asfaltada', cost: 3000, desc: 'Leite e vendas rendem +5%.' },
    { id: 'escola', name: '🏫 Escola agrícola', cost: 2500, desc: '+20% de XP em tudo.' },
  ];
  const SHOP = [
    { id: 'racao', label: 'Ração (10 un.)', icon: '🌾', cost: 40, qty: 10, desc: 'Engorda mais e aumenta o leite. Vai no cocho.' },
    { id: 'feno', label: 'Feno (10 un.)', icon: '🟨', cost: 20, qty: 10, desc: 'Mantém o rebanho. Vai no cocho.' },
    { id: 'sal', label: 'Sal mineral (5 un.)', icon: '🧂', cost: 25, qty: 5, desc: 'Previne verminose. Precisa de cocho de sal.' },
    { id: 'petisco', label: 'Petisco (5 un.)', icon: '🍎', cost: 15, qty: 5, desc: 'Dá vínculo (1 por dia por animal).' },
    { id: 'remedio', label: 'Remédio', icon: '💊', cost: 40, qty: 1, desc: 'Cura uma doença.' },
    { id: 'vacina', label: 'Vacina', icon: '💉', cost: 20, qty: 1, desc: 'Protege 30 dias contra epidemia e reduz pneumonia.' },
  ];

  // ===== laboratório (árvore de pesquisa) — precisa do prédio Laboratório
  const LAB = [
    { id: 'dna', name: '🧪 DNA barato', cost: 600, desc: 'Teste de DNA cai de 🪙25 para 🪙10.' },
    { id: 'previsao', name: '🔮 Previsão detalhada', cost: 800, desc: 'A previsão de cruza mostra úbere, calma, chifre e marmoreio.' },
    { id: 'semen', name: '🧊 Banco de sêmen', cost: 700, desc: 'Botijão no celeiro: coletar, comprar e vender doses de sêmen.' },
    { id: 'portador', name: '👁 Ver portadores', cost: 1500, req: 'previsao', desc: 'A previsão e a ficha mostram recessivos escondidos sem precisar de teste.' },
    { id: 'embriao', name: '🧫 Transferência de embrião', cost: 2000, req: 'semen', desc: 'Uma vaca de elite gera até 3 bezerros usando barrigas de aluguel.' },
    { id: 'clone', name: '🧬 Clonagem', cost: 4000, req: 'embriao', desc: 'Clona um animal (🪙3000 cada).' },
  ];
  const CLONE_COST = 3000;

  // ===== Genépedia: genes começam desconhecidos
  function discoverDNA(farm, a) {
    const got = [];
    if (!farm.gene._add) { farm.gene._add = 1; got.push('genes aditivos (tamanho, úbere, calma…)'); }
    Genome.MEND.forEach(M => {
      if (farm.gene[M.id]) return;
      const p = a.genome[M.id]; if (!p) return;
      if (p[0] === M.a[1] || p[1] === M.a[1] || M.inc) { farm.gene[M.id] = 1; got.push(M.label); }
    });
    return got;
  }
  function discoverSeen(farm, a) {
    const got = [];
    const g = a.genome, c = (id, al) => Genome.count(g, id, al);
    const seen = { A: c('A', 'a') === 2, S: c('S', 's') === 2, Pt: c('Pt', 'pt') === 2, Lh: c('Lh', 'lh') === 2, Fh: c('Fh', 'fh') === 2, Dw: c('Dw', 'dw') === 2,
      Ml: c('Ml', 'Ml') > 0, P: c('P', 'P') > 0, H: c('H', 'H') > 0, E: true, Bt: c('Bt', 'Bt') > 0, Rn: c('Rn', 'Rn') > 0, Br: c('Br', 'Br') > 0, Gz: c('Gz', 'Gz') > 0,
      Mh: c('Mh', 'Mh') > 0, Dn: c('Dn', 'Dn') > 0, Mz: true, Ob: c('Ob', 'ob') === 2, Im: c('Im', 'im') === 2, Cf: c('Cf', 'cf') === 2 };
    Object.keys(seen).forEach(id => { if (seen[id] && !farm.gene[id]) { farm.gene[id] = 1; got.push(Genome.MENDI[id].label); } });
    return got;
  }
  const GENE_INFO = {
    E: 'Extensão (MC1R): alelo dominante E dá pelagem preta; ee é vermelha.',
    Dn: 'Diluição (tipo Charolês): cada cópia clareia a cor. Duas cópias deixam creme/branco.',
    S: 'Malhado: recessivo. ss dá manchas brancas grandes (Holandesa).',
    H: 'Cara branca (tipo Hereford): dominante.',
    Bt: 'Faixa branca na cintura (Belted Galloway): dominante.',
    Rn: 'Ruão: pelos brancos misturados. Dominância incompleta.',
    Br: 'Tigrado: listras escuras sobre o vermelho.',
    Pt: 'Pintinhas: recessivo, pontinhos claros na pelagem.',
    Mz: 'Focinho escuro: dominante sobre o focinho rosa.',
    Lh: 'Pelo longo (tipo Highland): recessivo.',
    A: 'Albinismo: recessivo e raro. Olho vermelho, sofre com o sol.',
    Ml: 'Melânico: dominante raro, escurece tudo e mascara padrões.',
    P: 'Mocho: dominante, sem chifre.',
    Fh: 'Quatro chifres: recessivo raro (visto em algumas linhagens Highland).',
    Mh: 'Musculatura dupla (miostatina, Azul Belga): duas cópias dão parto difícil.',
    Dw: 'Nanismo: recessivo. Animal pequeno, às vezes com problema nas pernas.',
    Gz: 'Cinza zebuíno (Brahman): dominante, deixa a pelagem cinza-prata.',
    Ob: 'Ossos frágeis: defeito recessivo oculto. Afetados têm saúde máxima 70.',
    Im: 'Imunidade fraca: defeito recessivo oculto. Afetados adoecem 3× mais.',
    Cf: 'Coração fraco: defeito recessivo oculto. Afetados têm crises.',
  };

  // ===== eventos de clima
  // planejados no início de cada dia (o jogo avisa antes)
  function planEvents(farm, day, season) {
    const r = rnd();
    const out = [];
    if (farm.events.stormDay < day && r < (season.i === 2 ? 0.12 : 0.05)) { farm.events.stormDay = day + 1; out.push({ msg: '⛈️ Previsão: tempestade amanhã! Ela pode derrubar cercas. Deixe os animais perto do celeiro.', kind: 'warn' }); }
    if (season.i === 3 && rnd() < 0.3) { farm.events.frostDay = day; out.push({ msg: '🥶 Geada hoje à noite: animais sem abrigo podem pegar pneumonia.', kind: 'warn' }); }
    return out;
  }

  // ===== Desafio semanal (mesma seed para todos na semana)
  function weekKey(d) {
    d = d ? new Date(d) : new Date();
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return t.getUTCFullYear() + '-S' + String(Math.ceil(((t - y0) / 86400000 + 1) / 7)).padStart(2, '0');
  }
  const CHALLENGES = [
    { key: 'albino', text: 'Produza um bezerro albino', days: 20, check: (st) => st.herd.animals.some(a => a.gen > 0 && Genome.phenotype(a).info.badges.includes('⭐ Albino')), tweak: f => { f[0].genome.A = ['A', 'a']; f[1].genome.A = ['a', 'A']; } },
    { key: 'gigante', text: 'Produza um animal com 1,55 m adulto', days: 25, check: (st) => st.herd.animals.some(a => a.gen > 0 && Genome.phenotype(a).info.adultHeight >= 4.65) },
    { key: 'rico', text: 'Junte 🪙5.000', days: 15, check: (st) => st.econ.coins >= 5000 },
    { key: 'quatro', text: 'Produza um animal de 4 chifres', days: 25, check: (st) => st.herd.animals.some(a => a.gen > 0 && Genome.phenotype(a).info.badges.includes('⭐ 4 chifres')), tweak: f => { f[0].genome.Fh = ['Fh', 'fh']; f[1].genome.Fh = ['fh', 'Fh']; f[0].genome.P = ['p', 'p']; f[1].genome.P = ['p', 'p']; } },
  ];
  function weeklyChallenge(wk) {
    wk = wk || weekKey();
    const r = R('desafio-' + wk);
    const ch = CHALLENGES[Math.floor(r() * CHALLENGES.length)];
    const founders = [];
    for (let i = 0; i < 4; i++) {
      const bi = Math.floor(r() * 6), sex = i % 2 ? 'F' : 'M', seed = Math.floor(r() * 1e9);
      founders.push(withSeed(seed, () => ({ sex, calf: false, gen: 0, genome: Genome.random(BREEDS[bi].pool), purity: { [BREEDS[bi].name]: 1 }, seed: 1 + seed % 997 })));
    }
    if (ch.tweak) ch.tweak(founders);
    return { wk, key: ch.key, text: ch.text, days: ch.days, founders };
  }
  function challengeDef(key) { return CHALLENGES.find(c => c.key === key); }
  function resultCode(ch, day) { return `VA-${ch.wk}-${ch.key}-D${day}-${(H(ch.wk + ch.key + day) % 46656).toString(36).toUpperCase()}`; }

  // Math.random com seed durante fn (gerar fundadores iguais para todo mundo)
  function withSeed(seed, fn) {
    const orig = Math.random, r = Economy._rng(seed >>> 0);
    Math.random = r;
    try { return fn(); } finally { Math.random = orig; }
  }

  // ===== código do animal (compartilhar uma cópia com um amigo, sem servidor)
  function encodeAnimal(a) {
    let g = '';
    Genome.ADD.forEach(L => { for (let i = 1; i <= L.n; i++) { const p = a.genome[L.id + i] || [0, 0]; g += p[0] + '' + p[1]; } });
    Genome.MEND.forEach(M => { const p = a.genome[M.id] || M.a; g += (p[0] === M.a[1] ? 1 : 0) + '' + (p[1] === M.a[1] ? 1 : 0); });
    const hs = ['up', 'fwd', 'lyre', 'down'];
    g += hs.indexOf(a.genome.Hs[0]) + '' + hs.indexOf(a.genome.Hs[1]);
    const obj = { v: 1, s: a.sex, g, p: a.purity, n: a.nick || '', sd: a.seed, t: a.trait || '' };
    const json = JSON.stringify(obj);
    const b64 = btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return 'VA1.' + b64 + '.' + (H(json) % 1296).toString(36);
  }
  function decodeAnimal(code) {
    try {
      const m = String(code).trim().match(/^VA1\.([A-Za-z0-9_-]+)\.([0-9a-z]+)$/);
      if (!m) return null;
      let b = m[1].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
      const json = decodeURIComponent(escape(atob(b)));
      if ((H(json) % 1296).toString(36) !== m[2]) return null;
      const o = JSON.parse(json);
      const g = {}; let k = 0; const s = o.g;
      Genome.ADD.forEach(L => { for (let i = 1; i <= L.n; i++) { g[L.id + i] = [Math.min(L.max || 1, +s[k]), Math.min(L.max || 1, +s[k + 1])]; k += 2; } });
      Genome.MEND.forEach(M => { g[M.id] = [M.a[+s[k]], M.a[+s[k + 1]]]; k += 2; });
      const hs = ['up', 'fwd', 'lyre', 'down'];
      g.Hs = [hs[+s[k]] || 'up', hs[+s[k + 1]] || 'up'];
      if (o.s !== 'M' && o.s !== 'F') return null;
      return { sex: o.s, calf: false, gen: 0, genome: g, purity: o.p || { Holandesa: 1 }, seed: o.sd || 5, F: 0, extra: { nick: o.n || undefined, trait: o.t || undefined, badges: ['Importada (código)'] } };
    } catch (e) { return null; }
  }

  window.Goals = {
    MISSIONS, currentMission, checkMissions, BREED_LEVEL, RARE_BREEDS, breedUnlocked,
    SHOW_EVERY, SHOW_CATS, showDue, runShow, compositeCheck, registerComposite, compositeOf,
    auctionDay, makeLots, lotAnimal, auctionResult, rareBoatDay, rareBreedFor, EXPEDITION_COST, expedition,
    NPCS, friendLevel, discount, PROJECTS, SHOP, LAB, CLONE_COST, discoverDNA, discoverSeen, GENE_INFO,
    planEvents, weekKey, weeklyChallenge, challengeDef, resultCode, withSeed, encodeAnimal, decodeAnimal,
  };
})();
