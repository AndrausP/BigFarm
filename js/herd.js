// Herd: rebanho genético do jogador (port de ServerScriptService/Farm/HerdCore.lua).
// Persistência fica em save.js (localStorage); aqui só regras.
// Gestação: conceive() concebe (embriões ficam na mãe, sem id) e deliver() faz o parto.
(function () {
  'use strict';
  const MAX_HERD = 50, MAX_LIMIT = 100, MAX_PED = 20000;
  const rnd = Math.random;
  const cap = herd => herd.max || MAX_HERD;

  function create() { return { nextId: 1, animals: [], ped: {}, max: MAX_HERD }; }
  function find(herd, id) { return herd.animals.find(a => a.id === id); }
  // vagas ocupadas = animais + bezerros na barriga
  function load(herd) { let n = herd.animals.length; herd.animals.forEach(a => { if (a.preg) n += a.preg.babies.length; }); return n; }

  function baseName(purity) {
    if (Herd.namer) { const n = Herd.namer(purity); if (n) return n; }
    const top = Genome.topBreeds(purity);
    if (top[0][1] >= 0.75) return top[0][0];
    if (top[1]) return top[0][0] + '×' + top[1][0];
    return top[0][0];
  }

  function newAnimal(herd, f) {
    const id = herd.nextId++;
    const a = {
      id, sex: f.sex, calf: f.calf, gen: f.gen || 0, sire: f.sire || null, dam: f.dam || null,
      genome: f.genome, purity: f.purity, F: f.F || 0,
      env: f.env || { ca: rnd(), cu: rnd(), pg: rnd() },
      seed: f.seed || (1 + Math.floor(rnd() * 998)), dna: !!f.dna, muts: f.muts || 0, born: f.born || 0,
    };
    if (f.extra) Object.assign(a, f.extra);
    a.name = `${baseName(a.purity)} ${a.sex === 'M' ? '♂' : '♀'} #${id}`;
    herd.animals.push(a);
    const top = Genome.topBreeds(a.purity)[0];
    herd.ped[id] = { s: a.sire, d: a.dam, F: a.F, n: a.name, x: a.sex, b: top ? top[0] : '' };
    const keys = Object.keys(herd.ped);
    if (keys.length > MAX_PED) {
      let oldest = Infinity;
      keys.forEach(k => { oldest = Math.min(oldest, +k); });
      delete herd.ped[oldest];
    }
    return a;
  }

  const res = (ok, msg, animals, extra) => Object.assign({ ok, msg, animals: animals || [] }, extra || {});

  // pool opcional: { name, pool } (gado selvagem, Barco raro)
  function addFounder(herd, breedIdx, sex, day, src) {
    src = src || BREEDS[breedIdx];
    if (!src || (sex !== 'M' && sex !== 'F')) return res(false, 'Pedido inválido.');
    if (load(herd) >= cap(herd)) return res(false, `Rebanho cheio (${cap(herd)}). Venda alguém ou amplie o celeiro.`);
    const a = newAnimal(herd, { sex, calf: false, gen: 0, genome: Genome.random(src.pool), purity: { [src.name]: 1 }, born: day });
    return res(true, 'Chegou do barco: ' + a.name, [a]);
  }

  // adota um animal com genoma pronto (clone, código de amigo)
  function adopt(herd, f) {
    if (load(herd) >= cap(herd)) return res(false, `Rebanho cheio (${cap(herd)}).`);
    Genome.ensure(f);
    const a = newAnimal(herd, f);
    return res(true, 'Chegou: ' + a.name, [a]);
  }

  function canBreed(a) {
    if (!a) return 'Animal não encontrado.';
    if (a.calf) return `${a.name} ainda é bezerro.`;
    if (a.preg) return `${a.name} já está prenhe.`;
    if (a.retired) return `${a.name} está aposentad${a.sex === 'M' ? 'o' : 'a'}.`;
    if (a.disease) return `${a.name} está doente. Trate antes de cruzar.`;
    if ((a.health ?? 100) < 50) return `${a.name} está fraco(a) demais para cruzar (saúde ${Math.round(a.health)}).`;
    return null;
  }

  // sire: animal do rebanho ou dose de sêmen ({ semen: true, name, genome, purity, sex: 'M', id? })
  // opts: { carrier (barriga de aluguel), gestation (dias), sure, single, fertBonus }
  function conceive(herd, sire, dam, day, opts) {
    opts = opts || {};
    if (!sire || !dam) return res(false, 'Animais não encontrados.');
    if (sire.sex !== 'M' || dam.sex !== 'F') return res(false, 'Precisa de um touro ♂ e uma vaca ♀.');
    const carrier = opts.carrier || dam;
    const err = (sire.semen ? null : canBreed(sire)) || (opts.carrier ? (dam.calf ? `${dam.name} ainda é bezerro.` : null) : canBreed(dam)) || (opts.carrier ? canBreed(carrier) : null);
    if (err) return res(false, err);
    if (load(herd) >= cap(herd)) return res(false, `Rebanho cheio (${cap(herd)}). Venda alguém ou amplie o celeiro.`);
    Genome.ensure(sire); Genome.ensure(dam);
    const si = Genome.phenotype(sire).info, di = Genome.phenotype(dam).info;
    const hf = ((carrier.health ?? 100) / 100) * (opts.fertBonus || 1);
    const fert = Math.min(1, (si.fert + di.fert) / 2 * hf);
    if (!opts.sure && rnd() < 0.3 * (1 - fert)) return res(false, `A cruza não pegou 😕 (fertilidade do casal ${Math.floor(fert * 100)}%). Tente de novo.`);
    const F = (sire.id && herd.ped[sire.id]) ? Genome.kinship(sire.id, dam.id, herd.ped) : 0;
    const purity = Genome.mixPurity(sire.purity, dam.purity);
    const twins = !opts.single && rnd() < 0.15 * fert && load(herd) + 2 <= cap(herd);
    const babies = [];
    for (let i = 0; i < (twins ? 2 : 1); i++) {
      const c = Genome.cross(sire.genome, dam.genome);
      babies.push({ sex: rnd() < 0.5 ? 'M' : 'F', calf: true, gen: Math.max(sire.gen || 0, dam.gen || 0) + 1,
        sire: (sire.id && herd.ped[sire.id]) ? sire.id : null, dam: dam.id, genome: c.genome, purity, F, muts: c.muts,
        extra: { sireName: sire.name } });
    }
    carrier.preg = { babies, due: day + (opts.gestation ?? 1), sireName: sire.name, damId: dam.id };
    let msg = `${carrier.name} emprenhou${twins ? ' (gêmeos!)' : ''} de ${sire.name}`;
    if (F > 0) msg += `  ⚠ endogamia ${Math.round(F * 100)}%`;
    return res(true, msg, [], { F, twins, carrier });
  }

  // parto: transforma os embriões em animais do rebanho
  function deliver(herd, mom, day) {
    if (!mom || !mom.preg) return res(false, '');
    const born = mom.preg.babies.map(b => newAnimal(herd, Object.assign({}, b, { born: day })));
    const geneticMom = find(herd, mom.preg.damId) || mom;
    mom.preg = null;
    geneticMom.kids = (geneticMom.kids || 0) + born.length;
    mom.lastBirth = day;
    born.forEach(b => { const s = find(herd, b.sire); if (s) s.kids = (s.kids || 0) + 1; });
    const msg = (born.length === 2 ? 'Gêmeos! ' : 'Nasceu: ') + born.map(a => a.name).join(' e ');
    return res(true, msg, born);
  }

  // cruza + parto imediato (modo Criativo e testes)
  function cross(herd, sireId, damId, day, opts) {
    const sire = typeof sireId === 'object' ? sireId : find(herd, sireId), dam = find(herd, damId);
    const r = conceive(herd, sire, dam, day, opts);
    if (!r.ok) return r;
    return deliver(herd, r.carrier, day);
  }

  function discard(herd, id) {
    const i = herd.animals.findIndex(a => a.id === id);
    if (i < 0) return res(false, 'Animal não encontrado.');
    const a = herd.animals.splice(i, 1)[0];
    if (herd.ped[a.id]) herd.ped[a.id].n = a.nick ? `${a.nick} (${a.name})` : a.name;
    return res(true, 'Saiu do rebanho: ' + a.name, [a]);
  }

  function grow(herd, id) {
    const a = find(herd, id);
    if (!a) return res(false, 'Animal não encontrado.');
    if (!a.calf) return res(false, a.name + ' já é adulto.');
    a.calf = false;
    return res(true, a.name + ' cresceu!', [a]);
  }

  function dna(herd, id) {
    const a = find(herd, id);
    if (!a) return res(false, 'Animal não encontrado.');
    a.dna = true;
    return res(true, 'Teste de DNA feito: ' + a.name, [a]);
  }

  window.Herd = { MAX: MAX_HERD, LIMIT: MAX_LIMIT, cap, load, create, find, addFounder, adopt, canBreed, conceive, deliver, cross, discard, grow, dna, baseName, namer: null };
})();
