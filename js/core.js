// Core: constantes e utilidades compartilhadas por todos os módulos da cena (carregar antes deles).
(function () {
  'use strict';
  const TS = 16;
  function upscaleURL(cv, k) {
    const c = document.createElement('canvas');
    c.width = cv.width * k; c.height = cv.height * k;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(cv, 0, 0, c.width, c.height);
    return c.toDataURL();
  }
  window.VAU = {
    TS,
    SAVE_KEY: 'voxelanimals.web.v1', SET_KEY: 'voxelanimals.web.settings',
    DAY_LEN: 720, // 12 min por dia
    dist: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
    rnd: Math.random,
    mFmt: v => (v / 3).toFixed(2).replace('.', ',') + ' m',
    upscaleURL,
  };
})();
