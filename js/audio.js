// Sfx: sons 100% sintetizados (WebAudio). Mugido com tom pela altura genética,
// pássaros de dia, grilos à noite, ondas perto da água, chuva.
(function () {
  'use strict';
  let ctx = null, master = null, muted = false;
  let noiseBuf = null, waves = null, rain = null;
  let birdT = 2, cricketT = 1;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.55;
      master.connect(ctx.destination);
      const len = ctx.sampleRate * 2;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      waves = loopNoise(380, 0);
      rain = loopNoise(5000, 0, 'highpass', true);
      return true;
    } catch (e) { return false; }
  }
  function loopNoise(freq, vol, type, white) {
    let buf = noiseBuf;
    if (white) {
      buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(master); src.start();
    return g;
  }

  // altura em studs → tom: vaca grande muge grave
  function moo(height, calf) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const f0 = Math.max(60, Math.min(260, 118 * Math.pow(4.1 / Math.max(1, height), 0.7))) * (calf ? 1.5 : 1) * (0.94 + Math.random() * 0.12);
    const dur = calf ? 0.7 : 1.25;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 0.85, t);
    o.frequency.linearRampToValueAtTime(f0 * 1.08, t + dur * 0.3);
    o.frequency.linearRampToValueAtTime(f0 * 0.78, t + dur);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.5;
    const lg = ctx.createGain(); lg.gain.value = f0 * 0.025;
    lfo.connect(lg); lg.connect(o.frequency);
    const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = 4;
    flt.frequency.setValueAtTime(350, t);
    flt.frequency.linearRampToValueAtTime(1100, t + dur * 0.35);
    flt.frequency.linearRampToValueAtTime(420, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.12);
    g.gain.setValueAtTime(0.26, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(flt); flt.connect(g); g.connect(master);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  }

  function blip(freq, dur, type, vol) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol || 0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  const click = () => blip(880, 0.06, 'square', 0.04);
  const place = () => { blip(220, 0.08, 'triangle', 0.12); setTimeout(() => blip(330, 0.06, 'triangle', 0.08), 50); };
  const erase = () => blip(160, 0.12, 'sawtooth', 0.05);
  const gate = () => { blip(140, 0.1, 'triangle', 0.12); setTimeout(() => blip(110, 0.12, 'triangle', 0.1), 80); };
  const lasso = () => { if (!ensure() || muted) return; const t = ctx.currentTime; const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(1200, t + 0.25); const g = ctx.createGain(); g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.32); };
  const snap = () => { blip(90, 0.18, 'sawtooth', 0.1); };
  const birth = () => { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.18, 'triangle', 0.08), i * 110)); };

  function chirp() {
    const t = ctx.currentTime;
    const n = 2 + Math.floor(Math.random() * 4), base = 2400 + Math.random() * 1800;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(); o.type = 'sine';
      const st = t + i * (0.09 + Math.random() * 0.05);
      o.frequency.setValueAtTime(base, st); o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.4), st + 0.06);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.03, st + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.08);
      o.connect(g); g.connect(master); o.start(st); o.stop(st + 0.1);
    }
  }
  function cricket() {
    const t = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const st = t + i * 0.07;
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 4400;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.012, st + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.045);
      o.connect(g); g.connect(master); o.start(st); o.stop(st + 0.05);
    }
  }

  // chamado todo frame: night 0..1, raining bool, water 0..1 (proximidade da água)
  function ambient(dt, night, raining, water) {
    if (!ctx || muted) return;
    birdT -= dt; cricketT -= dt;
    if (birdT <= 0) { birdT = 2 + Math.random() * 6; if (night < 0.4 && !raining) chirp(); }
    if (cricketT <= 0) { cricketT = 0.5 + Math.random() * 1.2; if (night > 0.6 && !raining) cricket(); }
    const k = Math.min(1, dt * 2);
    waves.gain.value += (water * 0.22 - waves.gain.value) * k;
    rain.gain.value += ((raining ? 0.05 : 0) - rain.gain.value) * k;
  }

  function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.55; }

  // tosse (vaca doente): ruído curto filtrado
  function cough() {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const st = t + i * 0.22;
      const src = ctx.createBufferSource(); src.buffer = noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 1.2;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.5, st + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.16);
      src.connect(f); f.connect(g); g.connect(master); src.start(st, Math.random()); src.stop(st + 0.18);
    }
  }
  const bell = () => { blip(1320, 0.5, 'sine', 0.05); setTimeout(() => blip(1980, 0.35, 'sine', 0.025), 30); };
  const coin = () => { blip(988, 0.07, 'square', 0.05); setTimeout(() => blip(1319, 0.12, 'square', 0.05), 70); };
  const bark = () => { blip(420, 0.07, 'sawtooth', 0.09); setTimeout(() => blip(360, 0.09, 'sawtooth', 0.08), 90); };

  // ===== música procedural: pentatônica que muda com hora, estação e clima
  let musicOn = false, musicVol = 0.35, musicG = null, nextNote = 0, step = 0, mood = { night: 0, season: 0, rain: false };
  const SCALES = [[0, 2, 4, 7, 9], [0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 3, 5, 7, 10]]; // primavera/verão maior, outono/inverno menor
  const ROOTS = [60, 62, 57, 55];
  function setMusic(on, vol) { musicOn = on; if (vol !== undefined) musicVol = vol; if (musicG) musicG.gain.value = on ? musicVol * 0.2 : 0; }
  function setMood(m) { mood = Object.assign(mood, m); }
  function note(midi, st, dur, vol, type) {
    const o = ctx.createOscillator(); o.type = type || 'triangle';
    o.frequency.setValueAtTime(440 * Math.pow(2, (midi - 69) / 12), st);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(vol, st + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
    o.connect(g); g.connect(musicG); o.start(st); o.stop(st + dur + 0.05);
  }
  function musicTick() {
    if (!ctx || muted || !musicOn) return;
    if (!musicG) { musicG = ctx.createGain(); musicG.gain.value = musicVol * 0.2; musicG.connect(master); }
    const bpm = mood.night > 0.6 ? 56 : (mood.rain ? 64 : 84);
    const beat = 60 / bpm / 2;
    if (nextNote < ctx.currentTime) nextNote = ctx.currentTime + 0.05;
    while (nextNote < ctx.currentTime + 0.4) {
      const sc = SCALES[mood.season || 0], root = ROOTS[mood.season || 0] - (mood.night > 0.6 ? 12 : 0);
      if (step % 8 === 0) note(root - 12 + sc[(step / 8) % 2 ? 3 : 0], nextNote, beat * 7, 0.18, 'sine');
      if (Math.random() < (mood.night > 0.6 ? 0.35 : 0.6)) {
        const deg = sc[Math.floor(Math.random() * sc.length)] + (Math.random() < 0.3 ? 12 : 0);
        note(root + deg, nextNote, beat * (Math.random() < 0.3 ? 3 : 1.6), mood.rain ? 0.08 : 0.12, mood.night > 0.6 ? 'sine' : 'triangle');
      }
      nextNote += beat; step++;
    }
  }

  window.Sfx = { ensure, moo, click, place, erase, gate, lasso, snap, birth, ambient, setMuted, cough, bell, coin, bark, setMusic, setMood, musicTick, get muted() { return muted; } };
})();
