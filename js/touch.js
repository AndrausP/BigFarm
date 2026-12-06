// Controles de toque (celular/tablet): joystick virtual + botões de ação. Liga sozinho em telas de toque.
(function () {
  'use strict';
  const T = window.TouchCtl = { vx: 0, vy: 0, run: false, on: false, apply };
  let root = null, stick = null, knob = null, sid = null, cx = 0, cy = 0;
  const scene = () => window.VA && VA.scene.getScene('Main');
  const BTNS = [['E', 'interagir', s => s.interact()], ['L', 'laço', s => s.toggleLasso()], ['C', 'curral', s => s.interact(true)],
    ['🐕', 'cachorro', s => s.herdDog()], ['🏃', 'correr', null], ['🐄', 'rebanho', () => UI.toggle('herd')], ['💰', 'mercado', () => UI.toggle('market')]];

  function build() {
    root = document.createElement('div'); root.id = 'touch';
    root.innerHTML = `<div class="stick"><i></i></div><div class="tbtns">${BTNS.map((b, i) => `<button data-i="${i}" aria-label="${b[1]}">${b[0]}</button>`).join('')}</div>`;
    document.body.appendChild(root);
    stick = root.querySelector('.stick'); knob = stick.querySelector('i');
    stick.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); sid = e.pointerId; stick.setPointerCapture(sid); const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; move(e); });
    stick.addEventListener('pointermove', e => { if (e.pointerId === sid) move(e); });
    const end = e => { if (e.pointerId !== sid) return; sid = null; T.vx = T.vy = 0; knob.style.transform = ''; };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    root.querySelectorAll('.tbtns button').forEach(b => {
      const [, , fn] = BTNS[+b.dataset.i];
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        if (!fn) { T.run = !T.run; b.classList.toggle('on', T.run); return; }
        const s = scene(); if (s && s.ready) { Sfx.ensure(); fn(s); }
      });
    });
  }
  function move(e) {
    const R = 44;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const l = Math.hypot(dx, dy);
    if (l > R) { dx = dx / l * R; dy = dy / l * R; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    T.vx = dx / R; T.vy = dy / R;
  }
  function apply() {
    const s = scene();
    const pref = s && s.settings ? s.settings.touch : 'auto';
    const want = pref === 'on' || (pref === 'auto' && ('ontouchstart' in window || navigator.maxTouchPoints > 0));
    if (want && !root) build();
    if (root) root.style.display = want ? 'block' : 'none';
    T.on = want;
    document.body.classList.toggle('touch', want);
  }
  window.addEventListener('load', () => setTimeout(apply, 800));
})();
