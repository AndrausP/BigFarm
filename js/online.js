// Online (opcional): mercado entre jogadores e ranking semanal via Supabase (REST).
// Fica DESLIGADO até o jogador colar a URL e a chave anônima do projeto em ☰ Menu → 🌐 Online.
// Passo a passo para criar o projeto e as tabelas: docs/online-setup.md
(function () {
  'use strict';
  const scene = () => window.VA && VA.scene.getScene('Main');
  const cfg = () => { const s = scene(); return (s && s.settings && s.settings.online) || {}; };
  const configured = () => { const c = cfg(); return !!(c.url && c.key && /^https:\/\//.test(c.url)); };
  async function req(path, opts) {
    const c = cfg();
    if (!configured()) throw new Error('Online não configurado.');
    const r = await fetch(c.url.replace(/\/$/, '') + '/rest/v1/' + path, Object.assign({}, opts, {
      headers: Object.assign({ apikey: c.key, Authorization: 'Bearer ' + c.key, 'Content-Type': 'application/json', Prefer: 'return=representation' }, (opts || {}).headers || {}),
    }));
    if (!r.ok) throw new Error('Servidor respondeu ' + r.status);
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  }
  const farmName = () => { const s = scene(); return (s.settings.online.farm || 'Fazenda').slice(0, 24); };
  const Online = {
    configured,
    publish: (code, price, label) => req('market', { method: 'POST', body: JSON.stringify({ code, price: Math.round(price), label: String(label).slice(0, 60), seller: farmName() }) }),
    listings: () => req('market?select=id,code,price,label,seller,created_at&sold=is.false&order=created_at.desc&limit=30'),
    // marca como vendido só se ainda estiver à venda (evita duas compras do mesmo anúncio)
    buy: id => req(`market?id=eq.${encodeURIComponent(id)}&sold=is.false`, { method: 'PATCH', body: JSON.stringify({ sold: true }) }),
    submitScore: (week, score, detail) => req('ranking', { method: 'POST', body: JSON.stringify({ week, farm: farmName(), score: Math.round(score), detail: String(detail).slice(0, 80) }) }),
    top: week => req(`ranking?select=farm,score,detail&week=eq.${encodeURIComponent(week)}&order=score.desc&limit=20`),
  };
  window.Online = Online;

  // painel 🌐 Online
  window.addEventListener('load', () => {
    if (!window.UI || !UI.register) return;
    const { $, esc, coin } = UI.h;
    let listings = null, top = null, err = '';
    UI.register('online', p => {
      const s = scene(), c = s.settings.online || (s.settings.online = {}), A = UI.api;
      const wk = Goals.weekKey();
      const score = Economy.level(s.econ.xp) * 1000 + Object.keys(s.econ.album).length * 500 + s.econ.stats.earned / 10;
      p.innerHTML = UI.h.head('🌐 Online') + `<div class="body">
        <p class="small">Opcional. Precisa de um projeto <b>Supabase</b> grátis (veja <code>docs/online-setup.md</code>). Sem isso o jogo funciona 100% offline.</p>
        <label class="opt">URL <input id="on-url" value="${esc(c.url || '')}" placeholder="https://xxxx.supabase.co"></label>
        <label class="opt">Chave anônima (anon key) <input id="on-key" value="${esc(c.key || '')}" placeholder="eyJ..."></label>
        <label class="opt">Nome da fazenda <input id="on-farm" maxlength="24" value="${esc(c.farm || '')}"></label>
        <div class="btns"><button id="on-save">💾 Salvar</button></div>
        ${err ? `<p class="warn">${esc(err)}</p>` : ''}
        ${configured() ? `
          <h4>🏪 Mercado entre jogadores</h4>
          <div class="call"><select id="on-pick">${A.animals().filter(a => !a.calf).map(a => `<option value="${a.id}">${esc(Life.displayName(a))} (${coin(A.price(a))})</option>`).join('')}</select><button id="on-pub">Anunciar cópia</button></div>
          <div class="btns"><button id="on-list">🔄 Ver anúncios</button></div>
          ${listings ? listings.map(l => `<div class="pick">${esc(l.label)} · ${esc(l.seller)} · ${coin(l.price)}<button data-buy="${l.id}" data-code="${esc(l.code)}" data-price="${l.price}">Comprar</button></div>`).join('') || '<p class="empty">Nenhum anúncio.</p>' : ''}
          <h4>🏆 Ranking da semana ${esc(wk)}</h4>
          <p class="small">Sua pontuação: <b>${Math.round(score)}</b> (nível, álbum e moedas ganhas).</p>
          <div class="btns"><button id="on-send">📤 Enviar pontuação</button><button id="on-top">🔄 Ver ranking</button></div>
          ${top ? `<ol>${top.map(t => `<li><b>${esc(t.farm)}</b> · ${t.score} <small>${esc(t.detail || '')}</small></li>`).join('')}</ol>` : ''}` : '<p class="small">🔌 Desligado.</p>'}
      </div>`;
      p.querySelectorAll('input').forEach(i => { i.onkeydown = e => e.stopPropagation(); });
      const run = (f, ok) => f.then(r => { err = ''; if (ok) ok(r); UI.refresh(); }).catch(e => { err = e.message; UI.refresh(); });
      $('on-save').onclick = () => { c.url = $('on-url').value.trim(); c.key = $('on-key').value.trim(); c.farm = $('on-farm').value.trim(); s.saveSettings(); UI.toast('🌐 Configuração salva.'); UI.refresh(); };
      if (!configured()) return;
      $('on-pub').onclick = () => { const id = +$('on-pick').value, a = A.animal(id); run(Online.publish(A.exportCode(id), A.price(a), Life.displayName(a)), () => UI.toast('📢 Anúncio publicado (o comprador recebe uma cópia; você ganha quando ele comprar… ou só a fama).')); };
      $('on-list').onclick = () => run(Online.listings(), r => { listings = r || []; });
      $('on-send').onclick = () => run(Online.submitScore(wk, score, `Nv ${Economy.level(s.econ.xp)} · álbum ${Object.keys(s.econ.album).length}`), () => UI.toast('📤 Pontuação enviada.'));
      $('on-top').onclick = () => run(Online.top(wk), r => { top = r || []; });
      p.querySelectorAll('button[data-buy]').forEach(b => { b.onclick = () => {
        const price = +b.dataset.price;
        if (!s.creative() && s.econ.coins < price) { UI.toast(`Faltam moedas (🪙${price}).`, 'warn'); return; }
        run(Online.buy(b.dataset.buy), r => {
          if (!r || !r.length) { UI.toast('Alguém comprou antes de você.', 'warn'); return; }
          if (!s.creative()) Economy.spend(s.econ, Math.max(0, price - 100)); // importCode cobra 🪙100 de frete
          A.importCode(b.dataset.code);
          listings = listings.filter(l => String(l.id) !== b.dataset.buy);
        });
      }; });
    });
  });
})();
