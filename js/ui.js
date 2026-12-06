// UI: painéis HTML por cima do canvas (HUD, ficha, rebanho, feira, curral, construção, menu).
(function () {
  'use strict';
  let api = null;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const m = v => (v / 3).toFixed(2).replace('.', ',') + ' m';
  const fmt = n => Math.round(n).toLocaleString('pt-BR');
  const coin = n => `🪙${fmt(n)}`;
  const pct = v => Math.round(v * 100) + '%';
  let panelKind = null, panelArg = null, sheetId = null;
  let fairCache = null;

  // painéis extras registrados por ui-extra.js: UI.register('nome', fn(p, arg, helpers))
  const EXTRA = {};
  function register(name, fn) { EXTRA[name] = p => fn(p, panelArg); }
  function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }

  function init(a) {
    api = a;
    $('btn-herd').onclick = () => toggle('herd');
    $('btn-market').onclick = () => toggle('market');
    $('btn-build').onclick = () => api.toggleBuild();
    $('btn-menu').onclick = () => toggle('menu');
    $('btn-sound').onclick = () => { api.setMuted(!Sfx.muted); $('btn-sound').textContent = Sfx.muted ? '🔇' : '🔊'; };
    $('btn-sound').textContent = Sfx.muted ? '🔇' : '🔊';
    [['btn-village', 'village'], ['btn-notes', 'notes'], ['btn-more', 'more']].forEach(([id, k]) => { if ($(id)) $(id).onclick = () => { Sfx.click(); toggle(k); }; });
    if ($('hud-speed')) $('hud-speed').onclick = () => { const order = [1, 2, 4, 0]; const cur = order.indexOf(VA.scene.getScene('Main').speed); api.setSpeed(order[(cur + 1) % 4]); };
    if ($('btn-photo')) $('btn-photo').onclick = () => api.togglePhoto();
    if ($('btn-snap')) $('btn-snap').onclick = () => api.snapshot();
    $('panel').addEventListener('pointerdown', e => e.stopPropagation());
    $('build').addEventListener('pointerdown', e => e.stopPropagation());
    buildBar();
  }

  // ===== mensagens
  function toast(msg, kind) {
    const t = el(`<div class="toast ${kind || ''}">${esc(msg)}</div>`);
    $('toasts').appendChild(t);
    setTimeout(() => t.classList.add('out'), 3400);
    setTimeout(() => t.remove(), 4000);
    while ($('toasts').children.length > 5) $('toasts').firstChild.remove();
  }
  function hint(text) {
    const h = $('hint');
    if (!text) { h.style.display = 'none'; return; }
    h.style.display = 'block';
    if (h.dataset.t !== text) { h.dataset.t = text; h.innerHTML = text; }
  }
  function hud(s) {
    $('hud-clock').textContent = s.clock;
    $('hud-weather').textContent = s.weather + (s.season ? ' ' + s.season.icon : '');
    $('hud-weather').title = s.season ? s.season.name : '';
    const sp = $('hud-speed'); if (sp) sp.textContent = s.speed === 0 ? '⏸' : '▶'.repeat(Math.min(3, s.speed === 4 ? 3 : s.speed));
    const nb = $('btn-notes'); if (nb) nb.textContent = '📬' + (s.unread ? ' ' + s.unread : '');
    const tr = $('tracker');
    if (tr) {
      let h = '';
      if (s.challenge) h += `<div class="tk ch">🏁 ${esc(s.challenge.text)} · ${s.challenge.done ? '✅ ' + esc(s.challenge.code) : (s.challenge.failed ? '⌛ acabou' : s.challenge.left + ' dia(s)')}</div>`;
      if (s.mission) h += `<div class="tk">🎯 <b>${esc(s.mission.title)}</b><br><small>${esc(s.mission.desc)}</small></div>`;
      if (s.order) h += `<div class="tk">📜 ${esc(s.order.name)}: ${esc(Economy.orderText(s.order))} · 🪙${fmt(s.order.reward)}</div>`;
      if (tr.dataset.h !== h) { tr.dataset.h = h; tr.innerHTML = h; }
    }
    $('hud-herd').textContent = `🐄 ${s.count}/${s.max}`;
    $('hud-coins').textContent = s.creative ? '🪙 ∞' : '🪙 ' + fmt(s.coins);
    const lv = Economy.level(s.xp), [a, b] = Economy.levelRange(lv);
    $('hud-level').innerHTML = `⭐ Nv ${lv} <i class="xpbar"><i style="width:${Math.round((s.xp - a) / (b - a) * 100)}%"></i></i>`;
    $('hud-level').title = `XP ${s.xp} / ${b}`;
    const mk = Economy.market();
    $('btn-market').textContent = `💰 Mercado${s.orders ? ' · 📜' + s.orders : ''}`;
    $('btn-market').title = `Hoje: ▲ ${mk.hot} em alta · ▼ ${mk.cold} em baixa (P)`;
    const ma = $('hud-mkt'); if (ma && ma.dataset.d !== mk.date) { ma.dataset.d = mk.date; ma.innerHTML = `<span class="up">▲ ${esc(mk.hot)}</span> <span class="down">▼ ${esc(mk.cold)}</span>`; }
  }
  function label(text, x, y) {
    const l = $('label');
    if (!text) { l.style.display = 'none'; return; }
    l.style.display = 'block';
    if (l.dataset.t !== text) { l.dataset.t = text; l.textContent = text; }
    l.style.left = Math.round(x) + 'px'; l.style.top = Math.round(y) + 'px';
  }

  // ===== painel genérico
  function open(kind, arg) {
    panelKind = kind; panelArg = arg;
    const p = $('panel');
    p.className = 'panel ' + kind;
    p.style.display = 'block';
    render();
  }
  function closeAll() {
    panelKind = null; sheetId = null;
    $('panel').style.display = 'none';
  }
  function toggle(kind) { if (panelKind === kind) closeAll(); else open(kind); }
  function isOpen() { return !!panelKind; }
  function refresh() { if (panelKind) render(); }

  function render() {
    const p = $('panel');
    const fn = Object.assign({ sheet: renderSheet, herd: renderHerd, fair: renderFair, pen: renderPen, menu: renderMenu, help: renderHelp, market: renderMarket }, EXTRA)[panelKind];
    if (!fn) return;
    const scroll = p.querySelector('.body') ? p.querySelector('.body').scrollTop : 0;
    p.innerHTML = '';
    fn(p);
    const b = p.querySelector('.body');
    if (b) b.scrollTop = scroll;
    const x = p.querySelector('.close');
    if (x) x.onclick = () => { Sfx.click(); closeAll(); };
  }
  const head = title => `<div class="head"><span>${title}</span><button class="close" title="Fechar (Esc)">✕</button></div>`;

  // ===== ficha da vaca
  function openSheet(id) { sheetId = id; open('sheet', id); }
  // detalhes visuais lidos do fenótipo (o que dá para ver no retrato)
  function looks(a, G, info) {
    const c = col => `<i class="sw" style="background:rgb(${col.map(Math.round).join(',')})"></i>`;
    const out = [];
    out.push(`Pelagem ${c(G.baseColor)}${G.piebald || G.spotColor.some((v, i) => Math.abs(v - G.baseColor[i]) > 20) ? ' com manchas ' + c(G.spotColor) : ''}`);
    if (G.faceWhite) out.push('cara branca');
    if (G.belt) out.push('faixa branca');
    if (G.roan > 0.05) out.push('ruão');
    if (G.brindle) out.push('tigrado');
    if (G.shaggy > 0.15) out.push('pelo longo');
    if (G.hump > 0.15) out.push('corcova');
    out.push(G.hornLen > 0.04 ? `chifre ${esc(Genome.HS_LABEL ? (Genome.HS_LABEL[G.hornShape] || G.hornShape) : G.hornShape)}${G.fourHorns ? ' (4 chifres)' : ''}${G.hornThick > 0.4 ? ', grosso' : ''}` : 'mocho (sem chifre)');
    out.push(`focinho ${c(G.muzzleColor)}`);
    if (a.mud) out.push('🟫 sujo de lama');
    if (a.mark) out.push('✨ marca ' + esc(a.mark));
    const acc = Object.keys(a.acc || {}).map(k => Life.ACCESSORIES[k] ? Life.ACCESSORIES[k].icon + ' ' + Life.ACCESSORIES[k].label : k);
    if (acc.length) out.push(acc.join(', '));
    return out.join(' · ');
  }
  function renderSheet(p) {
    const a = api.animal(sheetId);
    if (!a) { closeAll(); return; }
    const { G, info } = Genome.phenotype(a);
    const mode = api.mode;
    const par = id => { const x = api.animal(id); return x ? `<a data-id="${x.id}">${esc(x.name)}</a>` : (id ? `#${id} (fora do rebanho)` : 'fundador(a)'); };
    const grand = id => { const x = api.animal(id); if (!x) return '—'; return `${par(x.sire)} × ${par(x.dam)}`; };
    const pur = Genome.topBreeds(a.purity).map(([k, v]) => `<div class="pur"><span>${esc(k)}</span><i style="width:${Math.round(v * 100)}%"></i><b>${Math.round(v * 100)}%</b></div>`).join('');
    const badges = info.badges.length ? info.badges.map(b => `<span class="badge">${esc(b)}</span>`).join('') : '';
    const L = Life, now = api.now, se = api.season();
    const hearts = '❤'.repeat(Math.floor(a.bond || 0)) + '♡'.repeat(5 - Math.floor(a.bond || 0));
    const tr = L.TRAITS[a.trait] || { label: '?', icon: '' };
    const hist = L.history(a);
    const milk = L.lactating(a, now) ? L.milkLiters(a, { now, season: se, waterOk: true }) : 0;
    const accBtns = Object.keys(L.ACCESSORIES).map(k => { const A = L.ACCESSORIES[k]; return `<button data-acc="${k}" class="${a.acc[k] ? 'on' : ''}" title="${esc(A.label)}${A.cost ? ' · 🪙' + A.cost : ''}">${A.icon}</button>`; }).join('');
    const roles = Object.keys(L.ROLES).map(k => `<option value="${k}" ${a.role === k ? 'selected' : ''}>${L.ROLES[k].icon} ${esc(L.ROLES[k].label)}</option>`).join('');
    const life = `
        <div class="life">
          <div>💕 Vínculo <b class="hearts">${hearts}</b> · ${tr.icon} <b>${esc(tr.label)}</b> <small>${esc(tr.desc || '')}</small></div>
          <div>❤️‍🩹 Saúde <i class="bar"><i style="width:${Math.round(a.health ?? 100)}%"></i></i> ${Math.round(a.health ?? 100)}${a.disease ? ` · <b class="warn">${L.DISEASES[a.disease].icon} ${esc(L.DISEASES[a.disease].label)}</b>` : ''}${(a.vaccUntil || 0) > now ? ' · 💉 vacinada' : ''}${a.weak ? ' · 😵 fraca' : ''}</div>
          <div>🍖 Corpo ${['muito magra', 'magra', 'normal', 'boa', 'gorda', 'gorda'][Math.round((a.body ?? 0.5) * 5)]} · ⚖️ ${L.weightKg(a)} kg · 🎂 ${Math.floor(L.ageDays(a, now))} dias${a.retired ? ' · 🌅 aposentada' : (L.isOld(a, now) ? ' · 👵 idosa' : '')}${a.mark ? ' · ✨ marca ' + esc(a.mark) : ''}</div>
          ${a.preg ? `<div>🤰 Prenhe de ${esc(a.preg.sireName)} · parto em ~${Math.max(1, Math.ceil((a.preg.due - now) * 24))} h${a.preg.babies.length > 1 ? ' (gêmeos!)' : ''}</div>` : ''}
          ${milk ? `<div>🥛 ${milk} L/dia${api.has('ordenha') ? '' : ' <small>(construa uma sala de ordenha)</small>'}</div>` : ''}
          ${hist.length ? `<div>📜 ${hist.map(h => `<span class="badge">${esc(h)}</span>`).join('')}</div>` : ''}
        </div>
        <div class="btns">
          <button data-act="escovar">🪮 Escovar</button><button data-act="petisco">🍎 Petisco (${api.farm.feed.petisco})</button><button data-act="chamar">📣 Chamar</button>
          <button data-act="follow" class="${a.following ? 'on' : ''}">${a.following ? '🛑 Parar de seguir' : '💕 Me seguir'}</button>
          ${a.disease ? `<button data-act="treat">💊 Tratar</button>` : ''}<button data-act="vacc">💉 Vacinar</button>
          <button data-act="fav">${a.fav ? '★' : '☆'} Favorito</button><button data-act="rename">✏️ Nome</button>
        </div>
        <div class="btns"><span>Acessórios:</span> ${accBtns} <select id="role">${roles}</select></div>`;
    p.innerHTML = head((a.fav ? '★ ' : '') + esc(L.displayName(a))) + `
      <div class="body">
        <div class="sheet-top">
          <div class="pview">
            <img class="portrait big" id="pv-img" src="${api.portraitBig(a.id)}" title="Clique para ampliar">
          </div>
          <div class="facts">
            <div>${a.sex === 'M' ? '♂ Touro' : '♀ Vaca'} · ${a.calf ? `🍼 Bezerro(a) <small>(cresce em ~${Math.max(1, Math.ceil((1 - (api.now - (a.born || api.now))) * 24))} h de jogo)</small>` : 'Adulto(a)'} · Geração ${a.gen}</div>
            <div>📏 Altura: <b>${m(info.height)}</b>${a.calf ? ` (adulto: ${m(info.adultHeight)})` : ''}</div>
            <div>🧬 Endogamia ${Math.round(info.F * 100)}% · Vigor híbrido +${Math.round(info.vigor * 100)}%${a.muts ? ` · ${a.muts} mutação(ões)` : ''}</div>
            <div>📍 ${esc(api.whereIs(a.id))}</div>
            <div>💰 Valor de mercado: <b>${coin(api.price(a))}</b> · ${'★'.repeat(Economy.stars(a))}${L.certified(a) ? ' · ✅ certificado sem defeitos' : ''}</div>
            <div class="badges">${badges}</div>
            <div class="looks">👁 ${looks(a, G, info)}</div>
          </div>
        </div>
        <div class="btns">
          ${a.calf ? `<button data-act="grow" title="Ou espere: cresce sozinho 1 dia depois de nascer">🌱 Ração de engorda ${coin(Economy.COST.grow)}</button>` : ''}
          ${!a.dna ? `<button data-act="dna">🧪 Teste de DNA ${coin(api.dnaCost())}</button>` : '<span class="ok">🧪 DNA testado</span>'}
          <button data-act="pen" title="A vaca anda sozinha até o curral de cruza">🚶 Mandar ao curral</button>
          <button data-act="locate">📍 Localizar</button>
          <button data-act="moo">🔊 Mugir</button>
          <button data-act="sell" class="sell">💰 Vender ${coin(api.price(a))}</button>
          <button data-act="meat" class="sell">🥩 Corte ${coin(api.meatPrice(a))}</button>
          <button data-act="tree">🌳 Árvore</button><button data-act="compare">⚖️ Comparar</button><button data-act="code">📦 Código</button>
          ${a.sex === 'M' && !a.calf && api.farm.lab.semen ? '<button data-act="semen">🧊 Coletar sêmen</button>' : ''}
          ${api.farm.lab.clone ? `<button data-act="clone">🧬 Clonar ${coin(Goals.CLONE_COST)}</button>` : ''}
          ${a.gen >= 5 ? '<button data-act="composite">📜 Registrar raça</button>' : ''}
          <button data-act="mode" class="mode">Modo: ${mode === 'lab' ? '🔬 Lab' : '🎮 Jogo'}</button>
        </div>
        ${life}
        <h4>Pureza</h4>${pur}
        <h4>Árvore</h4>
        <div class="ped">Pai: ${par(a.sire)}<br>Mãe: ${par(a.dam)}<br>Avós paternos: ${grand(a.sire)}<br>Avós maternos: ${grand(a.dam)}</div>
        <h4>Genes ${mode === 'lab' ? '(modo Lab: genoma completo)' : '(modo Jogo: só o visível)'}</h4>
        <pre class="genes">${Genome.describe(a, mode, Genome.breedRange)}</pre>
      </div>`;
    p.querySelectorAll('a[data-id]').forEach(x => { x.onclick = () => openSheet(+x.dataset.id); });
    $('pv-img').onclick = () => { const z = el(`<div class="zoomview"><img src="${$('pv-img').src}"><small>${esc(Life.displayName(a))} · clique para fechar</small></div>`); z.onclick = () => z.remove(); document.body.appendChild(z); };
    p.querySelectorAll('button[data-acc]').forEach(b => { b.onclick = () => { Sfx.click(); const A = Life.ACCESSORIES[b.dataset.acc]; api.accessory(a.id, b.dataset.acc, A.colors ? A.colors[Math.floor(Math.random() * A.colors.length)] : null); render(); }; });
    const rs = $('role'); if (rs) rs.onchange = () => { api.setRole(a.id, rs.value); render(); };
    p.querySelectorAll('button[data-act]').forEach(b => {
      b.onclick = () => {
        Sfx.click();
        const act = b.dataset.act;
        if (act === 'grow') api.grow(a.id);
        else if (act === 'dna') api.dna(a.id);
        else if (act === 'locate') { api.locate(a.id); }
        else if (act === 'pen') { api.sendToPen(a.id); }
        else if (act === 'moo') api.moo(a.id);
        else if (act === 'mode') { api.mode = api.mode === 'lab' ? 'jogo' : 'lab'; api.saveSettings(); }
        else if (act === 'sell' || act === 'meat') {
          if (b.dataset.confirm) { if (act === 'sell') api.sell(a.id); else api.sellMeat(a.id); closeAll(); return; }
          b.dataset.confirm = '1'; b.textContent = `⚠ Confirmar ${act === 'sell' ? 'venda' : 'corte'} por ${coin(act === 'sell' ? api.price(a) : api.meatPrice(a))}`;
          return;
        }
        else if (['escovar', 'petisco', 'chamar'].includes(act)) api.bond(a.id, act);
        else if (act === 'follow') api.follow(a.id);
        else if (act === 'treat') api.treat(a.id);
        else if (act === 'vacc') api.vaccinate(a.id);
        else if (act === 'fav') api.favorite(a.id);
        else if (act === 'rename') { open('rename', a.id); return; }
        else if (act === 'tree') { open('tree', a.id); return; }
        else if (act === 'compare') { open('compare', { a: a.id }); return; }
        else if (act === 'code') { open('code', a.id); return; }
        else if (act === 'semen') api.collectSemen(a.id);
        else if (act === 'clone') api.clone(a.id);
        else if (act === 'composite') { open('composite', a.id); return; }
        render();
      };
    });
  }

  // ===== rebanho
  const herdView = { filter: 'all', q: '' };
  const HERD_FILTERS = { all: ['Todos', () => true], fav: ['★', a => a.fav], sick: ['🤒', a => !!a.disease], preg: ['🤰', a => !!a.preg], M: ['♂', a => a.sex === 'M'], F: ['♀', a => a.sex === 'F'], calf: ['🍼', a => a.calf], adult: ['Adultos', a => !a.calf], rare: ['⭐ Raros', (a, info) => info.badges.some(b => b.startsWith('⭐'))] };
  function renderHerd(p) {
    const list = api.animals();
    const sort = api.herdSort || 'id';
    // fenótipo e preço calculados 1 vez por animal (antes: a cada comparação do sort)
    const rows = list.map(a => ({ a, info: Genome.phenotype(a).info, price: api.price(a) }));
    const q = herdView.q.trim().toLowerCase();
    const shown = rows.filter(r => HERD_FILTERS[herdView.filter][1](r.a, r.info) && (!q || (r.a.name + ' ' + (r.a.nick || '')).toLowerCase().includes(q))).sort((x, y) => {
      if (!!y.a.fav - !!x.a.fav) return !!y.a.fav - !!x.a.fav;
      if (sort === 'alt') return y.info.adultHeight - x.info.adultHeight;
      if (sort === 'price') return y.price - x.price;
      if (sort === 'sex') return x.a.sex.localeCompare(y.a.sex) || x.a.id - y.a.id;
      return x.a.id - y.a.id;
    });
    p.innerHTML = head(`🐄 Rebanho (${list.length}/${Herd.cap({ max: api.herdMax })})`) + `
      <div class="sortbar">Ordenar: <button data-s="id">Chegada</button><button data-s="alt">Altura</button><button data-s="price">Preço</button><button data-s="sex">Sexo</button></div>
      <div class="sortbar">${Object.keys(HERD_FILTERS).map(k => `<button data-f="${k}">${HERD_FILTERS[k][0]}</button>`).join('')}<input id="herd-q" placeholder="buscar…" value="${esc(herdView.q)}"></div>
      <div class="body herd">${shown.map(({ a, info, price }) => `<div class="row" data-id="${a.id}"><img src="${api.portrait(a.id)}"><div><b>${a.fav ? '★ ' : ''}${esc(Life.displayName(a))}</b> <span class="stars">${'★'.repeat(Economy.stars(a))}</span> <span class="price">${coin(price)}</span><br>
          <small>${a.disease ? Life.DISEASES[a.disease].icon + ' ' : ''}${a.preg ? '🤰 ' : ''}${'❤'.repeat(Math.floor(a.bond || 0))} ${a.calf ? '🍼 bezerro · ' : ''}${m(info.adultHeight)} adulto · ${esc(api.whereIs(a.id))}${api.isLassoed(a.id) ? ' · 🪢' : ''}</small>
          ${info.badges.length ? `<br><small class="b">${esc(info.badges.join(' '))}</small>` : ''}</div>
          <button data-pen="${a.id}" title="Mandar ao curral">🚶</button><button data-loc="${a.id}" title="Localizar">📍</button></div>`).join('')
        || `<p class="empty">${list.length ? 'Nenhum animal com esse filtro.' : 'Nenhum animal. Vá até o barco da Feira no cais (tecla E).'}</p>`}</div>`;
    p.querySelectorAll('.sortbar button[data-s]').forEach(b => { b.classList.toggle('on', b.dataset.s === sort); b.onclick = () => { api.herdSort = b.dataset.s; render(); }; });
    p.querySelectorAll('.sortbar button[data-f]').forEach(b => { b.classList.toggle('on', b.dataset.f === herdView.filter); b.onclick = () => { herdView.filter = b.dataset.f; render(); }; });
    const qi = $('herd-q');
    qi.oninput = () => { herdView.q = qi.value; render(); const n = $('herd-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
    qi.onkeydown = e => e.stopPropagation();
    p.querySelectorAll('.row').forEach(r => { r.onclick = () => { Sfx.click(); openSheet(+r.dataset.id); }; });
    p.querySelectorAll('button[data-loc]').forEach(b => { b.onclick = e => { e.stopPropagation(); api.locate(+b.dataset.loc); }; });
    p.querySelectorAll('button[data-pen]').forEach(b => { b.onclick = e => { e.stopPropagation(); Sfx.click(); api.sendToPen(+b.dataset.pen); render(); }; });
  }

  // ===== feira
  function renderFair(p) {
    if (!fairCache) fairCache = BREEDS.map((b, i) => api.breedSample(i));
    p.innerHTML = head('⛵ Barco da Feira') + `<div class="body">
      <p>Cada animal é sorteado do <i>pool genético</i> da raça: nenhum sai igual. Ele desembarca no cais; use o <b>laço (L)</b> para levá-lo ao pasto.</p>
      <div class="btns">${api.farm.auction.day === api.day ? '<button data-go="auction" class="big">🔨 Leilão de hoje</button>' : '<span class="small">🔨 Leilão a cada 7 dias.</span>'}
        ${api.farm.rare.day === api.day && !api.farm.rare.sold ? `<button data-go="rare" class="big">🚢 Barco raro: ${esc(api.farm.rare.breed)}</button>` : ''}
        <button data-go="expedition">🧭 Expedição</button></div>
      <div class="fair">${BREEDS.map((b, i) => { const lv = Goals.BREED_LEVEL[b.name] || 1; if (lv >= 99) return ''; const lock = !api.creative && lv > api.level; return `<div class="breed${lock ? ' locked' : ''}"><img src="${fairCache[i]}"><b>${b.name}</b>
        <div class="small">${lock ? '🔒 nível ' + lv : coin(api.founderCost(i)) + ' ' + trend(Economy.market().breed[b.name])}</div>
        <div class="small info">${esc((Genome.BREED_INFO[b.name] || '').slice(0, 90))}</div>
        ${lock ? '' : `<div><button data-b="${i}" data-s="M">+ ♂ Touro</button><button data-b="${i}" data-s="F">+ ♀ Vaca</button></div>`}</div>`; }).join('')}</div>
      <p class="small">Você tem ${coin(api.econ.coins)}. Os preços seguem o Mercado Global do dia.</p></div>`;
    p.querySelectorAll('button[data-b]').forEach(b => { b.onclick = () => { Sfx.click(); api.addFounder(+b.dataset.b, b.dataset.s); render(); }; });
    p.querySelectorAll('button[data-go]').forEach(b => { b.onclick = () => { Sfx.click(); open(b.dataset.go); }; });
  }

  const trend = v => v >= 1.15 ? `<span class="up">▲ ${pct(v - 1)}</span>` : (v <= 0.87 ? `<span class="down">▼ ${pct(1 - v)}</span>` : '<span class="flat">● estável</span>');

  // ===== curral de cruza
  function renderPen(p) {
    const pen = panelArg;
    const inside = api.penAnimals(pen);
    const males = inside.filter(a => a.sex === 'M' && !a.calf), females = inside.filter(a => a.sex === 'F' && !a.calf);
    const calves = inside.filter(a => a.calf);
    const insideIds = new Set(inside.map(a => a.id));
    const outside = api.animals().filter(a => !a.calf && !insideIds.has(a.id));
    if (!males.find(a => a.id === pen.sire)) pen.sire = males[0] && males[0].id;
    if (!females.find(a => a.id === pen.dam)) pen.dam = females[0] && females[0].id;
    const opt = (a, sel, name) => `<label class="pick"><input type="radio" name="${name}" value="${a.id}" ${a.id === sel ? 'checked' : ''}><img src="${api.portrait(a.id)}">${esc(a.name)} · ${m(Genome.phenotype(a).info.height)}</label>`;
    p.innerHTML = head('💞 Curral de cruza') + `<div class="body">
      <p>Traga um <b>touro</b> e uma <b>vaca</b> adultos para o curral (laço ou <b>🚶 Chamar</b> lá embaixo) e aperte Cruzar. O bezerro nasce aqui.</p>
      <h4>♂ Pai</h4>${males.map(a => opt(a, pen.sire, 'sire')).join('') || '<p class="empty">Nenhum touro adulto no curral.</p>'}
      <h4>♀ Mãe</h4>${females.map(a => opt(a, pen.dam, 'dam')).join('') || '<p class="empty">Nenhuma vaca adulta no curral.</p>'}
      ${calves.length ? `<h4>🍼 Bezerros aqui</h4>${calves.map(a => `<div class="pick link" data-id="${a.id}"><img src="${api.portrait(a.id)}">${esc(a.name)}</div>`).join('')}` : ''}
      <div class="btns"><button class="big" id="do-cross" ${pen.sire && pen.dam ? '' : 'disabled'}>💞 Cruzar</button>
        ${api.farm.semen.length && pen.dam ? `<select id="semen-pick">${api.farm.semen.map((d, i) => `<option value="${i}">🧊 ${esc(d.name)} (${d.doses})</option>`).join('')}</select><button id="do-semen">🧊 Inseminar</button>` : ''}
        ${api.farm.lab.embriao && pen.sire && pen.dam ? '<button id="do-embryo">🧫 Embrião em barrigas de aluguel</button>' : ''}</div>
      ${pen.sire && pen.dam ? `<p class="small">Fertilidade do casal: ${Math.round(api.pairFert(pen.sire, pen.dam) * 100)}% · Parentesco (endogamia do filho): ${Math.round(api.kinship(pen.sire, pen.dam) * 100)}%</p>${predictHtml(pen.sire, pen.dam)}` : ''}
      <h4>🚶 Chamar ao curral</h4>
      <p class="small">Escolha animais adultos do rebanho: eles vêm andando sozinhos (passam pelas porteiras).</p>
      <div class="call">
        <select id="call-m"><option value="">♂ touro…</option>${outside.filter(a => a.sex === 'M').map(a => `<option value="${a.id}">${esc(a.name)} · ${m(Genome.phenotype(a).info.adultHeight)}</option>`).join('')}</select>
        <select id="call-f"><option value="">♀ vaca…</option>${outside.filter(a => a.sex === 'F').map(a => `<option value="${a.id}">${esc(a.name)} · ${m(Genome.phenotype(a).info.adultHeight)}</option>`).join('')}</select>
        <button id="do-call">Chamar</button>
      </div>
    </div>`;
    const cb = $('do-call');
    cb.onclick = () => {
      Sfx.click();
      const ids = [$('call-m').value, $('call-f').value].filter(Boolean).map(Number);
      if (!ids.length) { toast('Escolha um touro e/ou uma vaca.'); return; }
      ids.forEach(id => api.sendToPen(id, pen));
      render();
    };
    p.querySelectorAll('input[name=sire]').forEach(r => { r.onchange = () => { pen.sire = +r.value; render(); }; });
    p.querySelectorAll('input[name=dam]').forEach(r => { r.onchange = () => { pen.dam = +r.value; render(); }; });
    p.querySelectorAll('.pick.link').forEach(r => { r.onclick = () => openSheet(+r.dataset.id); });
    const b = $('do-cross');
    if (b) b.onclick = () => { api.cross(pen.sire, pen.dam, pen); render(); };
    const bs = $('do-semen'); if (bs) bs.onclick = () => { api.semenCross(+$('semen-pick').value, pen.dam); render(); };
    const be = $('do-embryo'); if (be) be.onclick = () => open('embryo', { sire: pen.sire, dam: pen.dam });
  }

  // previsão de cruza: Punnett exato quando os pais têm DNA; faixa quando há recessivo escondido
  function predictHtml(s, d) {
    const pr = api.predict(s, d);
    if (!pr) return '';
    const fmtP = t => t.exact || Math.abs(t.hi - t.lo) < 0.005 ? pct(t.lo) : `${pct(t.lo)}–${pct(t.hi)}`;
    const rows = pr.traits.filter(t => t.hi > 0.001).map(t => `<span class="pp${t.label.startsWith('⭐') ? ' rare' : ''}" title="${t.exact ? 'exato' : 'faixa: falta Teste de DNA em um dos pais'}">${esc(t.label)} <b>${fmtP(t)}</b>${t.exact ? '' : '<sup>?</sup>'}</span>`).join('');
    const anyUnk = pr.traits.some(t => !t.exact && t.hi > 0.001);
    return `<div class="predict"><h4>🔮 Previsão do bezerro</h4>
      <div>📏 Altura adulta: ♀ ${m(pr.height.lo)}–${m(pr.height.hi)} (média ${m(pr.height.mean)}) · ♂ ×1,12</div>
      <div>${rows || '<i>nenhum traço especial possível</i>'}</div>
      ${pr.detail ? `<div class="small">🔬 ${pr.detail.map(x => `${esc(x.id)} ${Math.round((x.lo ?? x.mean ?? 0) * 100)}–${Math.round((x.hi ?? x.mean ?? 0) * 100)}%`).join(' · ')}</div>` : ''}
      ${anyUnk ? '<p class="small"><sup>?</sup> faixa: um dos pais pode carregar recessivo escondido. Faça o 🧪 Teste de DNA para ver a chance exata.</p>' : ''}
    </div>`;
  }

  // ===== mercado, pedidos, álbum
  let mktTab = 'mercado';
  function renderMarket(p) {
    const e = api.econ, mk = Economy.market();
    const tabs = { mercado: '📈 Mercado', grafico: '📊 7 dias', pedidos: `📜 Pedidos (${e.orders.length})`, album: `📖 Álbum (${Object.keys(e.album).length}/${Economy.ALBUM.length})`, celeiro: '🛖 Celeiro' };
    let body = '';
    if (mktTab === 'mercado') {
      const want = Economy.TRAIT[mk.want];
      body = `<p>🌍 <b>Mercado Global de ${mk.date.split('-').reverse().join('/')}</b>: todo jogador do mundo vê as mesmas tendências hoje. Muda à meia-noite (hora real).</p>
        <p class="news">📰 Hoje: <b>${esc(mk.hot)} em alta</b>, ${esc(mk.cold)} em baixa. Compradores procuram animais <b>${esc(want.pl)}</b> (+${pct(mk.wantBonus - 1)} no preço).</p>
        <table class="mkt">${BREEDS.map(b => `<tr><td>${esc(b.name)}</td><td>${trend(mk.breed[b.name])}</td><td>×${mk.breed[b.name].toFixed(2).replace('.', ',')}</td></tr>`).join('')}</table>
        <h4>Como o preço é calculado</h4>
        <p class="small">base da raça × mercado do dia × qualidade (altura, úbere, robustez, musculatura) × raridade (anão ×4, gigante ×5, 4 chifres ×6, albino ×8, melânico ×10; combinações multiplicam) × (1 − endogamia). Bezerro vale 60%.</p>
        <p class="small">Venda pela ficha do animal (💰 Vender). Fazenda: ${coin(e.stats.earned)} ganhos · ${e.stats.sold} vendidos · ${e.stats.orders} pedidos entregues.</p>`;
    } else if (mktTab === 'grafico') {
      body = chart7();
    } else if (mktTab === 'pedidos') {
      const adults = api.animals().filter(a => !a.calf);
      body = `<p class="small">Compradores pagam bem acima do mercado. Novos pedidos chegam a cada dia de jogo; cada um vale por 3 dias.</p>` + e.orders.map(o => {
        const ok = adults.filter(a => Economy.matches(o, a));
        const left = o.expires - api.day;
        return `<div class="order"><div class="who">🧑‍🌾 <b>${esc(o.name)}</b> quer ${esc(Economy.orderText(o))}</div>
          <div class="small">Paga <b>${coin(o.reward)}</b> + ${o.xp} XP · ${left <= 0 ? 'último dia!' : `vence em ${left + 1} dia${left ? 's' : ''}`}</div>
          ${ok.length ? `<div class="call"><select data-o="${o.id}">${ok.map(a => `<option value="${a.id}">${esc(a.name)} (mercado: ${coin(api.price(a))})</option>`).join('')}</select><button data-deliver="${o.id}">Entregar</button></div>`
            : '<div class="small empty">Nenhum animal adulto seu atende ainda.</div>'}</div>`;
      }).join('');
    } else if (mktTab === 'album') {
      body = `<p class="small">A primeira vez que <b>nasce</b> na sua fazenda cada raridade (ou combinação) ganha uma página e uma recompensa.</p><div class="album">` +
        Economy.ALBUM.map(en => {
          const got = e.album[en.key];
          return `<div class="card${got ? ' got' : ''}">${got ? `<img src="${albumPortrait(en.key, got)}">` : '<div class="lock">?</div>'}
            <b>${esc(en.label)}</b><small>${got ? `${esc(got.name)} · dia ${got.day}` : coin(en.reward)}</small></div>`;
        }).join('') + '</div>';
    } else {
      const h = { max: api.herdMax }, cap = Herd.cap(h), n = (cap - Herd.MAX) / 10;
      body = `<p>Vagas no rebanho: <b>${api.animals().length}/${cap}</b> (máximo ${Herd.LIMIT}).</p>
        ${cap < Herd.LIMIT ? `<div class="btns"><button id="buy-slots">🛖 Ampliar celeiro +10 vagas · ${coin(Economy.COST.slots(n))}</button></div>` : '<p class="ok">Celeiro no tamanho máximo.</p>'}
        <h4>Custos</h4><p class="small">🧪 Teste de DNA ${coin(Economy.COST.dna)} · 🌱 Ração de engorda ${coin(Economy.COST.grow)} (ou espere 1 dia) · ⛵ fundadores: preço do dia na Feira.</p>`;
    }
    p.innerHTML = head(`💰 Mercado · ${coin(e.coins)}`) + `<div class="sortbar">${Object.keys(tabs).map(k => `<button data-t="${k}">${tabs[k]}</button>`).join('')}</div><div class="body market">${body}</div>`;
    p.querySelectorAll('button[data-t]').forEach(b => { b.classList.toggle('on', b.dataset.t === mktTab); b.onclick = () => { Sfx.click(); mktTab = b.dataset.t; render(); }; });
    p.querySelectorAll('button[data-deliver]').forEach(b => { b.onclick = () => { const sel = p.querySelector(`select[data-o="${b.dataset.deliver}"]`); api.deliver(+b.dataset.deliver, +sel.value); }; });
    const bs = $('buy-slots'); if (bs) bs.onclick = () => { Sfx.click(); api.buySlots(); };
  }
  // gráfico SVG dos últimos 7 dias do Mercado Global (multiplicador por raça)
  let chartBreed = null;
  function chart7() {
    const hist = Economy.marketHistory(7);
    const names = BREEDS.map(b => b.name);
    if (!chartBreed) chartBreed = names[0];
    const vals = hist.map(h => h.breed[chartBreed] || 1);
    const W = 300, H = 120, lo = 0.6, hi = 1.6;
    const x = i => 20 + i * (W - 30) / 6, y = v => H - 16 - (v - lo) / (hi - lo) * (H - 28);
    const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    return `<p class="small">Multiplicador de preço do <b>Mercado Global</b> nos últimos 7 dias reais (1,00 = normal).</p>
      <select id="chart-b">${names.map(n => `<option ${n === chartBreed ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Preço de ${esc(chartBreed)} em 7 dias">
        <line x1="20" x2="${W - 10}" y1="${y(1)}" y2="${y(1)}" class="base"/>
        <polyline points="${pts}" class="line"/>
        ${vals.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="3"><title>${hist[i].date}: ×${v.toFixed(2)}</title></circle><text x="${x(i)}" y="${H - 2}" text-anchor="middle">${hist[i].date.slice(8)}</text>`).join('')}
        <text x="2" y="${y(1) + 3}">1,0</text>
      </svg>
      <p class="small">Hoje: ×${vals[6].toFixed(2).replace('.', ',')} · máx. da semana ×${Math.max(...vals).toFixed(2).replace('.', ',')} · mín. ×${Math.min(...vals).toFixed(2).replace('.', ',')}</p>`;
  }
  document.addEventListener('change', e => { if (e.target && e.target.id === 'chart-b') { chartBreed = e.target.value; refresh(); } });
  const albumCache = {};
  function albumPortrait(key, got) {
    const k = key + ':' + got.id;
    if (!albumCache[k]) albumCache[k] = api.portraitOf(got.snap);
    return albumCache[k];
  }

  // ===== menu
  function renderMenu(p) {
    p.innerHTML = head('☰ Menu') + `<div class="body menu">
      <button data-a="save">💾 Salvar agora</button>
      <button data-a="export">📤 Exportar save (.json)</button>
      <button data-a="import">📥 Importar save</button>
      <button data-a="help">❓ Controles</button>
      <button data-a="settings">⚙️ Configurações e acessibilidade</button>
      <button data-a="farmer">🧑‍🌾 Personalizar fazendeiro</button>
      <button data-a="online">🌐 Online (mercado e ranking)</button>
      <button data-a="newmode">🆕 Novo jogo: Carreira / Criativo / Desafio</button>
      <button data-a="mode">Modo da ficha: ${api.mode === 'lab' ? '🔬 Lab' : '🎮 Jogo'}</button>
      <button data-a="reset" class="danger">🗑 Novo jogo (apaga tudo)</button>
      <input type="file" id="imp-file" accept=".json,application/json" style="display:none">
      <p class="small">O jogo salva sozinho no navegador a cada 15 s. Use Exportar para backup ou levar para outro PC.</p>
    </div>`;
    p.querySelectorAll('button[data-a]').forEach(b => {
      b.onclick = () => {
        Sfx.click();
        const a = b.dataset.a;
        if (a === 'save') { api.save(); toast('Jogo salvo 💾'); }
        else if (a === 'export') {
          const blob = new Blob([api.exportSave()], { type: 'application/json' });
          const u = URL.createObjectURL(blob);
          const ln = document.createElement('a'); ln.href = u; ln.download = 'voxelanimals-save.json'; ln.click();
          setTimeout(() => URL.revokeObjectURL(u), 2000);
        } else if (a === 'import') $('imp-file').click();
        else if (a === 'help') open('help');
        else if (['settings', 'farmer', 'online', 'newmode'].includes(a)) open(a);
        else if (a === 'mode') { api.mode = api.mode === 'lab' ? 'jogo' : 'lab'; api.saveSettings(); render(); }
        else if (a === 'reset') {
          if (b.dataset.confirm) { api.reset(); return; }
          b.dataset.confirm = '1'; b.textContent = '⚠ Clique de novo: apagar TUDO';
        }
      };
    });
    $('imp-file').onchange = e => {
      const f = e.target.files[0];
      if (!f) return;
      f.text().then(t => api.importSave(t));
    };
  }

  function renderHelp(p) {
    p.innerHTML = head('❓ Controles') + `<div class="body help">
      <table>
        <tr><td>WASD / setas</td><td>andar (Shift corre)</td></tr>
        <tr><td>E</td><td>interagir: porteira, barco da Feira, curral, balança, casa (salvar)</td></tr>
        <tr><td>C</td><td>curral de cruza (ou clique no piso do curral)</td></tr>
        <tr><td>L</td><td>laçar a vaca mais perto / soltar</td></tr>
        <tr><td>Clique na vaca</td><td>ficha com genes, Crescer, Teste de DNA, Descartar</td></tr>
        <tr><td>H</td><td>rebanho</td></tr>
        <tr><td>P</td><td>💰 mercado, pedidos de compradores e álbum</td></tr>
        <tr><td>B</td><td>construir (clique coloca; arraste para cerca e chão)</td></tr>
        <tr><td>R / G / Ctrl+Z</td><td>espelhar / grade / desfazer (no modo construir)</td></tr>
        <tr><td>Roda do mouse</td><td>zoom</td></tr>
        <tr><td>V</td><td>🏘️ vila: loja, veterinária, geneticista, prefeitura</td></tr>
        <tr><td>N</td><td>📬 notificações (tudo o que aconteceu)</td></tr>
        <tr><td>G</td><td>📚 Genépedia (genes descobertos)</td></tr>
        <tr><td>J</td><td>🎮 minigames (rodeio, ordenha, pescaria)</td></tr>
        <tr><td>Q</td><td>🐕 cachorro junta as vacas soltas e traz até você</td></tr>
        <tr><td>0 / 1 / 2 / 3</td><td>pausar / velocidade 1×, 2×, 4×</td></tr>
        <tr><td>O</td><td>📷 modo foto (F salva PNG)</td></tr>
        <tr><td>M</td><td>som liga/desliga</td></tr>
        <tr><td>Esc</td><td>fechar painel / menu</td></tr>
      </table>
      <h4>Como jogar</h4>
      <p>1. Vá ao <b>barco da Feira</b> no cais (sul) e compre fundadores 🪙 de várias raças.<br>
      2. Na ficha, use <b>🚶 Mandar ao curral</b> (ou o <b>laço</b>) para levar um touro e uma vaca ao <b>curral de cruza</b>.<br>
      3. No curral (C ou clique no piso), veja a <b>🔮 previsão do bezerro</b> e aperte Cruzar.<br>
      4. Bezerros crescem sozinhos em 1 dia de jogo (ou com ração de engorda).<br>
      5. Venda os animais ou entregue aos <b>📜 pedidos</b> dos compradores (tecla P). Fique de olho no <b>Mercado Global</b> do dia.<br>
      6. Cuide do rebanho: <b>cocho</b> com ração/feno, <b>bebedouro</b> cheio, <b>abrigo</b> na chuva, vacinas. Animais doentes vão para a <b>quarentena</b>.<br>
      7. Construa a <b>sala de ordenha</b>: vacas paridas dão leite todo dia. Estações (7 dias cada) mudam clima, pelagem e produção.<br>
      8. Siga as <b>🎯 missões</b>, suba de nível, desbloqueie raças e prédios, ganhe a <b>🏆 exposição</b> e crie a sua <b>raça composta</b>.<br>
      9. Complete o <b>📖 álbum</b> de raridades: ⭐ albino, melânico, anão, 4 chifres, gigante e combinações. A meta final é a vaca lendária.</p>
    </div>`;
  }

  // ===== barra de construção
  let buildTab = 'Chão', buildSel = null, buildTool = 'place';
  function buildBar() {
    const b = $('build');
    b.innerHTML = `<div class="tabs">${WorldLib.TABS.map(t => `<button data-tab="${t}">${t}</button>`).join('')}
      <span class="sep"></span>
      <button data-tool="move" title="Mover objeto">✋ Mover</button>
      <button data-tool="erase" title="Apagar">🧹 Apagar</button>
      <button data-x="undo" title="Ctrl+Z">↶ Desfazer</button>
      <button data-x="grid" title="G">▦ Grade</button>
      <button data-x="flip" title="R">⇋ Espelhar</button>
      <button data-x="close" title="B">✕</button></div>
      <div class="items"></div>`;
    b.querySelectorAll('button[data-tab]').forEach(x => { x.onclick = () => { buildTab = x.dataset.tab; renderItems(); }; });
    b.querySelectorAll('button[data-tool]').forEach(x => { x.onclick = () => { Sfx.click(); setTool(buildTool === x.dataset.tool ? 'place' : x.dataset.tool); }; });
    b.querySelectorAll('button[data-x]').forEach(x => {
      x.onclick = () => {
        Sfx.click();
        const a = x.dataset.x;
        if (a === 'undo') api.undo();
        else if (a === 'grid') api.toggleGrid();
        else if (a === 'flip') api.flip();
        else if (a === 'close') api.toggleBuild();
      };
    });
    renderItems();
  }
  function renderItems() {
    const b = $('build');
    b.querySelectorAll('button[data-tab]').forEach(x => x.classList.toggle('on', x.dataset.tab === buildTab));
    b.querySelectorAll('button[data-tool]').forEach(x => x.classList.toggle('on', x.dataset.tool === buildTool));
    const items = WorldLib.CATALOG.filter(d => d.tab === buildTab);
    b.querySelector('.items').innerHTML = items.map(d => `<button data-id="${d.id}" class="${buildSel === d.id && buildTool === 'place' ? 'on' : ''}"><span class="ico">${api.itemIcon(d)}</span>${esc(d.name)}</button>`).join('');
    b.querySelectorAll('.items button').forEach(x => {
      x.onclick = () => {
        Sfx.click();
        buildSel = buildSel === x.dataset.id && buildTool === 'place' ? null : x.dataset.id;
        buildTool = 'place';
        api.selectBuild(buildSel, buildTool);
        renderItems();
      };
    });
  }
  function setTool(t) { buildTool = t; if (t !== 'place') buildSel = null; api.selectBuild(buildSel, buildTool); renderItems(); }
  function showBuild(on) {
    $('build').style.display = on ? 'block' : 'none';
    if (!on) { buildSel = null; buildTool = 'place'; }
    renderItems();
  }
  function clearBuildSel() { buildSel = null; buildTool = 'place'; renderItems(); }

  window.UI = { init, toast, hint, hud, label, openSheet, open, closeAll, isOpen, refresh, toggle, showBuild, clearBuildSel, register, predictHtml, trend,
    h: { $, esc, m, fmt, coin, pct, head, el }, get api() { return api; }, get kind() { return panelKind; }, get sheetId() { return sheetId; } };
})();
