'use strict';
// ---------- Тема $winAuto (оригинальная, синтезируется в WebAudio) ----------
// 20 тактов по 4/4 при 80 BPM = 60 секунд, затем по кругу. Ре гармонический минор:
// Dm – Bb – Gm – A. Вступление (пианино + пэд) → бит, бас и лид → кульминация со струнными → затихание.
const THEME = {
  BPM: 80, BARS: 20,
  // аккорды по тактам (повторяются каждые 4 такта): ноты пэда и корень баса (MIDI)
  CHORDS: [
    { pad: [50, 53, 57], bass: 38 },   // Dm
    { pad: [46, 50, 53], bass: 34 },   // Bb
    { pad: [43, 46, 50], bass: 31 },   // Gm
    { pad: [45, 49, 52], bass: 33 },   // A (с до-диезом — гармонический минор)
  ],
  // мелодии: [восьмая доля внутри такта, MIDI, длина в восьмых]
  MEL_A: [
    [[0, 69, 3], [3, 65, 1], [4, 67, 2], [6, 69, 2]],
    [[0, 70, 3], [3, 69, 1], [4, 67, 2], [6, 65, 2]],
    [[0, 67, 2], [2, 69, 1], [3, 70, 3], [6, 69, 2]],
    [[0, 73, 4], [4, 69, 2], [6, 64, 2]],
  ],
  MEL_A_END: [[0, 73, 2], [2, 69, 2], [4, 62, 4]],
  MEL_B: [
    [[0, 74, 3], [3, 73, 1], [4, 74, 2], [6, 77, 2]],
    [[0, 77, 3], [3, 76, 1], [4, 74, 2], [6, 70, 2]],
    [[0, 79, 3], [3, 77, 1], [4, 76, 2], [6, 74, 2]],
    [[0, 73, 4], [4, 76, 2], [6, 69, 2]],
  ],
};

