// Testes de regras (sem navegador): node tests/run-tests.js
// Cobre genética, rebanho/gestação, economia, vida (tick diário) e metas.
'use strict';
const path = require('path');
const assert = require('assert');
global.window = global;
global.btoa = s => Buffer.from(s, 'binary').toString('base64');
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.Art = { mix: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t) };
const root = path.join(__dirname, '..', 'js');
['genome', 'herd', 'economy', 'life', 'goals'].forEach(f => require(path.join(root, f + '.js')));

let n = 0;
const test = (name, fn) => { try { fn(); n++; console.log('✓', name); } catch (e) { console.error('✗', name, '\n ', e.stack); process.exitCode = 1; } };
const herd = () => { const h = Herd.create(); for (let i = 0; i < 6; i++) { Herd.addFounder(h, i, 'M', 1); Herd.addFounder(h, i, 'F', 1); } return h; };

test('16 raças, pools válidos, genoma completo', () => {
  assert.strictEqual(BREEDS.length, 16);
  BREEDS.forEach(b => { const g = Genome.random(b.pool); Genome.ADD.forEach(L => assert(g[L.id + '1'], b.name + ' ' + L.id)); Genome.MEND.forEach(M => assert(g[M.id], b.name + ' ' + M.id)); });
});
test('Punnett exato: albino het × het = 25%', () => {
  const h = herd(), s = h.animals[0], d = h.animals[1];
  s.genome.A = ['A', 'a']; d.genome.A = ['a', 'A'];
  const t = Genome.predict(s, d, () => true, 0).traits.find(x => x.label.includes('Albino'));
  assert(Math.abs(t.lo - 0.25) < 1e-9 && t.exact);
});
test('ensure() migra genoma antigo sem genes novos', () => {
  const h = herd(), a = h.animals[0];
  delete a.genome.Rs1; delete a.genome.Gz; delete a.genome.Ob;
  Genome.ensure(a);
  assert(a.genome.Rs1 && a.genome.Gz && a.genome.Ob);
});
test('gestação: conceive → preg; deliver → bezerro com mãe e pai', () => {
  const h = herd(), s = h.animals[0], d = h.animals[1];
  let r;
  for (let k = 0; k < 30 && !(r && r.ok); k++) r = Herd.conceive(h, s, d, 1, { gestation: 1 });
  assert(r.ok, r.msg);
  assert(d.preg && d.preg.due === 2);
  assert.strictEqual(Herd.load(h), 12 + d.preg.babies.length);
  const b = Herd.deliver(h, d, 2);
  assert(b.ok && b.animals.length >= 1 && b.animals[0].dam === d.id && b.animals[0].sire === s.id && b.animals[0].calf);
  assert(!d.preg && d.lastBirth === 2);
  assert(Herd.canBreed(b.animals[0]));
});
test('canBreed bloqueia prenhe, doente, aposentada', () => {
  const a = { name: 'x', sex: 'F' };
  assert(Herd.canBreed(Object.assign({}, a, { preg: {} })));
  assert(Herd.canBreed(Object.assign({}, a, { disease: 'febre' })));
  assert(Herd.canBreed(Object.assign({}, a, { retired: true })));
  assert.strictEqual(Herd.canBreed(Object.assign({}, a, { health: 100 })), null);
});
test('barriga de aluguel: carrier fica prenhe, mãe genética não', () => {
  const h = herd(), s = h.animals[0], d = h.animals[1], car = h.animals[3];
  const r = Herd.conceive(h, s, d, 1, { carrier: car, sure: true, single: true });
  assert(r.ok && car.preg && !d.preg && car.preg.damId === d.id);
  const b = Herd.deliver(h, car, 2);
  assert.strictEqual(b.animals[0].dam, d.id);
  assert.strictEqual(d.kids, 1);
});
test('preço e estrelas positivos para todas as raças', () => {
  const h = herd(); Economy.setFarm(Life.createFarm());
  h.animals.forEach(a => { Life.ensureAnimal(a, 1, false); const p = Economy.price(a, 1); assert(p > 0 && isFinite(p)); assert(Economy.stars(a, 1) >= 1); });
});
test('mercado determinístico por data', () => {
  assert.deepStrictEqual(Economy.market('2026-12-04'), Economy.market('2026-12-04'));
  assert.notDeepStrictEqual(Economy.market('2026-12-04').breed, Economy.market('2026-12-05').breed);
});
test('pedidos: 3 por dia, vencem em 3 dias', () => {
  const e = Economy.create(); Economy.refreshOrders(e, 1);
  assert.strictEqual(e.orders.length, 3);
  e.orders.forEach(o => assert.strictEqual(o.expires, 3));
});
test('tick diário: sem comida emagrece, com cocho engorda, leite com ordenha', () => {
  const h = herd(), f = Life.createFarm();
  h.animals.forEach(a => Life.ensureAnimal(a, 1, false));
  const cow = h.animals[1]; cow.lastBirth = 1; cow.genome.U1 = [1, 1];
  const ctx = (has, feed) => ({ herd: h, farm: f, now: 3, day: 3, season: Life.season(3), wx: { rain: false, storm: false, frost: false, sun: 0 }, has, mild: false, mult: 0,
    sheltered: () => true, shaded: () => true, quarantined: () => false, near: () => false, price: () => 100 });
  f.feed.racao = 999;
  const b0 = cow.body;
  const out = Life.dailyTick(ctx({ cocho: 1, ordenha: 1 }));
  assert(cow.body > b0, 'engordou');
  assert(out.milk > 0 && out.milkCoins > 0, 'leite');
  f.feed.racao = 0; f.feed.feno = 0;
  const b1 = cow.body; Life.dailyTick(ctx({ cocho: 1 }));
  assert(cow.body < b1, 'emagreceu');
});
test('tick diário: modo tranquilo não mata', () => {
  const h = herd(), f = Life.createFarm();
  h.animals.forEach(a => { Life.ensureAnimal(a, 1, false); a.health = 1; a.disease = 'febre'; });
  const out = Life.dailyTick({ herd: h, farm: f, now: 2, day: 2, season: Life.season(2), wx: {}, has: {}, mild: true, mult: 0, sheltered: () => true, shaded: () => true, quarantined: () => true, near: () => false });
  assert.strictEqual(out.deaths.length, 0);
  assert(h.animals.every(a => a.health >= 5));
});
test('estações de 7 dias em ciclo', () => {
  assert.strictEqual(Life.season(1).i, 0); assert.strictEqual(Life.season(8).i, 1); assert.strictEqual(Life.season(29).i, 0);
});
test('vínculo: 1 vez por dia por ação, máx. 5', () => {
  const a = { nick: 'Mimosa', bond: 4.9, trait: 'carinhosa' };
  assert(Life.bondAction(a, 'escovar', 1).ok);
  assert(!Life.bondAction(a, 'escovar', 1).ok);
  assert.strictEqual(a.bond, 5);
});
test('missões em ordem, uma por vez', () => {
  const f = Life.createFarm(), e = Economy.create();
  e.stats.bought = 1; e.stats.sentPen = 1;
  const st = { econ: e, farm: f, herd: Herd.create(), level: 1, has: () => false, day: 1 };
  const got = Goals.checkMissions(f, st);
  assert.deepStrictEqual(got.map(m => m.id), ['m1', 'm2']);
  assert.strictEqual(Goals.currentMission(f, st).id, 'm3');
});
test('código do animal: ida e volta preserva genoma', () => {
  const h = herd(), a = h.animals[2]; Life.ensureAnimal(a, 1, false);
  const code = Goals.encodeAnimal(a);
  const b = Goals.decodeAnimal(code);
  assert(b && b.sex === a.sex);
  Genome.MEND.forEach(M => assert.deepStrictEqual(b.genome[M.id].map(x => x === M.a[1]), a.genome[M.id].map(x => x === M.a[1]), M.id));
  assert.strictEqual(Goals.decodeAnimal(code.slice(0, -1) + (code.slice(-1) === 'a' ? 'b' : 'a')), null, 'checksum');
});
test('desafio semanal determinístico', () => {
  const a = Goals.weeklyChallenge('2026-S49'), b = Goals.weeklyChallenge('2026-S49');
  assert.strictEqual(a.key, b.key);
  assert.deepStrictEqual(a.founders.map(f => f.genome), b.founders.map(f => f.genome));
});
test('raça composta: exige 5 gerações', () => {
  const h = herd(), a = h.animals[0];
  assert(!Goals.compositeCheck(h, a).ok);
});
test('exposição devolve 3 categorias', () => {
  const h = herd(); h.animals.forEach(a => Life.ensureAnimal(a, 1, false));
  const r = Goals.runShow(h, 28);
  assert.strictEqual(r.length, 3);
});
test('leilão: lances crescentes e lote determinístico', () => {
  const lots = Goals.makeLots(7, 3);
  assert.deepStrictEqual(Goals.lotAnimal(lots[0]).genome, Goals.lotAnimal(lots[0]).genome);
  const h = herd(); Life.ensureAnimal(h.animals[0], 1, false);
  const r = Goals.auctionResult(h.animals[0], 500, 7);
  for (let i = 1; i < r.bids.length; i++) assert(r.bids[i] >= r.bids[i - 1]);
});
test('Genépedia: DNA revela aditivos', () => {
  const f = Life.createFarm(), h = herd();
  const got = Goals.discoverDNA(f, h.animals[0]);
  assert(f.gene._add && got.length >= 1);
});
console.log(`\n${n} testes ok${process.exitCode ? ' (com falhas acima)' : ''}`);
