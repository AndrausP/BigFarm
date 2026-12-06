// Genome: genética diploide das vacas (port de ReplicatedStorage/VoxelLab/Genome.lua).
// Cada animal carrega 2 alelos por locus (1 do pai, 1 da mãe).
//   Loci ADITIVOS (poligênicos): alelo 0 (−) ou 1 (+); tamanho (T) pode mutar até 3.
//   Loci MENDELIANOS: [dominante, recessivo]; "inc" = dominância incompleta (cada cópia conta).
(function () {
  'use strict';

  const ADD = [
    { id: 'T', n: 10, label: 'Tamanho', max: 3 },
    { id: 'C', n: 4, label: 'Comprimento do corpo' },
    { id: 'L', n: 4, label: 'Comprimento das pernas' },
    { id: 'R', n: 4, label: 'Robustez' },
    { id: 'U', n: 3, label: 'Úbere' },
    { id: 'Sp', n: 3, label: 'Quantidade de manchas' },
    { id: 'Ss', n: 2, label: 'Tamanho das manchas' },
    { id: 'Hd', n: 2, label: 'Cabeça escura' },
    { id: 'Ci', n: 2, label: 'Intensidade da cor' },
    { id: 'Hl', n: 3, label: 'Comprimento do chifre' },
    { id: 'Hsp', n: 2, label: 'Abertura do chifre' },
    { id: 'Zb', n: 3, label: 'Zebuíno (corcova/orelha)' },
    { id: 'Ca', n: 4, label: 'Calma' },
    { id: 'Cu', n: 3, label: 'Curiosidade' },
    { id: 'Pg', n: 2, label: 'Preguiça' },
    { id: 'F', n: 3, label: 'Fertilidade' },
    { id: 'Rs', n: 3, label: 'Resistência a doenças', def: 0.5 },
    { id: 'Mb', n: 3, label: 'Marmoreio (carne)', def: 0.25 },
    { id: 'Ht', n: 2, label: 'Espessura do chifre', def: 0.3 },
  ];
  const MEND = [
    { id: 'E', a: ['E', 'e'], label: 'Cor base (preto/vermelho)' },
    { id: 'Dn', a: ['Dn', 'd'], label: 'Diluição', inc: true },
    { id: 'S', a: ['S', 's'], label: 'Malhado (recessivo)' },
    { id: 'H', a: ['H', 'h'], label: 'Cara branca' },
    { id: 'Bt', a: ['Bt', 'bt'], label: 'Faixa branca na cintura' },
    { id: 'Rn', a: ['Rn', 'rn'], label: 'Ruão', inc: true },
    { id: 'Br', a: ['Br', 'br'], label: 'Tigrado' },
    { id: 'Pt', a: ['Pt', 'pt'], label: 'Pintinhas (recessivo)' },
    { id: 'Mz', a: ['Mz', 'mz'], label: 'Focinho escuro' },
    { id: 'Lh', a: ['Lh', 'lh'], label: 'Pelo longo (recessivo)' },
    { id: 'A', a: ['A', 'a'], label: 'Albino (recessivo)', rare: true },
    { id: 'Ml', a: ['Ml', 'ml'], label: 'Melânico', rare: true },
    { id: 'P', a: ['P', 'p'], label: 'Mocho / sem chifre' },
    { id: 'Fh', a: ['Fh', 'fh'], label: 'Quatro chifres (recessivo)', rare: true },
    { id: 'Mh', a: ['Mh', 'mh'], label: 'Musculatura dupla', inc: true },
    { id: 'Dw', a: ['Dw', 'dw'], label: 'Anão (recessivo)', rare: true },
    { id: 'Gz', a: ['Gz', 'gz'], label: 'Cinza zebuíno' },
    { id: 'Ob', a: ['Ob', 'ob'], label: 'Ossos frágeis (recessivo)', defect: true },
    { id: 'Im', a: ['Im', 'im'], label: 'Imunidade fraca (recessivo)', defect: true },
    { id: 'Cf', a: ['Cf', 'cf'], label: 'Coração fraco (recessivo)', defect: true },
  ];
  const DEFECT_NAMES = { Ob: 'Ossos frágeis', Im: 'Imunidade fraca', Cf: 'Coração fraco' };
  const HORN_SHAPES = ['up', 'fwd', 'lyre', 'down']; // ordem de dominância
  const HS_LABEL = { up: 'para cima', fwd: 'para frente', lyre: 'lira', down: 'caído' };
  const ADDI = {}, MENDI = {};
  ADD.forEach(L => { ADDI[L.id] = L; });
  MEND.forEach(M => { MENDI[M.id] = M; });

  const MUT_T = 0.002, MUT_ADD = 0.003, MUT_MEND = 0.002;
  let MUT_BOOST = 1; // arco-íris: mutação ×3 no dia
  function setMutBoost(k) { MUT_BOOST = k || 1; }
  const MAX_HEIGHT = 16;

  const rnd = () => Math.random(); // chamada indireta: Goals.withSeed troca Math.random
  const rint = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function pickShape(w) {
    let tot = 0;
    HORN_SHAPES.forEach(s => { tot += (w[s] || 0); });
    let r = rnd() * tot;
    for (const s of HORN_SHAPES) { r -= (w[s] || 0); if (r <= 0) return s; }
    return 'up';
  }

  function random(pool) {
    const g = {};
    ADD.forEach(L => {
      const f = pool.add[L.id] ?? L.def ?? 0.5;
      for (let i = 1; i <= L.n; i++) g[L.id + i] = [rnd() < f ? 1 : 0, rnd() < f ? 1 : 0];
    });
    MEND.forEach(M => {
      const f = pool.mend[M.id] ?? 1;
      g[M.id] = [rnd() < f ? M.a[0] : M.a[1], rnd() < f ? M.a[0] : M.a[1]];
    });
    g.Hs = [pickShape(pool.hs), pickShape(pool.hs)];
    return g;
  }

  function gamete(g, mut) {
    const out = {};
    ADD.forEach(L => {
      for (let i = 1; i <= L.n; i++) {
        const k = L.id + i;
        let v = g[k][rint(0, 1)];
        if (L.max) {
          if (rnd() < MUT_T * MUT_BOOST) { v = clamp(v + (rnd() < 0.7 ? 1 : -1), 0, L.max); mut.n++; }
        } else if (rnd() < MUT_ADD * MUT_BOOST) { v = 1 - v; mut.n++; }
        out[k] = v;
      }
    });
    MEND.forEach(M => {
      let v = g[M.id][rint(0, 1)];
      if (rnd() < MUT_MEND * MUT_BOOST) { v = v === M.a[0] ? M.a[1] : M.a[0]; mut.n++; }
      out[M.id] = v;
    });
    let hs = g.Hs[rint(0, 1)];
    if (rnd() < MUT_MEND * MUT_BOOST) { hs = HORN_SHAPES[rint(0, HORN_SHAPES.length - 1)]; mut.n++; }
    out.Hs = hs;
    return out;
  }

  // meiose: 1 alelo sorteado de cada pai por locus (+ mutação)
  function cross(sireG, damG) {
    const mut = { n: 0 };
    const a = gamete(sireG, mut), b = gamete(damG, mut);
    const g = {};
    Object.keys(a).forEach(k => { g[k] = [a[k], b[k]]; });
    return { genome: g, muts: mut.n };
  }

  // parentesco (Wright) via pedigree ped[id] = {s, d, F}; ids maiores = mais novos
  function kinship(a, b, ped, memo, depth) {
    memo = memo || {}; depth = depth || 0;
    if (!a || !b || depth > 10) return 0;
    const k = a < b ? a + ':' + b : b + ':' + a;
    if (memo[k] !== undefined) return memo[k];
    let r;
    if (a === b) {
      const p = ped[a];
      r = 0.5 * (1 + (p ? p.F || 0 : 0));
    } else {
      const young = Math.max(a, b), old = Math.min(a, b);
      const p = ped[young];
      if (!p || (!p.s && !p.d)) r = 0;
      else r = 0.5 * (kinship(p.s, old, ped, memo, depth + 1) + kinship(p.d, old, ped, memo, depth + 1));
    }
    memo[k] = r;
    return r;
  }

  function mixPurity(a, b) {
    const p = {};
    Object.keys(a).forEach(k => { p[k] = (p[k] || 0) + a[k] * 0.5; });
    Object.keys(b).forEach(k => { p[k] = (p[k] || 0) + b[k] * 0.5; });
    return p;
  }
  function topBreeds(purity) {
    return Object.keys(purity).map(k => [k, purity[k]]).sort((x, y) => y[1] - x[1]);
  }

  // ===== leitura do genótipo
  // tolerante a loci faltando (genoma antigo antes de ensure): conta como ausente
  function count(g, id, allele) { const p = g[id]; if (!p) return 0; return (p[0] === allele ? 1 : 0) + (p[1] === allele ? 1 : 0); }
  function addRaw(g, id) {
    const L = ADDI[id]; let s = 0;
    for (let i = 1; i <= L.n; i++) { const p = g[id + i]; if (p) s += p[0] + p[1]; }
    return [s, 2 * L.n];
  }
  function addScore(g, id) { const r = addRaw(g, id); return r[0] / r[1]; }

  const mix = (a, b, t) => [Math.floor(a[0] + (b[0] - a[0]) * t), Math.floor(a[1] + (b[1] - a[1]) * t), Math.floor(a[2] + (b[2] - a[2]) * t)];
  const shade = (a, f) => [Math.floor(a[0] * f), Math.floor(a[1] * f), Math.floor(a[2] * f)];
  const BLACK = [30, 28, 28], WHITE = [238, 233, 226];
  const RED_LIGHT = [200, 112, 52], RED_DARK = [128, 50, 28];
  const PINK = [238, 152, 160];

  function hornShape(g) {
    for (const s of HORN_SHAPES) if (g.Hs[0] === s || g.Hs[1] === s) return s;
    return 'up';
  }

  // genótipo -> parâmetros visuais (G) + informações (info)
  function phenotype(an) {
    const g = an.genome;
    const S = id => addScore(g, id);
    const C = (id, al) => count(g, id, al);
    const male = an.sex === 'M', calf = an.calf;
    const albino = C('A', 'a') === 2;
    const melanic = C('Ml', 'Ml') > 0;
    const black = melanic || C('E', 'E') > 0;

    let pig = black ? BLACK.slice() : mix(RED_LIGHT, RED_DARK, S('Ci'));
    const dil = melanic ? 0 : C('Dn', 'Dn');
    if (dil === 1) pig = black ? [96, 80, 70] : mix(pig, [214, 170, 115], 0.7);
    else if (dil === 2) pig = black ? [210, 207, 200] : [236, 222, 192];
    const gray = C('Gz', 'Gz') > 0 && !melanic;
    if (gray) pig = black ? [150, 150, 146] : [214, 208, 196];
    if (albino) pig = [246, 242, 236];

    const piebald = C('S', 's') === 2 && !melanic;
    const G = {};
    G.piebald = piebald;
    G.baseColor = piebald ? WHITE.slice() : pig;
    G.spotColor = piebald ? pig : shade(pig, 0.84);
    G.stripeColor = shade(pig, 0.5);
    G.spotAmount = piebald ? (0.3 + 0.45 * S('Sp')) : 0.3;
    G.spotScale = piebald ? (6 + 6 * S('Ss')) : (3 + 5 * S('Ss'));
    G.headDark = piebald ? S('Hd') * 0.8 : S('Hd') * 0.3;
    G.blaze = piebald ? 1 : 0;
    const whiteFace = C('H', 'H') > 0 && !melanic;
    G.faceWhite = whiteFace ? 1 : 0;
    G.bellyWhite = whiteFace ? 0.5 : (piebald ? 0.2 : 0);
    G.socks = whiteFace ? 0.6 : (piebald ? 0.5 : 0);
    G.belt = (C('Bt', 'Bt') > 0 && !melanic) ? 1 : 0;
    G.roan = melanic ? 0 : C('Rn', 'Rn') * 0.28;
    G.brindle = (C('Br', 'Br') > 0 && !black) ? 1 : 0;
    G.speckle = (C('Pt', 'pt') === 2 && !melanic) ? 1 : 0;
    G.muzzleColor = albino ? PINK.slice() : (C('Mz', 'Mz') > 0 ? [55, 45, 42] : PINK.slice());
    const z = S('Zb');
    G.hornColor = albino ? [240, 228, 210] : (z > 0.5 ? [72, 66, 60] : [226, 208, 170]);
    G.eyeColor = albino ? [200, 70, 90] : [12, 12, 16];

    const polled = C('P', 'P') > 0;
    G.hornThick = S('Ht');
    G.hornLen = polled ? 0 : (0.2 + 0.8 * S('Hl')) * (1 + 0.4 * G.hornThick * S('Hl'));
    G.hornSpread = S('Hsp');
    G.hornShape = hornShape(g);
    G.fourHorns = (!polled && C('Fh', 'fh') === 2) ? 1 : 0;

    G.hump = Math.max(0, (z - 0.2) / 0.8);
    G.dewlap = 0.1 + 0.9 * z;
    G.earDroop = z;
    G.earSize = 0.95 + 0.55 * z;
    G.shaggy = C('Lh', 'lh') === 2 ? 0.3 : 0;
    G.muscle = C('Mh', 'Mh') * 0.5;

    G.bodyLen = 0.85 + 0.3 * S('C');
    G.legLen = 0.78 + 0.45 * S('L');
    G.bulk = 0.85 + 0.3 * S('R') + 0.12 * G.muscle;
    const tRaw = addRaw(g, 'T')[0];
    let height = 3.45 + 1.35 * (tRaw / 20);
    const F = an.F || 0;
    height *= (1 - 0.25 * F);
    let maxP = 0;
    Object.values(an.purity || {}).forEach(v => { maxP = Math.max(maxP, v); });
    const vigor = 0.06 * clamp((1 - maxP) * 2, 0, 1);
    height *= (1 + vigor);
    if (male) { height *= 1.12; G.bulk += 0.08; G.dewlap = Math.min(1, G.dewlap + 0.15); G.hornLen *= 1.2; }
    const dwarf = C('Dw', 'dw') === 2;
    if (dwarf) { height *= 0.6; G.legLen *= 0.8; }
    height *= 1 + ((an.env && an.env.sz) || 0); // manejo: bezerro bem/mal alimentado (±5%)
    height = Math.min(height, MAX_HEIGHT);
    G.udder = male ? 0 : (0.2 + 0.8 * S('U'));
    G.male = male;
    const adultHeight = height;
    if (calf) {
      height *= 0.5; G.bodyLen *= 0.85; G.bulk *= 0.85; G.legLen *= 1.12;
      G.hornLen = Math.min(G.hornLen * 0.25, 0.12); G.fourHorns = 0; G.udder = 0;
      G.hump *= 0.4; G.dewlap *= 0.5;
    }
    G.calf = !!calf;
    G.bodyLen = clamp(G.bodyLen, 0.8, 1.2);
    G.legLen = clamp(G.legLen, 0.7, 1.35);
    G.bulk = clamp(G.bulk, 0.8, 1.4);
    G.height = height;
    G.seed = an.seed || 1;

    const env = an.env || { ca: 0.5, cu: 0.5, pg: 0.5 };
    const info = {
      height, adultHeight,
      temper: {
        calm: clamp(S('Ca') * 0.8 + env.ca * 0.2, 0, 1),
        curious: clamp(S('Cu') * 0.8 + env.cu * 0.2, 0, 1),
        lazy: clamp(S('Pg') * 0.8 + env.pg * 0.2, 0, 1),
      },
      fert: S('F') * (1 - F), vigor, F, tMut: 0, badges: [],
      resist: S('Rs'), marbling: S('Mb'), gray,
      defects: ['Ob', 'Im', 'Cf'].filter(id => g[id] && C(id, id.toLowerCase()) === 2).map(id => DEFECT_NAMES[id]),
    };
    for (let i = 1; i <= 10; i++) { const p = g['T' + i]; info.tMut += Math.max(0, p[0] - 1) + Math.max(0, p[1] - 1); }
    const b = info.badges;
    if (albino) b.push('⭐ Albino');
    if (melanic) b.push('⭐ Melânico');
    if (dwarf) b.push('⭐ Anão');
    if (C('Fh', 'fh') === 2 && !polled) b.push('⭐ 4 chifres');
    if (adultHeight >= 12) b.push('⭐ Gigante');
    if (G.muscle >= 1) b.push('💪 Musculatura dupla');
    if (info.tMut > 0) b.push('🧬 Mutação de tamanho ×' + info.tMut);
    info.defects.forEach(d => b.push('⚠ ' + d));
    return { G, info };
  }

  // ===== texto do painel de genes (HTML)
  function bar(s, n) {
    const full = Math.min(12, Math.floor(s / n * 12 + 0.5));
    return '■'.repeat(full) + '□'.repeat(Math.max(0, 12 - full));
  }
  const MEND_SHOW = {
    E: c => c('E', 'E') > 0 ? 'preta' : 'vermelha',
    Dn: c => { const n = c('Dn', 'Dn'); return n === 0 ? 'normal' : (n === 1 ? 'clara' : 'muito clara'); },
    S: c => c('S', 's') === 2 ? 'malhada' : 'sólida',
    H: c => c('H', 'H') > 0 ? 'sim' : 'não',
    Bt: c => c('Bt', 'Bt') > 0 ? 'sim' : 'não',
    Rn: c => { const n = c('Rn', 'Rn'); return n === 0 ? 'não' : (n === 1 ? 'leve' : 'forte'); },
    Br: c => c('Br', 'Br') > 0 ? 'sim (se vermelha)' : 'não',
    Pt: c => c('Pt', 'pt') === 2 ? 'sim' : 'não',
    Mz: c => c('Mz', 'Mz') > 0 ? 'escuro' : 'rosa',
    Lh: c => c('Lh', 'lh') === 2 ? 'longo' : 'curto',
    A: c => c('A', 'a') === 2 ? 'ALBINA' : 'normal',
    Ml: c => c('Ml', 'Ml') > 0 ? 'MELÂNICA' : 'normal',
    P: c => c('P', 'P') > 0 ? 'sem chifre' : 'com chifre',
    Fh: c => c('Fh', 'fh') === 2 ? '4 chifres' : '2 chifres',
    Mh: c => { const n = c('Mh', 'Mh'); return n === 0 ? 'normal' : (n === 1 ? 'forte' : 'dupla'); },
    Dw: c => c('Dw', 'dw') === 2 ? 'ANÃ' : 'normal',
    Gz: c => c('Gz', 'Gz') > 0 ? 'cinza' : 'não',
    Ob: c => c('Ob', 'ob') === 2 ? 'AFETADO' : 'normal',
    Im: c => c('Im', 'im') === 2 ? 'AFETADO' : 'normal',
    Cf: c => c('Cf', 'cf') === 2 ? 'AFETADO' : 'normal',
  };
  const P = (s, n) => s + ' '.repeat(Math.max(1, n - [...s].length));
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  // mode = 'lab' (genoma completo) | 'jogo' (só o visível; recessivos escondidos até teste de DNA)
  // known(id) opcional: Genépedia — gene ainda não descoberto aparece como "Gene ??" no modo Jogo
  function describe(an, mode, ranges, knownGene) {
    const g = an.genome;
    const { info } = phenotype(an);
    const c = (id, al) => count(g, id, al);
    const lines = [];
    const add = s => lines.push(s);
    const tested = an.dna || mode === 'lab';

    add('<b>CORPO</b>');
    const tr = addRaw(g, 'T')[0];
    const rg = ranges && ranges(an);
    const m = v => (v / 3).toFixed(2) + ' m';
    const rtxt = rg ? ` (faixa da raça: ${m(rg[0])}–${m(rg[1])})` : '';
    if (mode === 'lab') add(esc(P('Tamanho', 26)) + `${bar(Math.min(tr, 20), 20)} ${tr}/20${info.tMut > 0 ? ' +' + info.tMut + ' mut' : ''} → ${m(info.adultHeight)}${rtxt}`);
    else add(esc(P('Tamanho', 26)) + `${m(info.adultHeight)} adulto${rtxt}`);
    ['C', 'L', 'R', 'U', 'Sp', 'Ss', 'Hd', 'Ci', 'Hl', 'Hsp', 'Ht', 'Zb', 'Mb', 'Rs'].forEach(id => {
      const [s, n] = addRaw(g, id);
      const L = ADDI[id];
      if (mode === 'lab') add(esc(P(L.label, 26)) + `${bar(s, n)} ${s}/${n}`);
      else { const f = s / n; add(esc(P(L.label, 26)) + (f < 0.34 ? 'baixo' : (f < 0.67 ? 'médio' : 'alto'))); }
    });

    add('');
    add('<b>COR, PELAGEM E FORMA</b>');
    MEND.forEach(M => {
      const p = g[M.id];
      const shown = MEND_SHOW[M.id](c);
      const het = p[0] !== p[1];
      let geno;
      if (tested) {
        geno = (p[0] === M.a[1] && p[1] === M.a[0]) ? (p[1] + '/' + p[0]) : (p[0] + '/' + p[1]);
        if (het && !M.inc) geno += '  (portador de ' + M.a[1] + ')';
      } else {
        const domShown = c(M.id, M.a[0]) > 0;
        geno = (domShown && !M.inc) ? '??' : (p[0] + '/' + p[1]);
      }
      const lab = (mode !== 'lab' && knownGene && !knownGene(M.id)) ? 'Gene ?? (desconhecido)' : M.label;
      add(esc(P(lab, 30) + P(shown, 13) + geno));
    });
    const hsTxt = tested ? (g.Hs[0] + '/' + g.Hs[1]) : '??';
    add(esc(P('Formato do chifre', 30) + P(HS_LABEL[hornShape(g)], 13) + hsTxt));

    add('');
    add('<b>PERSONALIDADE E FERTILIDADE</b>');
    const t = info.temper;
    const pct = v => Math.floor(v * 100 + 0.5) + '%';
    add(`Calma ${pct(t.calm)} · Curiosidade ${pct(t.curious)} · Preguiça ${pct(t.lazy)}`);
    add(`Fertilidade ${pct(info.fert)}${info.F > 0 ? '  (reduzida pela endogamia)' : ''}`);
    if (mode === 'lab') {
      ['Ca', 'Cu', 'Pg', 'F'].forEach(id => {
        const [s, n] = addRaw(g, id);
        add(esc(P(ADDI[id].label, 26)) + `${bar(s, n)} ${s}/${n}`);
      });
    }
    if (!tested) { add(''); add('<i>?? = gene recessivo escondido. Faça o Teste de DNA para revelar.</i>'); }
    return lines.join('\n');
  }

  // ===== pools das raças (port de BreedPools.lua)
  const COMMON = { A: 0.99, Ml: 0, Fh: 0.985, Dw: 0.99, Bt: 0, Rn: 0, Br: 0, Pt: 1, Mh: 0, H: 0, Gz: 0, Ob: 0.97, Im: 0.975, Cf: 0.98 };
  const mend = t => Object.assign({}, COMMON, t);
  const BREEDS = [
    { name: 'Holandesa', pool: {
      add: { T: 0.55, C: 0.5, L: 0.5, R: 0.45, U: 0.9, Sp: 0.45, Ss: 0.55, Hd: 0.8, Ci: 0.5, Hl: 0.35, Hsp: 0.1, Zb: 0, Ca: 0.6, Cu: 0.5, Pg: 0.4, F: 0.6 },
      mend: mend({ E: 1, Dn: 0, S: 0, Mz: 0, Lh: 1, P: 0.02, Rn: 0.03, Pt: 0.97 }),
      hs: { fwd: 0.7, up: 0.3 } } },
    { name: 'Angus', pool: {
      add: { T: 0.45, C: 0.5, L: 0.3, R: 0.7, U: 0.35, Sp: 0.1, Ss: 0.5, Hd: 0, Ci: 0.5, Hl: 0.3, Hsp: 0.2, Zb: 0, Ca: 0.55, Cu: 0.4, Pg: 0.5, F: 0.65 },
      mend: mend({ E: 0.9, Dn: 0, S: 1, Mz: 1, Lh: 1, P: 0.92, Bt: 0.04, Mh: 0.03 }),
      hs: { up: 0.5, fwd: 0.5 } } },
    { name: 'Hereford', pool: {
      add: { T: 0.5, C: 0.55, L: 0.3, R: 0.7, U: 0.35, Sp: 0.1, Ss: 0.5, Hd: 0, Ci: 0.6, Hl: 0.3, Hsp: 0.6, Zb: 0, Ca: 0.65, Cu: 0.4, Pg: 0.55, F: 0.6 },
      mend: mend({ E: 0, Dn: 0, S: 1, H: 1, Mz: 0, Lh: 1, P: 0.15, Rn: 0.06 }),
      hs: { down: 0.7, fwd: 0.3 } } },
    { name: 'Jersey', pool: {
      add: { T: 0.25, C: 0.4, L: 0.45, R: 0.3, U: 0.9, Sp: 0.1, Ss: 0.6, Hd: 0.4, Ci: 0.2, Hl: 0.25, Hsp: 0.2, Zb: 0, Ca: 0.4, Cu: 0.65, Pg: 0.3, F: 0.7 },
      mend: mend({ E: 0, Dn: 0.5, S: 1, Mz: 1, Lh: 1, P: 0.05, Br: 0.1, Pt: 0.93 }),
      hs: { up: 0.6, lyre: 0.4 } } },
    { name: 'Highland', pool: {
      add: { T: 0.3, C: 0.45, L: 0.2, R: 0.6, U: 0.3, Sp: 0.1, Ss: 0.2, Hd: 0, Ci: 0.3, Hl: 0.95, Hsp: 0.95, Zb: 0, Ca: 0.7, Cu: 0.5, Pg: 0.5, F: 0.6 },
      mend: mend({ E: 0.1, Dn: 0.15, S: 1, Mz: 1, Lh: 0, P: 0, Br: 0.05, Fh: 0.96 }),
      hs: { up: 1 } } },
    { name: 'Nelore', pool: {
      add: { T: 0.7, C: 0.6, L: 0.75, R: 0.3, U: 0.3, Sp: 0.1, Ss: 0.5, Hd: 0.2, Ci: 0.5, Hl: 0.2, Hsp: 0, Zb: 1, Ca: 0.35, Cu: 0.5, Pg: 0.4, F: 0.55 },
      mend: mend({ E: 1, Dn: 1, S: 1, Mz: 1, Lh: 1, P: 0.02 }),
      hs: { up: 1 } } },
    // ---- raças novas (liberadas por nível da fazenda ou pelo Barco raro)
    { name: 'Dexter', pool: {
      add: { T: 0.12, C: 0.4, L: 0.15, R: 0.6, U: 0.55, Sp: 0.1, Ss: 0.5, Hd: 0, Ci: 0.5, Hl: 0.3, Hsp: 0.3, Zb: 0, Ca: 0.8, Cu: 0.5, Pg: 0.5, F: 0.65 },
      mend: mend({ E: 0.6, Dn: 0, S: 1, Mz: 1, Lh: 1, P: 0.3 }),
      hs: { up: 0.6, fwd: 0.4 } } },
    { name: 'Gir', pool: {
      add: { T: 0.5, C: 0.5, L: 0.55, R: 0.35, U: 0.75, Sp: 0.3, Ss: 0.3, Hd: 0.2, Ci: 0.7, Hl: 0.45, Hsp: 0.3, Zb: 0.9, Ca: 0.85, Cu: 0.4, Pg: 0.5, F: 0.55 },
      mend: mend({ E: 0, Dn: 0, S: 1, Mz: 1, Lh: 1, P: 0, Pt: 0.45 }),
      hs: { down: 1 } } },
    { name: 'Charolês', pool: {
      add: { T: 0.75, C: 0.65, L: 0.5, R: 0.8, U: 0.35, Sp: 0.1, Ss: 0.5, Hd: 0, Ci: 0.3, Hl: 0.3, Hsp: 0.3, Zb: 0, Ca: 0.5, Cu: 0.45, Pg: 0.5, F: 0.55 },
      mend: mend({ E: 0.3, Dn: 1, S: 1, Mz: 0, Lh: 1, P: 0.4, Mh: 0.15 }),
      hs: { up: 0.5, fwd: 0.5 } } },
    { name: 'Simental', pool: {
      add: { T: 0.7, C: 0.6, L: 0.5, R: 0.7, U: 0.65, Sp: 0.4, Ss: 0.6, Hd: 0, Ci: 0.4, Hl: 0.3, Hsp: 0.3, Zb: 0, Ca: 0.55, Cu: 0.5, Pg: 0.5, F: 0.6 },
      mend: mend({ E: 0.1, Dn: 0.35, S: 0.5, H: 1, Mz: 0, Lh: 1, P: 0.3 }),
      hs: { up: 0.5, fwd: 0.5 } } },
    { name: 'Brahman', pool: {
      add: { T: 0.7, C: 0.6, L: 0.8, R: 0.45, U: 0.3, Sp: 0.1, Ss: 0.5, Hd: 0.5, Ci: 0.5, Hl: 0.3, Hsp: 0.1, Zb: 1, Ca: 0.45, Cu: 0.5, Pg: 0.45, F: 0.55, Rs: 0.75 },
      mend: mend({ E: 0.9, Gz: 1, Dn: 0, S: 1, Mz: 1, Lh: 1, P: 0.05 }),
      hs: { up: 1 } } },
    { name: 'Belted Galloway', pool: {
      add: { T: 0.35, C: 0.45, L: 0.25, R: 0.7, U: 0.3, Sp: 0.1, Ss: 0.5, Hd: 0, Ci: 0.5, Hl: 0.2, Hsp: 0.2, Zb: 0, Ca: 0.65, Cu: 0.45, Pg: 0.5, F: 0.6, Rs: 0.65 },
      mend: mend({ E: 0.9, Bt: 0.97, Dn: 0.1, S: 1, Mz: 1, Lh: 0, P: 1 }),
      hs: { up: 1 } } },
    { name: 'Azul Belga', pool: {
      add: { T: 0.55, C: 0.6, L: 0.4, R: 0.8, U: 0.35, Sp: 0.3, Ss: 0.6, Hd: 0.2, Ci: 0.5, Hl: 0.25, Hsp: 0.2, Zb: 0, Ca: 0.7, Cu: 0.5, Pg: 0.55, F: 0.5 },
      mend: mend({ E: 0.8, Rn: 0.6, Mh: 0.92, S: 0.4, Dn: 0, Mz: 0, Lh: 1, P: 0.3 }),
      hs: { fwd: 1 } } },
    { name: 'Wagyu', pool: {
      add: { T: 0.45, C: 0.5, L: 0.4, R: 0.55, U: 0.35, Sp: 0.1, Ss: 0.5, Hd: 0, Ci: 0.5, Hl: 0.3, Hsp: 0.3, Zb: 0, Ca: 0.8, Cu: 0.45, Pg: 0.55, F: 0.55, Mb: 0.92 },
      mend: mend({ E: 1, Dn: 0, S: 1, Mz: 1, Lh: 1, P: 0.02 }),
      hs: { up: 0.5, fwd: 0.5 } } },
    { name: 'Texas Longhorn', pool: {
      add: { T: 0.6, C: 0.6, L: 0.7, R: 0.4, U: 0.3, Sp: 0.6, Ss: 0.7, Hd: 0.3, Ci: 0.6, Hl: 1, Hsp: 1, Ht: 0.6, Zb: 0.1, Ca: 0.45, Cu: 0.55, Pg: 0.4, F: 0.65, Rs: 0.7 },
      mend: mend({ E: 0.5, Dn: 0.2, S: 0.5, H: 0.25, Mz: 0.5, Lh: 1, P: 0, Br: 0.3, Pt: 0.6, Rn: 0.25 }),
      hs: { up: 0.4, lyre: 0.6 } } },
    { name: 'Watusi', pool: {
      add: { T: 0.6, C: 0.55, L: 0.7, R: 0.35, U: 0.3, Sp: 0.3, Ss: 0.6, Hd: 0.1, Ci: 0.7, Hl: 1, Hsp: 0.8, Ht: 1, Zb: 0.6, Ca: 0.5, Cu: 0.5, Pg: 0.5, F: 0.5, Rs: 0.6 },
      mend: mend({ E: 0.05, Dn: 0, S: 0.7, Mz: 1, Lh: 1, P: 0 }),
      hs: { lyre: 1 } } },
  ];
  // gado selvagem das ilhas vizinhas (expedição): pools com mais alelos raros
  const WILD = [
    { name: 'Selvagem', island: 'Ilha Fria', pool: {
      add: { T: 0.4, R: 0.7, U: 0.25, Hl: 0.8, Hsp: 0.8, Zb: 0, Ca: 0.3, Cu: 0.4, F: 0.6, Rs: 0.8 },
      mend: mend({ E: 0.5, Dn: 0.3, S: 1, Mz: 1, Lh: 0.1, P: 0.05, Fh: 0.8, A: 0.93, Im: 0.9 }), hs: { up: 0.7, lyre: 0.3 } } },
    { name: 'Selvagem', island: 'Ilha Tropical', pool: {
      add: { T: 0.55, L: 0.7, R: 0.4, U: 0.3, Zb: 0.8, Ca: 0.3, Cu: 0.5, F: 0.6, Rs: 0.75 },
      mend: mend({ E: 0.4, Ml: 0.12, Dn: 0, S: 0.8, Mz: 1, Lh: 1, P: 0, Pt: 0.4, Dw: 0.9, Ob: 0.9 }), hs: { up: 0.5, down: 0.5 } } },
    { name: 'Selvagem', island: 'Ilha Montanhosa', pool: {
      add: { T: 0.65, R: 0.6, U: 0.25, Hl: 0.95, Hsp: 0.95, Ht: 0.8, Zb: 0.1, Ca: 0.25, Cu: 0.35, F: 0.55, Rs: 0.7 },
      mend: mend({ E: 0.6, Ml: 0.05, Dn: 0.15, S: 1, Br: 0.3, Mz: 1, Lh: 0.5, P: 0, Fh: 0.88, Cf: 0.9 }), hs: { up: 0.4, lyre: 0.6 } } },
  ];
  const BREED_INFO = {
    Holandesa: 'Dos Países Baixos (Frísia). A maior produtora de leite do mundo; preta e branca, às vezes vermelha e branca.',
    Angus: 'Da Escócia (Aberdeen). Mocha e quase sempre preta; famosa pela carne marmorizada.',
    Hereford: 'Da Inglaterra (Herefordshire). Vermelha de cara branca, rústica e de carne.',
    Jersey: 'Da Ilha de Jersey, no Canal da Mancha. Pequena, curiosa, de leite muito gordo.',
    Highland: 'Das Terras Altas da Escócia. Pelo longo, chifres compridos e resistência ao frio.',
    Nelore: 'Zebuína de origem indiana (Ongole). É a base do gado de corte do Brasil; branca, de corcova e orelha caída.',
    Dexter: 'Da Irlanda. Uma das menores raças do mundo, calma e de dupla aptidão.',
    Gir: 'Zebuína da Índia (Gujarat), de orelha longa e chifre caído. Muito usada no Brasil para leite (base do Girolando).',
    'Charolês': 'Da França (Charolles). Grande, branca ou creme, muito musculosa.',
    Simental: 'Da Suíça (vale do Simme). Vermelha ou amarela de cara branca, boa de leite e de carne.',
    Brahman: 'Formada nos EUA com zebuínos indianos. Cinza, de corcova grande, tolera muito calor.',
    'Belted Galloway': 'Da Escócia (Galloway). Faixa branca na cintura, mocha, pelo duplo para o frio.',
    'Azul Belga': 'Da Bélgica. Musculatura dupla (gene da miostatina) e pelagem ruã azulada.',
    Wagyu: 'Do Japão. Carne extremamente marmorizada (a de Kobe é Wagyu).',
    'Texas Longhorn': 'Dos EUA, descendente do gado ibérico. Chifres que podem passar de 2 m de ponta a ponta.',
    Watusi: 'Gado Ankole da África central e oriental. Chifres enormes e grossos, que ajudam a perder calor.',
    Selvagem: 'Gado asselvajado das ilhas vizinhas. Pool genético cheio de alelos raros — e às vezes doenças.',
  };

  // completa loci que faltam (save antigo, sêmen, código de animal) sorteando do pool da raça principal
  function ensure(an) {
    const g = an.genome; if (!g) return false;
    const top = topBreeds(an.purity || {});
    const b = (top[0] && (BREEDS.find(x => x.name === top[0][0]) || WILD.find(x => x.name === top[0][0]))) || BREEDS[0];
    const pool = b.pool;
    let changed = false;
    ADD.forEach(L => {
      const f = pool.add[L.id] ?? L.def ?? 0.5;
      for (let i = 1; i <= L.n; i++) if (!Array.isArray(g[L.id + i])) { g[L.id + i] = [rnd() < f ? 1 : 0, rnd() < f ? 1 : 0]; changed = true; }
    });
    MEND.forEach(M => {
      if (Array.isArray(g[M.id])) return;
      const f = pool.mend[M.id] ?? 1;
      g[M.id] = [rnd() < f ? M.a[0] : M.a[1], rnd() < f ? M.a[0] : M.a[1]]; changed = true;
    });
    if (!Array.isArray(g.Hs)) { g.Hs = [pickShape(pool.hs), pickShape(pool.hs)]; changed = true; }
    return changed;
  }

  // faixa natural de altura adulta da raça (média ± 2 dp do T aditivo)
  function breedRange(an) {
    const top = topBreeds(an.purity || {});
    if (!top.length || top[0][1] < 0.75) return null;
    const b = BREEDS.find(x => x.name === top[0][0]);
    if (!b) return null;
    if (b.pool.add.T === undefined) return null;
    const f = b.pool.add.T, n = 20;
    const mean = n * f, sd = Math.sqrt(n * f * (1 - f));
    let lo = 3.45 + 1.35 * Math.max(0, mean - 2 * sd) / 20, hi = 3.45 + 1.35 * Math.min(20, mean + 2 * sd) / 20;
    if (an.sex === 'M') { lo *= 1.12; hi *= 1.12; }
    return [lo, hi];
  }

  // ===== previsão de cruza (quadro de Punnett nos mendelianos + média/faixa no tamanho)
  // known(an) = true se o genótipo completo é conhecido (Teste de DNA ou modo Lab).
  // Sem DNA, quem mostra o fenótipo dominante pode esconder um recessivo: a chance vira faixa [lo, hi].
  const PRED_TRAITS = [
    { label: '⭐ Albino', loci: ['A'], f: r => r('A', 0) * r('A', 1) },
    { label: '⭐ Melânico', loci: ['Ml'], f: r => 1 - r('Ml', 0) * r('Ml', 1) },
    { label: '⭐ Anão', loci: ['Dw'], f: r => r('Dw', 0) * r('Dw', 1) },
    { label: '⭐ 4 chifres', loci: ['Fh', 'P'], f: r => r('Fh', 0) * r('Fh', 1) * r('P', 0) * r('P', 1) },
    { label: '💪 Musculatura dupla', loci: ['Mh'], f: r => (1 - r('Mh', 0)) * (1 - r('Mh', 1)) },
    { label: 'Sem chifre (mocho)', loci: ['P'], f: r => 1 - r('P', 0) * r('P', 1) },
    { label: 'Malhada', loci: ['S', 'Ml'], f: r => r('S', 0) * r('S', 1) * r('Ml', 0) * r('Ml', 1) },
    { label: 'Preta', loci: ['E', 'Ml'], f: r => 1 - r('E', 0) * r('E', 1) * r('Ml', 0) * r('Ml', 1) },
    { label: 'Cara branca', loci: ['H', 'Ml'], f: r => (1 - r('H', 0) * r('H', 1)) * r('Ml', 0) * r('Ml', 1) },
    { label: 'Pelo longo', loci: ['Lh'], f: r => r('Lh', 0) * r('Lh', 1) },
    { label: 'Pintinhas', loci: ['Pt', 'Ml'], f: r => r('Pt', 0) * r('Pt', 1) * r('Ml', 0) * r('Ml', 1) },
    { label: 'Cinza', loci: ['Gz', 'Ml'], f: r => (1 - r('Gz', 0) * r('Gz', 1)) * r('Ml', 0) * r('Ml', 1) },
    { label: '⚠ Ossos frágeis', loci: ['Ob'], f: r => r('Ob', 0) * r('Ob', 1) },
    { label: '⚠ Imunidade fraca', loci: ['Im'], f: r => r('Im', 0) * r('Im', 1) },
    { label: '⚠ Coração fraco', loci: ['Cf'], f: r => r('Cf', 0) * r('Cf', 1) },
  ];
  // chance do gameta levar o alelo recessivo: [lo, hi]
  function recRange(an, id, known) {
    const M = MENDI[id], p = an.genome[id];
    const nRec = (p[0] === M.a[1] ? 1 : 0) + (p[1] === M.a[1] ? 1 : 0);
    if (known || M.inc || nRec === 2) return [nRec / 2, nRec / 2];
    return [0, 0.5]; // mostra o dominante: pode ser DD (0) ou Dd (0,5)
  }
  function predict(sire, dam, known, F) {
    known = known || (() => true);
    const par = [sire, dam], kn = par.map(a => !!known(a));
    const traits = PRED_TRAITS.map(T => {
      const params = [];
      T.loci.forEach(id => par.forEach((an, i) => params.push({ id, i, rg: recRange(an, id, kn[i]) })));
      const unc = params.filter(q => q.rg[0] !== q.rg[1]);
      let lo = 1, hi = 0;
      for (let mask = 0; mask < (1 << unc.length); mask++) {
        const val = {};
        params.forEach(q => { val[q.id + q.i] = q.rg[0]; });
        unc.forEach((q, b) => { val[q.id + q.i] = q.rg[(mask >> b) & 1]; });
        const v = T.f((id, i) => val[id + i]);
        lo = Math.min(lo, v); hi = Math.max(hi, v);
      }
      return { label: T.label, lo, hi, exact: !unc.length };
    });
    // tamanho: soma dos alelos T sorteados de cada pai
    let mean = 0, vr = 0;
    for (let i = 1; i <= 10; i++) par.forEach(an => { const p = an.genome['T' + i]; mean += (p[0] + p[1]) / 2; vr += Math.pow((p[0] - p[1]) / 2, 2); });
    const sd = Math.sqrt(vr);
    const pur = mixPurity(sire.purity || {}, dam.purity || {});
    let maxP = 0; Object.values(pur).forEach(v => { maxP = Math.max(maxP, v); });
    const vigor = 0.06 * clamp((1 - maxP) * 2, 0, 1);
    F = F || 0;
    const h = t => (3.45 + 1.35 * clamp(t, 0, 30) / 20) * (1 - 0.25 * F) * (1 + vigor);
    const fert = (addScore(sire.genome, 'F') + addScore(dam.genome, 'F')) / 2;
    return { traits, height: { mean: h(mean), lo: h(mean - 2 * sd), hi: h(mean + 2 * sd) }, vigor, fert, purity: pur };
  }

  // previsão de traços aditivos (média ± 2 dp em 0..1) — upgrade do Laboratório
  function predictAdd(sire, dam, id) {
    const L = ADDI[id]; let mean = 0, vr = 0;
    for (let i = 1; i <= L.n; i++) [sire, dam].forEach(an => { const p = an.genome[id + i]; mean += (p[0] + p[1]) / 2; vr += Math.pow((p[0] - p[1]) / 2, 2); });
    const n = 2 * L.n, sd = Math.sqrt(vr);
    return { mean: mean / n, lo: clamp((mean - 2 * sd) / n, 0, 1), hi: clamp((mean + 2 * sd) / n, 0, 1) };
  }

  window.Genome = { ADD, MEND, ADDI, MENDI, HS_LABEL, DEFECT_NAMES, random, cross, kinship, mixPurity, topBreeds, count, addRaw, addScore, phenotype, describe, hornShape, breedRange, predict, predictAdd, ensure, setMutBoost, BREED_INFO, WILD };
  window.BREEDS = BREEDS;
})();