const Music = {
  playing: false, out: null, timer: null, step: 0, nextT: 0, VOL: 1.6,

  hz(m) { return 440 * Math.pow(2, (m - 69) / 12); },

  start() {
    const c = Sfx.ctx;
    if (!c || this.playing) return;
    this.playing = true;
    // громкость темы + компрессор, чтобы громко, но без хрипа
    this.out = c.createGain(); this.out.gain.value = 0;
    this.out.gain.setTargetAtTime(this.VOL, c.currentTime, 0.8);
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.comp.attack.value = 0.01; this.comp.release.value = 0.25;
    this.out.connect(this.comp); this.comp.connect(Sfx.master);
    this.step = 0; this.nextT = c.currentTime + 0.1;
    this.timer = setInterval(() => this.pump(c, this.out), 50);
    this.pump(c, this.out);
  },

  stop(fade = 1.5) {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this.timer); this.timer = null;
    const c = Sfx.ctx, out = this.out;
    const comp = this.comp; this.comp = null;
    if (c && out) { out.gain.setTargetAtTime(0, c.currentTime, fade / 3); setTimeout(() => { out.disconnect(); if (comp) comp.disconnect(); }, fade * 1000 + 600); }
    this.out = null;
  },

  // планируем шестнадцатые доли на 0.3 с вперёд
  pump(c, out) {
    const s16 = 60 / THEME.BPM / 4, total = THEME.BARS * 16;
    while (this.nextT < c.currentTime + 0.3) {
      this.schedule(c, out, this.step % total, this.nextT, s16);
      this.step++; this.nextT += s16;
    }
  },

  // всё, что звучит на шестнадцатой доле step (0..319), начиная со времени t
  schedule(c, out, step, t, s16) {
    const bar = Math.floor(step / 16), s = step % 16, ch = THEME.CHORDS[bar % 4], barLen = s16 * 16;
    const intro = bar < 4, outro = bar >= 16, peak = bar >= 12 && bar < 16, drums = bar >= 4 && bar < 16;
    // пэд: весь такт
    if (s === 0) for (const n of ch.pad) this.pad(c, out, n, t, barLen, intro || outro ? 0.085 : 0.035);
    // пианино-арпеджио во вступлении и концовке
    if ((intro || outro) && s % 2 === 0) {
      const order = [0, 1, 2, 1, 0, 1, 2, 1], n = ch.pad[order[s / 2]] + 12;
      this.piano(c, out, n, t, outro ? 0.13 * (1 - (bar - 16) / 5) : 0.14);
    }
    if (drums) {
      if (s === 0 || s === 6 || s === 10) this.kick(c, out, t);
      if (s === 4 || s === 12) this.snare(c, out, t, 0.18);
      if (bar === 15 && s >= 13) this.snare(c, out, t, 0.08);          // сбивка перед концовкой
      if (s % 2 === 0) this.hat(c, out, t, s % 4 === 2 ? 0.05 : 0.025);
      // бас
      if (s === 0) this.bass(c, out, ch.bass, t, s16 * 6);
      if (s === 6) this.bass(c, out, ch.bass, t, s16 * 2);
      if (s === 10) this.bass(c, out, ch.bass + 12, t, s16 * 2);
      if (s === 12) this.bass(c, out, ch.bass, t, s16 * 4);
    }
    // струнные в кульминации
    if (peak && s === 0) { this.strings(c, out, ch.pad[2] + 12, t, barLen); this.strings(c, out, ch.pad[0] + 12, t, barLen); }
    // лид
    let phrase = null, vol = 0.07;
    if (bar >= 4 && bar < 12) phrase = (bar === 11) ? THEME.MEL_A_END : THEME.MEL_A[(bar - 4) % 4];
    else if (peak) { phrase = THEME.MEL_B[bar - 12]; vol = 0.095; }
    else if (bar === 16 || bar === 17) { phrase = THEME.MEL_A[bar - 16]; vol = 0.06; }
    if (phrase && s % 2 === 0) for (const [e8, n, len] of phrase) if (e8 * 2 === s) this.lead(c, out, n, t, len * s16 * 2, vol);
  },

  env(c, g, t, a, peak, dur, rel) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + Math.max(a, dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
  },

  pad(c, out, n, t, dur, vol) {
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 800; f.Q.value = 0.7;
    const g = c.createGain(); this.env(c, g, t, 0.6, vol, dur, 0.8);
    for (const det of [-7, 7]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = this.hz(n); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 1); }
    f.connect(g); g.connect(out);
  },

  piano(c, out, n, t, vol) {
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    for (const [type, mul, v] of [['triangle', 1, 1], ['sine', 2, 0.35]]) {
      const o = c.createOscillator(), og = c.createGain(); o.type = type; o.frequency.value = this.hz(n) * mul; og.gain.value = v;
      o.connect(og); og.connect(g); o.start(t); o.stop(t + 1.2);
    }
    g.connect(out);
  },

  strings(c, out, n, t, dur) {
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1600;
    const g = c.createGain(); this.env(c, g, t, 1.0, 0.055, dur, 0.9);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5; lg.gain.value = 3; lfo.connect(lg);
    for (const det of [-10, 0, 10]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = this.hz(n); o.detune.value = det; lg.connect(o.frequency); o.connect(f); o.start(t); o.stop(t + dur + 1.2); }
    lfo.start(t); lfo.stop(t + dur + 1.2);
    f.connect(g); g.connect(out);
  },

  lead(c, out, n, t, dur, vol) {
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200; f.Q.value = 2;
    const g = c.createGain(); this.env(c, g, t, 0.04, vol, dur, 0.18);
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = this.hz(n);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.5; lg.gain.value = this.hz(n) * 0.006;
    lfo.connect(lg); lg.connect(o.frequency);
    o.connect(f); f.connect(g); g.connect(out);
    o.start(t); o.stop(t + dur + 0.3); lfo.start(t); lfo.stop(t + dur + 0.3);
  },

  bass(c, out, n, t, dur) {
    const g = c.createGain(); this.env(c, g, t, 0.01, 0.22, dur, 0.08);
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = this.hz(n);
    const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = this.hz(n - 12);
    o.connect(g); o2.connect(g); g.connect(out);
    o.start(t); o.stop(t + dur + 0.2); o2.start(t); o2.stop(t + dur + 0.2);
  },

  kick(c, out, t) {
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4);
  },

  snare(c, out, t, vol) {
    if (!Sfx.nb) return;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = Sfx.nb; f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + 0.22);
    const o = c.createOscillator(), og = c.createGain(); o.frequency.value = 190;
    og.gain.setValueAtTime(vol * 0.6, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.1);
  },

  hat(c, out, t, vol) {
    if (!Sfx.nb) return;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = Sfx.nb; f.type = 'highpass'; f.frequency.value = 7500;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + 0.06);
  },
};
