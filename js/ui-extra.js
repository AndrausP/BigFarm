// UI extra: painéis da fase 2 (vila, notificações, Genépedia, laboratório, leilão, barco raro, expedição,
// minigames, árvore visual, comparador, código do animal, raça composta, configurações, fazendeiro,
// modo de jogo, exposição, troféus) + minimapa. Registra cada painel em UI.register.
(function () {
  'use strict';
  const { $, esc, m, fmt, coin, pct, head } = UI.h;
  const api = () => UI.api;
  const R = (name, fn) => UI.register(name, fn);
  const bind = (p, sel, fn) => p.querySelectorAll(sel).forEach(b => { b.onclick = e => { e.stopPropagation(); Sfx.click(); fn(b, e); }; });
  const stopKeys = p => p.querySelectorAll('input,textarea,select').forEach(i => { i.onkeydown = e => e.stopPropagation(); });
  const hearts = n => '❤'.repeat(n) + '♡'.repeat(4 - n);

  // ===================================================================== mais (atalhos)
  R('more', p => {
    const items = [['village', '🏘️ Vila (V)'], ['notes', '📬 Notificações (N)'], ['genepedia', '📚 Genépedia (G)'], ['lab', '🔬 Laboratório'],
      ['minis', '🎮 Minigames (J)'], ['trophies', '🏆 Troféus e exposição'], ['expedition', '🧭 Expedição'], ['auction', '🔨 Leilão'], ['importcode', '📦 Receber animal de amigo'],
      ['online', '🌐 Online'], ['settings', '⚙️ Configurações'], ['farmer', '🧑‍🌾 Fazendeiro'], ['help', '❓ Controles']];
    p.innerHTML = head('✚ Mais') + `<div class="body menu">${items.map(([k, l]) => `<button data-k="${k}">${l}</button>`).join('')}
      <div class="btns"><button data-sp="0">⏸</button><button data-sp="1">1×</button><button data-sp="2">2×</button><button data-sp="4">4×</button><button data-x="photo">📷 Foto (O)</button><button data-x="dog">🐕 Juntar (Q)</button></div></div>`;
    bind(p, 'button[data-k]', b => UI.open(b.dataset.k));
    bind(p, 'button[data-sp]', b => api().setSpeed(+b.dataset.sp));
    bind(p, 'button[data-x]', b => { if (b.dataset.x === 'photo') api().togglePhoto(); else { UI.closeAll(); api().herdDog(); } });
  });

  // ===================================================================== vila
  let vTab = 'loja';
  R('village', p => {
    const A = api(), f = A.farm, N = Goals.NPCS;
    const tabs = { loja: `${N.loja.icon} Loja`, vet: `${N.vet.icon} Veterinária`, gen: `${N.gen.icon} Geneticista`, pref: `${N.pref.icon} Prefeitura` };
    const fl = k => A.npcLevel(k);
    let body = `<p class="npc"><b>${N[vTab].name}</b> · ${N[vTab].role} · amizade <span class="hearts">${hearts(fl(vTab))}</span> <small>(cada coração = 5% de desconto)</small></p>`;
    if (vTab === 'loja') {
      body += `<p class="small">Estoque: 🌾 ração ${f.feed.racao} · 🟨 feno ${f.feed.feno} · 🧂 sal ${f.feed.sal} · 🍎 petisco ${f.feed.petisco} · 💊 remédio ${f.feed.remedio} · 💉 vacina ${f.feed.vacina} · 💧 água ${Math.round(f.water)}%</p>
        <div class="shop">${Goals.SHOP.map(it => `<div class="item"><b>${it.icon} ${esc(it.label)}</b><small>${esc(it.desc)}</small><button data-buy="${it.id}">${coin(Math.round(it.cost * Goals.discount(f, 'loja')))}</button></div>`).join('')}</div>`;
      const ev = Life.realEvent();
      if (ev) body += `<p class="news">${ev.label}: o acessório <b>${esc(Life.ACCESSORIES[ev.acc].label)}</b> é grátis! Coloque pela ficha do animal.</p>`;
      body += `<p class="small">Sem <b>cocho</b> construído os animais pastam (crescem devagar). Com cocho, consomem ração/feno todo dia.</p>`;
    } else if (vTab === 'vet') {
      const sick = A.animals().filter(a => a.disease), unv = A.animals().filter(a => (a.vaccUntil || 0) <= A.now);
      body += `<p>Doentes: <b>${sick.length}</b> · sem vacina: <b>${unv.length}</b></p>
        ${sick.map(a => `<div class="pick"><img src="${A.portrait(a.id)}">${esc(Life.displayName(a))} · ${Life.DISEASES[a.disease].icon} ${esc(Life.DISEASES[a.disease].label)} · saúde ${Math.round(a.health)}<button data-treat="${a.id}">💊 Tratar</button></div>`).join('')}
        <div class="btns">${sick.length ? '<button data-x="treatAll">💊 Tratar todos</button>' : ''}<button data-x="vaccAll">💉 Vacinar todo o rebanho (${coin(Math.round(20 * Goals.discount(f, 'vet')))} cada)</button></div>
        <h4>Doenças</h4>${Object.values(Life.DISEASES).map(d => `<p class="small">${d.icon} <b>${esc(d.label)}</b>: ${esc(d.symptom)}${d.contagious ? ' · contagiosa: isole na 🏥 quarentena' : ''}</p>`).join('')}
        <p class="small">Partos difíceis (musculatura dupla) chamam a Dra. Helena automaticamente (🪙150).</p>`;
    } else if (vTab === 'gen') {
      body += `<p>“Genes não mentem. Faça o Teste de DNA para descobrir portadores escondidos e ganhar o selo ✅ certificado (+10% no preço).”</p>
        <div class="btns"><button data-go="genepedia">📚 Genépedia</button><button data-go="lab">🔬 Laboratório</button></div>
        <h4>Raças compostas registradas</h4>${f.composites.map(c => `<p>📜 <b>${esc(c.name)}</b>: ${Genome.topBreeds(c.profile).map(([k, v]) => `${esc(k)} ${pct(v)}`).join(' · ')}</p>`).join('') || '<p class="small">Nenhuma ainda. Cruze uma linhagem mestiça por 5 gerações e registre pela ficha.</p>'}`;
    } else {
      body += `<p>“Ajude a vila a crescer e a vila ajuda você.”</p>` + Goals.PROJECTS.map(P => `<div class="order"><b>${esc(P.name)}</b> · ${f.village.projects[P.id] ? '✅ concluído' : coin(P.cost)}<div class="small">${esc(P.desc)}</div>${f.village.projects[P.id] ? '' : `<button data-proj="${P.id}">Financiar</button>`}</div>`).join('');
    }
    p.innerHTML = head('🏘️ Vila') + `<div class="sortbar">${Object.keys(tabs).map(k => `<button data-t="${k}" class="${k === vTab ? 'on' : ''}">${tabs[k]}</button>`).join('')}</div><div class="body">${body}</div>`;
    bind(p, 'button[data-t]', b => { vTab = b.dataset.t; A.talk(vTab); });
    bind(p, 'button[data-buy]', b => A.shopBuy(b.dataset.buy));
    bind(p, 'button[data-treat]', b => A.treat(+b.dataset.treat));
    bind(p, 'button[data-proj]', b => A.fundProject(b.dataset.proj));
    bind(p, 'button[data-go]', b => UI.open(b.dataset.go));
    bind(p, 'button[data-x]', b => { if (b.dataset.x === 'treatAll') A.treatAll(); else A.vaccinateAll(); });
  });

  // ===================================================================== notificações
  R('notes', p => {
    const A = api(), notes = A.farm.notes.slice().reverse();
    A.markRead();
    p.innerHTML = head('📬 Notificações') + `<div class="body notes">${notes.map(n => `<div class="note ${n.kind}"><small>Dia ${n.day}</small> ${esc(n.msg)}</div>`).join('') || '<p class="empty">Nada por enquanto.</p>'}</div>`;
  });

  // ===================================================================== Genépedia
  R('genepedia', p => {
    const A = api(), g = A.farm.gene;
    const known = Genome.MEND.filter(M => g[M.id]).length;
    p.innerHTML = head(`📚 Genépedia (${known}/${Genome.MEND.length})`) + `<div class="body">
      <p class="small">Genes começam <b>desconhecidos</b>. Você descobre um gene quando ele aparece num bezerro (homozigoto visível) ou num 🧪 Teste de DNA.</p>
      ${g._add ? '<p>✅ <b>Genes aditivos</b> (tamanho, úbere, calma, curiosidade, chifre, fertilidade, resistência, marmoreio): muitos genes pequenos somados.</p>' : '<p>❔ Genes aditivos: faça um Teste de DNA.</p>'}
      ${Genome.MEND.map(M => g[M.id] ? `<div class="gene"><b>${esc(M.label)}</b> <code>${esc(M.id)}</code><br><small>${esc(Goals.GENE_INFO[M.id] || '')}</small></div>` : `<div class="gene lock">❔ Gene ?? <small>(desconhecido)</small></div>`).join('')}
    </div>`;
  });

  // ===================================================================== laboratório + banco de sêmen
  R('lab', p => {
    const A = api(), f = A.farm;
    const hasLab = A.has('laboratorio') || A.creative;
    const fb = f.lab.semen ? A.famousBull() : null;
    p.innerHTML = head('🔬 Laboratório') + `<div class="body">
      ${hasLab ? '' : '<p class="warn">Construa um 🔬 Laboratório (B → Estruturas, nível 4) para pesquisar.</p>'}
      ${Goals.LAB.map(L => `<div class="order"><b>${esc(L.name)}</b> · ${f.lab[L.id] ? '✅ pesquisado' : coin(L.cost)}${L.req && !f.lab[L.req] ? ` <small>(precisa de ${esc(Goals.LAB.find(x => x.id === L.req).name)})</small>` : ''}
        <div class="small">${esc(L.desc)}</div>${!f.lab[L.id] && hasLab ? `<button data-r="${L.id}">Pesquisar</button>` : ''}</div>`).join('')}
      ${f.lab.semen ? `<h4>🧊 Botijão de sêmen</h4>
        ${f.semen.map((d, i) => `<div class="pick">🧊 <b>${esc(d.name)}</b> · ${d.doses} dose(s)${d.famous ? ' · ⭐ famoso' : ''}<button data-sell="${i}">Vender 1</button></div>`).join('') || '<p class="small">Vazio. Colete de um touro (ficha → 🧊 Coletar sêmen) ou compre o touro famoso do dia.</p>'}
        <div class="order">⭐ <b>Touro famoso de hoje:</b> ${esc(fb.name)} · ${coin(fb.price)} / dose<div class="small">Mesmo touro para todos os jogadores hoje.</div><button data-x="famous">Comprar dose</button></div>
        <p class="small">Para inseminar: abra o curral com a vaca dentro e use 🧊 Inseminar (não precisa de touro no curral).</p>` : ''}
    </div>`;
    bind(p, 'button[data-r]', b => A.research(b.dataset.r));
    bind(p, 'button[data-sell]', b => A.sellSemen(+b.dataset.sell));
    bind(p, 'button[data-x]', () => A.buyFamous());
  });

  // ===================================================================== transferência de embrião
  R('embryo', (p, arg) => {
    const A = api(), dam = A.animal(arg.dam), sire = A.animal(arg.sire);
    if (!dam || !sire) { UI.closeAll(); return; }
    const cands = A.animals().filter(a => a.sex === 'F' && !a.calf && !a.preg && a.id !== dam.id && !a.disease && !a.retired);
    p.innerHTML = head('🧫 Transferência de embrião') + `<div class="body">
      <p>Embriões de <b>${esc(Life.displayName(dam))}</b> × <b>${esc(Life.displayName(sire))}</b> vão para até 3 barrigas de aluguel (🪙200 cada). A mãe genética não fica prenhe.</p>
      ${cands.map(a => `<label class="pick"><input type="checkbox" value="${a.id}"><img src="${A.portrait(a.id)}">${esc(Life.displayName(a))}</label>`).join('') || '<p class="empty">Nenhuma vaca adulta livre para ser barriga de aluguel.</p>'}
      <div class="btns"><button class="big" id="emb-go">🧫 Transferir</button></div></div>`;
    const go = $('emb-go');
    if (go) go.onclick = () => { const ids = Array.from(p.querySelectorAll('input:checked')).map(i => +i.value); if (!ids.length) { UI.toast('Escolha ao menos uma vaca.'); return; } A.embryo(String(sire.id), dam.id, ids); UI.closeAll(); };
  });

  // ===================================================================== leilão
  let lastBids = null;
  R('auction', p => {
    const A = api(), au = A.farm.auction, today = au.day === A.day;
    const mine = A.animals().filter(a => !a.calf);
    p.innerHTML = head('🔨 Leilão no cais') + `<div class="body">
      ${today ? '' : `<p>O leilão acontece a cada 7 dias (próximo no dia ${A.day + (7 - A.day % 7) % 7 || A.day + 7}).</p>`}
      ${today ? `<h4>Lotes de hoje</h4>${au.lots.map((lot, i) => { const an = A.lotAnimal(lot); return `<div class="pick"><img src="${A.portraitOf(an)}"><div>${esc(BREEDS[lot.breed].name)} ${lot.sex === 'M' ? '♂' : '♀'} · ${m(Genome.phenotype(an).info.adultHeight)}<br><small>${esc(Genome.phenotype(an).info.badges.join(' '))}</small></div>${lot.sold ? '<b>vendido</b>' : `<button data-bid="${i}">Lance vencedor ${coin(A.lotPrice(lot) + 10)}</button>`}</div>`; }).join('')}
        <h4>Leiloar um animal seu (1 por leilão)</h4>${au.soldMine ? '<p class="ok">Você já leiloou hoje.</p>' : `<div class="call"><select id="au-pick">${mine.map(a => `<option value="${a.id}">${esc(Life.displayName(a))} (tabela ${coin(A.price(a))})</option>`).join('')}</select><button id="au-sell">🔨 Leiloar</button></div>`}
        ${lastBids ? `<div class="bids">${lastBids.bids.map(b => `<span>${coin(b)}</span>`).join(' → ')} <b>Vendido!</b></div>` : ''}` : ''}
    </div>`;
    bind(p, 'button[data-bid]', b => A.bidLot(+b.dataset.bid));
    const s = $('au-sell'); if (s) s.onclick = () => { lastBids = A.auctionSell(+$('au-pick').value); UI.refresh(); };
  });

  // ===================================================================== barco raro
  R('rare', p => {
    const A = api(), rr = A.farm.rare;
    const ok = rr && rr.day === A.day && !rr.sold;
    p.innerHTML = head('🚢 Barco raro') + `<div class="body">${ok ? `<p>Hoje o barco trouxe <b>${esc(rr.breed)}</b>, raça que não aparece na Feira. ${esc(Genome.BREED_INFO[rr.breed] || '')}</p>
      <p>Preço: <b>${coin(Economy.BASE[rr.breed] || 1500)}</b> · precisa de fazenda nível 3.</p>
      <div class="btns"><button data-s="M">+ ♂ Touro</button><button data-s="F">+ ♀ Vaca</button></div>` : '<p>O Barco raro passa a cada 7 dias (no 3º dia da semana) com uma raça especial.</p>'}</div>`;
    bind(p, 'button[data-s]', b => { A.buyRare(b.dataset.s); UI.closeAll(); });
  });

  // ===================================================================== expedição
  R('expedition', p => {
    const A = api(), okP = A.farm.village.projects.ponte || A.creative;
    p.innerHTML = head('🧭 Expedição às ilhas') + `<div class="body">
      ${okP ? '' : '<p class="warn">A ponte está quebrada. Financie 🌉 Consertar a ponte na Prefeitura (V).</p>'}
      <p>Cada expedição custa ${coin(Goals.EXPEDITION_COST)} e traz 2 animais <b>selvagens</b> (genes raros, sem raça). 30% de chance de virem doentes: use a 🏥 quarentena.</p>
      ${Genome.WILD.map(w => `<div class="order"><b>🏝️ ${esc(w.island)}</b>${okP ? `<button data-i="${esc(w.island)}">Partir</button>` : ''}</div>`).join('')}</div>`;
    bind(p, 'button[data-i]', b => { A.expedition(b.dataset.i); UI.closeAll(); });
  });

  // ===================================================================== exposição e troféus
  R('show', p => {
    const res = api().lastShow() || [];
    p.innerHTML = head('🏆 Exposição de gado') + `<div class="body">${res.map(r => `<div class="order"><b>${esc(r.cat.label)}</b><br>${r.animal ? `${r.place === 1 ? '🥇' : r.place === 2 ? '🥈' : r.place === 3 ? '🥉' : '🎗️'} ${esc(Life.displayName(r.animal))} · ${r.place}º lugar · ${r.score} pts (melhor rival ${r.npcBest})${r.prize ? ' · ' + coin(r.prize) : ''}` : '<small>Nenhum animal elegível.</small>'}</div>`).join('') || '<p>Sem resultados ainda.</p>'}
      <p class="small">A cada ${Goals.SHOW_EVERY} dias. Vínculo, saúde e a função “De exposição” dão pontos extras.</p></div>`;
  });
  R('trophies', p => {
    const f = api().farm;
    p.innerHTML = head('🏆 Troféus') + `<div class="body">${f.show.trophies.map(t => `<p>🏆 Dia ${t.day} · <b>${esc(t.cat)}</b> · ${esc(t.name)}</p>`).join('') || '<p class="empty">Nenhum troféu ainda.</p>'}
      <p class="small">Próxima exposição no dia ${Math.ceil((api().day + 1) / Goals.SHOW_EVERY) * Goals.SHOW_EVERY}. Missões concluídas: ${Object.keys(f.missions.done).length}/${Goals.MISSIONS.length}.</p>
      <h4>Estatísticas</h4><p class="small">🥛 ${fmt(f.stats.milk)} L · 💉 ${f.stats.vacc} vacinas · 💊 ${f.stats.treated} tratamentos · 🔨 ${f.stats.auctions} lotes · 🧭 ${f.stats.expeditions} expedições · 🕊️ ${f.stats.deaths} mortes</p></div>`;
  });

  // ===================================================================== árvore visual (pedigree)
  R('tree', (p, id) => {
    const A = api();
    const node = (pid, depth) => {
      if (!pid || depth > 3) return '<div class="tn empty">—</div>';
      const live = A.animal(pid), pd = A.ped(pid) || {};
      const name = live ? Life.displayName(live) : (pd.n || '#' + pid);
      const img = live ? `<img src="${A.portrait(pid)}">` : '<div class="ghost">🕊️</div>';
      const kids = depth < 3 ? `<div class="tk2">${node(live ? live.sire : pd.s, depth + 1)}${node(live ? live.dam : pd.d, depth + 1)}</div>` : '';
      return `<div class="tw"><div class="tn ${(live ? live.sex : pd.x) === 'M' ? 'm' : 'f'}" data-id="${live ? pid : ''}">${img}<small>${esc(name)}</small>${pd.F ? `<i>F ${Math.round(pd.F * 100)}%</i>` : ''}</div>${kids}</div>`;
    };
    p.innerHTML = head('🌳 Árvore genealógica') + `<div class="body tree">${node(id, 0)}</div><p class="small" style="padding:0 12px">Azul = macho, rosa = fêmea, 🕊️ = fora do rebanho. Clique para abrir a ficha.</p>`;
    p.querySelectorAll('.tn[data-id]').forEach(t => { if (t.dataset.id) t.onclick = () => UI.openSheet(+t.dataset.id); });
  });

  // ===================================================================== comparador
  R('compare', (p, arg) => {
    const A = api(), a = A.animal(arg.a), list = A.animals();
    if (!a) { UI.closeAll(); return; }
    const b = A.animal(arg.b) || list.find(x => x.id !== a.id);
    const row = (lab, f) => `<tr><td>${lab}</td><td>${f(a)}</td><td>${b ? f(b) : ''}</td></tr>`;
    const inf = x => Genome.phenotype(x).info;
    p.innerHTML = head('⚖️ Comparar') + `<div class="body">
      <select id="cmp-b">${list.filter(x => x.id !== a.id).map(x => `<option value="${x.id}" ${b && x.id === b.id ? 'selected' : ''}>${esc(Life.displayName(x))}</option>`).join('')}</select>
      <table class="cmp"><tr><th></th><th><img src="${A.portrait(a.id)}"><br>${esc(Life.displayName(a))}</th><th>${b ? `<img src="${A.portrait(b.id)}"><br>${esc(Life.displayName(b))}` : ''}</th></tr>
        ${row('📏 Altura adulta', x => m(inf(x).adultHeight))}
        ${row('💰 Preço', x => coin(A.price(x)))}
        ${row('🥩 Corte', x => coin(A.meatPrice(x)))}
        ${row('⚖️ Peso', x => Life.weightKg(x) + ' kg')}
        ${row('🥛 Úbere', x => pct(Genome.addScore(x.genome, 'U')))}
        ${row('😌 Calma', x => pct(inf(x).temper.calm))}
        ${row('💞 Fertilidade', x => pct(inf(x).fert))}
        ${row('🛡️ Resistência', x => pct(inf(x).resist))}
        ${row('🥩 Marmoreio', x => pct(inf(x).marbling))}
        ${row('🧬 Endogamia', x => pct(inf(x).F))}
        ${row('❤️ Saúde', x => Math.round(x.health ?? 100))}
        ${row('⭐ Raridades', x => esc(inf(x).badges.join(' ') || '—'))}
      </table></div>`;
    const s = $('cmp-b'); if (s) s.onchange = () => UI.open('compare', { a: a.id, b: +s.value });
  });

  // ===================================================================== código do animal
  R('code', (p, id) => {
    const A = api(), a = A.animal(id), code = A.exportCode(id);
    p.innerHTML = head('📦 Código do animal') + `<div class="body"><p>Mande este código para um amigo: ele recebe uma <b>cópia</b> de ${esc(Life.displayName(a))} (você não perde o animal).</p>
      <textarea readonly id="code-out" rows="4">${esc(code)}</textarea><div class="btns"><button id="code-copy">📋 Copiar</button><button data-go="importcode">📥 Receber de amigo</button></div></div>`;
    $('code-copy').onclick = () => { const t = $('code-out'); t.select(); try { navigator.clipboard.writeText(t.value); } catch (e) { document.execCommand('copy'); } UI.toast('Código copiado.'); };
    bind(p, 'button[data-go]', () => UI.open('importcode'));
  });
  R('importcode', p => {
    p.innerHTML = head('📥 Receber animal de amigo') + `<div class="body"><p>Cole o código (começa com <code>VA1.</code>). Frete: 🪙100. Cada código vale uma vez por fazenda.</p>
      <textarea id="code-in" rows="4" placeholder="VA1...."></textarea><div class="btns"><button id="code-go" class="big">📦 Receber</button></div></div>`;
    stopKeys(p);
    $('code-go').onclick = () => { api().importCode($('code-in').value); UI.closeAll(); };
  });

  // ===================================================================== renomear / raça composta
  R('rename', (p, id) => {
    const a = api().animal(id);
    p.innerHTML = head('✏️ Nome do animal') + `<div class="body"><input id="nick" maxlength="18" value="${esc(a.nick || '')}"><div class="btns"><button id="nick-ok" class="big">Salvar</button></div></div>`;
    stopKeys(p);
    const i = $('nick'); i.focus(); i.select();
    const go = () => { api().rename(id, i.value); UI.openSheet(id); };
    $('nick-ok').onclick = go; i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  });
  R('composite', (p, id) => {
    const A = api(), a = A.animal(id), ck = A.compositeCheck(id);
    p.innerHTML = head('📜 Registrar raça composta') + `<div class="body">
      <p>Composição: ${Genome.topBreeds(a.purity).map(([k, v]) => `${esc(k)} ${pct(v)}`).join(' · ')}</p>
      ${ck.ok ? `<p class="ok">Linhagem estável: ${ck.fam.length} animais da geração 4+ com essa composição.</p>
        <input id="cname" maxlength="24" placeholder="Nome da sua raça"><div class="btns"><button id="c-ok" class="big">📜 Registrar</button></div>
        <p class="small">Animais com essa composição passam a nascer com o nome da raça e valem +30%.</p>` : `<p class="warn">${esc(ck.msg)}</p>`}</div>`;
    stopKeys(p);
    const b = $('c-ok'); if (b) b.onclick = () => { A.registerComposite(id, $('cname').value); UI.openSheet(id); };
  });

  // ===================================================================== minigames
  R('minis', p => {
    p.innerHTML = head('🎮 Minigames') + `<div class="body menu">
      <button data-g="rodeio">🤠 Rodeio: clique na hora certa para segurar o touro</button>
      <button data-g="ordenha">🥛 Ordenha: alterne esquerda/direita no ritmo</button>
      <button data-g="pescaria">🎣 Pescaria: puxe quando o peixe morder</button>
      <p class="small">Até 3 prêmios por minigame por dia de jogo.</p></div>`;
    bind(p, 'button[data-g]', b => UI.open('mini', b.dataset.g));
  });
  let gameTimer = null;
  function stopGame() { if (gameTimer) { clearInterval(gameTimer); gameTimer = null; } }
  R('mini', (p, g) => {
    stopGame();
    const T0 = performance.now();
    if (g === 'rodeio') {
      let pos = 0.5, vel = 0, score = 0, alive = true, last = T0;
      p.innerHTML = head('🤠 Rodeio') + `<div class="body"><p>O touro pula! Mantenha o ponteiro na faixa verde clicando <b>◀</b> e <b>▶</b>. Quanto mais tempo, mais moedas.</p>
        <div class="meter"><i class="zone"></i><i class="needle" id="needle"></i></div><p id="g-st">0,0 s</p>
        <div class="btns"><button id="g-l" class="big">◀</button><button id="g-r" class="big">▶</button></div></div>`;
      $('g-l').onclick = () => { vel -= 0.35; }; $('g-r').onclick = () => { vel += 0.35; };
      gameTimer = setInterval(() => {
        if (!alive || !$('needle')) { stopGame(); return; }
        const t = performance.now(), dt = (t - last) / 1000; last = t;
        vel += (Math.random() - 0.5) * 3.2 * dt * (1 + score / 8); vel *= 0.985; pos += vel * dt;
        score += dt;
        $('needle').style.left = (pos * 100) + '%';
        $('g-st').textContent = score.toFixed(1).replace('.', ',') + ' s';
        if (pos < 0.18 || pos > 0.82) { alive = false; stopGame(); const c = api().miniReward('rodeio', score * 8); $('g-st').textContent = `Caiu em ${score.toFixed(1).replace('.', ',')} s! Prêmio: 🪙${c}`; }
      }, 33);
    } else if (g === 'ordenha') {
      let side = null, n = 0, miss = 0, left = 10;
      p.innerHTML = head('🥛 Ordenha') + `<div class="body"><p>Alterne <b>esquerda</b> e <b>direita</b> o mais rápido que puder, sem repetir o lado. 10 segundos!</p>
        <p id="g-st">0 L</p><div class="btns"><button id="g-l" class="big">🤜 Esquerda</button><button id="g-r" class="big">🤛 Direita</button></div></div>`;
      const hit = s => { if (left <= 0) return; if (side === s) miss++; else n++; side = s; $('g-st').textContent = `${(n * 0.1).toFixed(1).replace('.', ',')} L · ${left.toFixed(1).replace('.', ',')} s`; };
      $('g-l').onclick = () => hit('l'); $('g-r').onclick = () => hit('r');
      gameTimer = setInterval(() => {
        if (!$('g-st')) { stopGame(); return; }
        left = 10 - (performance.now() - T0) / 1000;
        if (left <= 0) { stopGame(); const c = api().miniReward('ordenha', Math.max(0, n - miss * 2) * 1.5); $('g-st').textContent = `${(n * 0.1).toFixed(1).replace('.', ',')} L tirados! Prêmio: 🪙${c}`; }
      }, 100);
    } else {
      let round = 0, fish = 0, state = 'wait', biteAt = 0;
      p.innerHTML = head('🎣 Pescaria') + `<div class="body"><p>Espere a boia afundar (🐟❗) e clique <b>Puxar</b> rápido. 5 tentativas.</p>
        <div class="bobber" id="bob">〰️🎈〰️</div><p id="g-st">Tentativa 1/5</p><div class="btns"><button id="g-p" class="big">🎣 Puxar</button></div></div>`;
      const next = () => { state = 'wait'; biteAt = performance.now() + 1200 + Math.random() * 3000; if ($('bob')) $('bob').textContent = '〰️🎈〰️'; };
      next();
      $('g-p').onclick = () => {
        if (round >= 5) return;
        const now = performance.now();
        if (state === 'bite' && now - biteAt < 650) { fish++; $('g-st').textContent = `🐟 Pegou! (${fish})`; } else $('g-st').textContent = state === 'wait' ? 'Cedo demais! O peixe fugiu.' : 'Tarde demais!';
        round++;
        if (round >= 5) { stopGame(); const c = api().miniReward('pescaria', fish * 18); $('g-st').textContent = `${fish} peixe(s)! Prêmio: 🪙${c}`; return; }
        next();
      };
      gameTimer = setInterval(() => {
        if (!$('bob')) { stopGame(); return; }
        const now = performance.now();
        if (state === 'wait' && now >= biteAt) { state = 'bite'; $('bob').textContent = '〰️🐟❗〰️'; }
        if (state === 'bite' && now - biteAt > 900) { state = 'gone'; $('bob').textContent = '〰️💨〰️'; }
      }, 50);
    }
  });

  // ===================================================================== configurações / acessibilidade
  R('settings', p => {
    const s = api().settings;
    const chk = (k, l) => `<label class="opt"><input type="checkbox" data-k="${k}" ${s[k] ? 'checked' : ''}> ${l}</label>`;
    p.innerHTML = head('⚙️ Configurações') + `<div class="body">
      <h4>Som</h4>${chk('music', '🎵 Música procedural')}<label class="opt">Volume da música <input type="range" min="0" max="1" step="0.05" data-r="musicVol" value="${s.musicVol}"></label>
      <h4>Acessibilidade</h4>
      <label class="opt">Tamanho do texto <input type="range" min="0.85" max="1.5" step="0.05" data-r="fontScale" value="${s.fontScale}"></label>
      <label class="opt">Tamanho da interface (toque) <input type="range" min="0.85" max="1.6" step="0.05" data-r="uiScale" value="${s.uiScale}"></label>
      ${chk('cb', '🎨 Modo daltônico (cores com símbolos e alto contraste)')}
      ${chk('noParticles', '✨ Desligar partículas (chuva, corações, brilho)')}
      ${chk('noShake', '⚡ Suavizar relâmpagos')}
      <h4>Celular / tablet</h4>
      <label class="opt">Controles de toque <select data-s="touch"><option value="auto" ${s.touch === 'auto' ? 'selected' : ''}>automático</option><option value="on" ${s.touch === 'on' ? 'selected' : ''}>sempre</option><option value="off" ${s.touch === 'off' ? 'selected' : ''}>nunca</option></select></label>
    </div>`;
    p.querySelectorAll('input[data-k]').forEach(i => { i.onchange = () => api().setSetting(i.dataset.k, i.checked); });
    p.querySelectorAll('input[data-r]').forEach(i => { i.oninput = () => api().setSetting(i.dataset.r, +i.value); });
    p.querySelectorAll('select[data-s]').forEach(i => { i.onchange = () => { api().setSetting(i.dataset.s, i.value); if (window.TouchCtl) TouchCtl.apply(); }; });
    stopKeys(p);
  });

  // ===================================================================== fazendeiro
  R('farmer', p => {
    const f = api().farm.farmer;
    const PAL = ['#c4463a', '#2c6bd3', '#2ca44a', '#e0b020', '#a23ad3', '#e07a20', '#3a3a3a', '#f0f0f0', '#3e64ac', '#7a4e26', '#e2be6e', '#d36fa0'];
    const row = (k, l) => `<h4>${l}</h4><div class="swatches">${PAL.map(c => `<button data-k="${k}" data-c="${c}" style="background:${c}" class="${f[k] === c ? 'on' : ''}" aria-label="${c}"></button>`).join('')}</div>`;
    p.innerHTML = head('🧑‍🌾 Fazendeiro') + `<div class="body">${row('shirt', 'Camisa')}${row('overalls', 'Macacão')}${row('hat', 'Chapéu')}</div>`;
    bind(p, 'button[data-k]', b => { api().setFarmer(b.dataset.k, b.dataset.c); });
  });

  // ===================================================================== novo jogo com modo
  R('newmode', p => {
    p.innerHTML = head('🆕 Novo jogo') + `<div class="body"><p class="warn">⚠ Apaga a fazenda atual (exporte antes pelo Menu se quiser guardar).</p>
      <div class="order"><b>🌾 Carreira</b><div class="small">Moedas, missões, doenças e níveis. O jogo completo.</div><button data-m="carreira">Começar</button></div>
      <div class="order"><b>🎨 Criativo</b><div class="small">Tudo grátis e liberado, sem mortes nem doenças. Para construir e experimentar genética.</div><button data-m="criativo">Começar</button></div>
      <div class="order"><b>🏁 Desafio da semana</b><div class="small">Todo mundo recebe os mesmos fundadores e a mesma meta esta semana (${esc(Goals.weekKey())}). Compare o código de resultado com amigos.</div><button data-m="desafio">Começar</button></div></div>`;
    bind(p, 'button[data-m]', b => { if (b.dataset.confirm) { api().newGame(b.dataset.m); return; } b.dataset.confirm = '1'; b.textContent = '⚠ Clique de novo para apagar e começar'; });
  });

  // ===================================================================== minimapa
  const MM = 150;
  let mmCanvas = null, mmBase = null, mmVer = -1, mmT = 0;
  UI.minimap = d => {
    const host = $('minimap');
    if (!host) return;
    if (!mmCanvas) { mmCanvas = document.createElement('canvas'); host.appendChild(mmCanvas); host.onclick = () => host.classList.toggle('big'); }
    const big = host.classList.contains('big'), sz = big ? 300 : MM;
    const sc = sz / Math.max(d.W, d.H), w = Math.round(d.W * sc), h = Math.round(d.H * sc);
    if (mmCanvas.width !== w) { mmCanvas.width = w; mmCanvas.height = h; mmVer = -1; }
    mmT++;
    if (d.ver !== mmVer || mmT % 20 === 0) {
      mmVer = d.ver;
      if (!mmBase) mmBase = document.createElement('canvas');
      mmBase.width = w; mmBase.height = h;
      const bx = mmBase.getContext('2d'); bx.imageSmoothingEnabled = true;
      bx.drawImage(d.src, 0, 0, d.W, d.H, 0, 0, w, h);
    }
    const c = mmCanvas.getContext('2d');
    c.drawImage(mmBase, 0, 0);
    d.cows.forEach(([x, y, k]) => { c.fillStyle = k === 2 ? '#e04040' : (k === 1 ? '#ffd84a' : '#fff'); c.fillRect(Math.round(x * sc) - 1, Math.round(y * sc) - 1, 2, 2); });
    if (d.dog) { c.fillStyle = '#b07a3e'; c.fillRect(Math.round(d.dog[0] * sc) - 1, Math.round(d.dog[1] * sc) - 1, 2, 2); }
    c.fillStyle = '#ff3030'; c.strokeStyle = '#fff';
    c.beginPath(); c.arc(d.player[0] * sc, d.player[1] * sc, 3, 0, Math.PI * 2); c.fill(); c.stroke();
  };
})();
