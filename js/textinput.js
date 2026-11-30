'use strict';
// ---------- Ввод текста системной клавиатурой (ник, чат) ----------
const TextInput = {
  el: null, open: false,

  build() {
    if (this.el) return;
    const st = document.createElement('style');
    st.textContent = `
      .ti-wrap { position: fixed; inset: 0; z-index: 10; display: flex; justify-content: center; align-items: flex-start;
        background: rgba(10,6,12,0.55); padding: max(6vh, env(safe-area-inset-top, 0px)) 12px 0; box-sizing: border-box; }
      .ti-box { width: min(440px, 100%); background: #1d1a22; border: 3px solid #ff8fc0; border-radius: 16px; padding: 12px 14px;
        font-family: "Russo One", "Arial Black", Arial, sans-serif; color: #fff; box-sizing: border-box; }
      .ti-title { color: #ff8fc0; font-size: 18px; margin: 0 0 8px; }
      .ti-input { width: 100%; box-sizing: border-box; font: 18px "Russo One", Arial, sans-serif; padding: 10px 12px; border-radius: 10px;
        border: 2px solid #4a4452; background: #2a2433; color: #fff; outline: none; }
      .ti-input:focus { border-color: #ffd54a; }
      .ti-row { display: flex; gap: 8px; margin-top: 10px; }
      .ti-btn { flex: 1; font: 16px "Russo One", Arial, sans-serif; padding: 10px; border-radius: 10px; border: 2px solid #ff8fc0;
        background: #2a2433; color: #fff; }
      .ti-btn.ok { border-color: #7CFF6B; background: #1f3a22; }
      .ti-btn:focus-visible { outline: 3px solid #fff; }
      .ti-wrap[hidden], .ti-btn[hidden] { display: none; }
      .ti-btn:disabled { opacity: 0.45; }
      .ti-hint { color: #aaa; font-size: 12px; margin-top: 6px; min-height: 14px; }`;
    document.head.appendChild(st);
    const w = document.createElement('div');
    w.className = 'ti-wrap'; w.hidden = true;
    w.innerHTML = `<div class="ti-box" role="dialog" aria-modal="true">
        <p class="ti-title" id="ti-title"></p>
        <input class="ti-input" id="ti-input" type="text" autocomplete="off" autocorrect="off" spellcheck="false" aria-labelledby="ti-title">
        <div class="ti-hint" id="ti-hint"></div>
        <div class="ti-row">
          <button class="ti-btn" id="ti-cancel" type="button">Отмена</button>
          <button class="ti-btn" id="ti-extra" type="button" hidden></button>
          <button class="ti-btn ok" id="ti-ok" type="button">OK</button>
        </div></div>`;
    document.body.appendChild(w);
    this.el = w;
    this.inp = w.querySelector('#ti-input');
    w.querySelector('#ti-ok').addEventListener('click', () => this.submit());
    w.querySelector('#ti-cancel').addEventListener('click', () => this.close());
    w.querySelector('#ti-extra').addEventListener('click', () => { if (this.opts.extra) { this.inp.value = this.opts.extra.fn(); this.inp.focus(); } });
    this.inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); this.submit(); }
      else if (e.key === 'Escape') { e.preventDefault(); this.close(); }
    });
    this.inp.addEventListener('input', () => this.validate());
    w.addEventListener('mousedown', e => { if (e.target === w) this.close(); });
  },

  // opts: { title, value, max, min, placeholder, hint, extra: {label, fn}, check(text) -> ошибка|null, done(text) }
  ask(opts) {
    this.build();
    this.opts = opts;
    this.el.querySelector('#ti-title').textContent = opts.title;
    this.inp.value = opts.value || '';
    this.inp.maxLength = opts.max || 80;
    this.inp.inputMode = opts.numeric ? 'numeric' : 'text';
    this.inp.placeholder = opts.placeholder || '';
    const ex = this.el.querySelector('#ti-extra');
    ex.hidden = !opts.extra; if (opts.extra) ex.textContent = opts.extra.label;
    this.el.hidden = false; this.open = true;
    for (const k in Keys) Keys[k] = false;
    this.validate();
    // показать клавиатуру: фокус + просьба к Android (в WebView фокус из кода сам клавиатуру не открывает)
    setTimeout(() => {
      this.inp.focus(); this.inp.select();
      try { if (window.Android && window.Android.showKeyboard) window.Android.showKeyboard(); } catch (e) { /* нет моста */ }
    }, 30);
  },

  validate() {
    const t = this.inp.value.trim(), o = this.opts || {};
    let err = null;
    if (t.length < (o.min || 1)) err = o.min > 1 ? `Минимум ${o.min} символа` : '';
    else if (o.check) err = o.check(t);
    this.el.querySelector('#ti-hint').textContent = err || o.hint || `${t.length}/${o.max || 80}`;
    this.el.querySelector('#ti-ok').disabled = err !== null;
    return err === null;
  },

  submit() {
    if (!this.validate()) return;
    const t = this.inp.value.trim().replace(/\s+/g, ' '), done = this.opts.done;
    this.close();
    done && done(t);
  },

  close() {
    if (!this.el) return;
    this.inp.blur();
    this.el.hidden = true; this.open = false;
    try { if (window.Android && window.Android.hideKeyboard) window.Android.hideKeyboard(); } catch (e) { /* нет моста */ }
    document.getElementById('game').focus();
  },
};
