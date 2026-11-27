'use strict';
// ---------- Звук (WebAudio, всё синтезируется на лету) ----------
const Sfx = {
  ctx: null, on: true, master: null,

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = (this.ctx = new AC());
      this.master = c.createGain(); this.master.gain.value = this.on ? 0.5 : 0; this.master.connect(c.destination);
      // белый шум
      const nb = (this.nb = c.createBuffer(1, c.sampleRate, c.sampleRate));
      const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // двигатель
      const eo = c.createOscillator(); eo.type = 'sawtooth'; eo.frequency.value = 50;
      const ef = c.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 500;
      const eg = c.createGain(); eg.gain.value = 0;
      eo.connect(ef); ef.connect(eg); eg.connect(this.master); eo.start();
      this.eng = { o: eo, g: eg, f: ef };
      // сирена
      const so = c.createOscillator(); so.type = 'square'; so.frequency.value = 700;
      const sf = c.createBiquadFilter(); sf.type = 'lowpass'; sf.frequency.value = 1800;
      const sg = c.createGain(); sg.gain.value = 0;
      so.connect(sf); sf.connect(sg); sg.connect(this.master); so.start();
      this.sir = { o: so, g: sg };
      // визг шин
      const ns = c.createBufferSource(); ns.buffer = nb; ns.loop = true;
      const bf = c.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 2600; bf.Q.value = 6;
      const ng = c.createGain(); ng.gain.value = 0;
      ns.connect(bf); bf.connect(ng); ng.connect(this.master); ns.start();
      this.scr = { g: ng };
    } catch (e) { this.ctx = null; }
  },

  toggle() {
    this.on = !this.on;
    if (this.master) this.master.gain.value = this.on ? 0.5 : 0;
    HUD.toast(this.on ? '🔊 Звук включён' : '🔇 Звук выключен');
  },

  tone(f, d, type = 'square', v = 0.1, f2 = null, delay = 0) {
    if (!this.ctx || !this.on) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + d + 0.05);
  },

  noise(d, v = 0.2, fq = 1000, type = 'lowpass') {
    if (!this.ctx || !this.on) return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.nb; f.type = type; f.frequency.value = fq;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + d + 0.05);
  },

  crash(k = 1) { k = clamp(k, 0.1, 1); this.noise(0.3, 0.35 * k, 700); this.tone(110, 0.2, 'square', 0.07 * k, 45); },
  boom() { this.noise(1.4, 0.7, 380); this.tone(70, 1.0, 'sawtooth', 0.25, 22); },
  cash() { this.tone(1200, 0.08, 'square', 0.05); this.tone(1800, 0.18, 'square', 0.05, null, 0.07); },
  horn() { this.tone(330, 0.35, 'square', 0.05); this.tone(415, 0.35, 'square', 0.04); },
  oink() { this.tone(620, 0.12, 'sawtooth', 0.06, 260); this.tone(480, 0.16, 'sawtooth', 0.05, 160, 0.1); },
  door() { this.noise(0.09, 0.2, 1800); },
  click() { this.tone(950, 0.07, 'square', 0.05); },
  jingle(ok) {
    const seq = ok ? [523, 659, 784, 1047, 1319] : [392, 330, 262, 196];
    seq.forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.12, null, i * 0.12));
  },

  update() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const c = P.car && G.state === 'play' ? P.car : null;
    if (c) {
      const r = Math.abs(c.fwd()) / c.m.max;
      this.eng.o.frequency.setTargetAtTime(42 + r * 150 + Math.max(0, c.ctl.th) * 12, t, 0.06);
      this.eng.g.gain.setTargetAtTime(c.state === 'wreck' ? 0 : 0.05, t, 0.1);
      const slip = c.slip || 0;
      this.scr.g.gain.setTargetAtTime(slip > 0 ? 0.035 * Math.min(1, slip) : 0, t, 0.05);
    } else {
      this.eng.g.gain.setTargetAtTime(0, t, 0.1);
      this.scr.g.gain.setTargetAtTime(0, t, 0.05);
    }
    // сирена — по ближайшему копу в погоне
    let best = 1e9;
    const o = playerPos();
    for (const k of G.cars) if (k.siren) best = Math.min(best, dist(k.x, k.y, o.x, o.y));
    const lvl = G.state === 'play' ? clamp(1 - best / 1000, 0, 1) : 0;
    this.sir.o.frequency.setTargetAtTime(((G.time * 2.2) | 0) % 2 ? 960 : 720, t, 0.03);
    this.sir.g.gain.setTargetAtTime(0.03 * lvl, t, 0.1);
  },
};
