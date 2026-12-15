/* Link Android: reemplaza el reconocimiento y la síntesis de voz del navegador
   por los nativos de Android (que sí funcionan dentro de la app y con pantalla bloqueada). */
(function () {
  if (!window.LinkAndroid || window.__linkShim) return;
  window.__linkShim = true;
  window.LINK_APP = true;

  /* ---------- oído ---------- */
  var cur = null;
  function LinkSR() {
    this.lang = 'es-MX';
    this.continuous = false;
    this.interimResults = false;
    this.onstart = this.onresult = this.onerror = this.onend = null;
    this._on = false;
  }
  LinkSR.prototype.start = function () {
    if (this._on) return;
    if (cur && cur !== this) cur._fin(false);
    cur = this;
    this._on = true;
    try { LinkAndroid.listen(this.lang || 'es-MX', !!this.interimResults); } catch (e) {}
    var self = this;
    setTimeout(function () { if (self._on && self.onstart) self.onstart({}); }, 0);
  };
  LinkSR.prototype._fin = function (tellNative) {
    if (!this._on) return;
    this._on = false;
    if (cur === this) { cur = null; if (tellNative !== false) { try { LinkAndroid.stopListen(); } catch (e) {} } }
    var self = this;
    setTimeout(function () { if (self.onend) self.onend({}); }, 0);
  };
  LinkSR.prototype.stop = function () { this._fin(true); };
  LinkSR.prototype.abort = function () { this._fin(true); };
  LinkSR.prototype.addEventListener = function (ev, fn) { this['on' + ev] = fn; };

  window.__linkSRres = function (text, isFinal) {
    if (!cur || !cur.onresult) return;
    var alt = { transcript: text, confidence: 0.9 };
    var res = { 0: alt, length: 1, isFinal: !!isFinal, item: function () { return alt; } };
    var list = { 0: res, length: 1, item: function () { return res; } };
    try { cur.onresult({ resultIndex: 0, results: list }); } catch (e) {}
  };
  window.__linkSRerr = function (code) {
    var c = cur;
    if (!c) return;
    try { if (c.onerror) c.onerror({ error: code }); } catch (e) {}
    c._fin(false);
  };
  window.SpeechRecognition = LinkSR;
  window.webkitSpeechRecognition = LinkSR;

  /* ---------- voz ---------- */
  var pend = {}, n = 0;
  function Utt(text) {
    this.text = text || '';
    this.lang = 'es-MX';
    this.rate = 1;
    this.pitch = 1;
    this.volume = 1;
    this.voice = null;
    this.onstart = this.onend = this.onerror = null;
  }
  Utt.prototype.addEventListener = function (ev, fn) { this['on' + ev] = fn; };
  var voces = [{ name: 'Voz de Android', lang: 'es-MX', voiceURI: 'android', localService: true, default: true }];
  var synth = {
    speaking: false,
    pending: false,
    paused: false,
    onvoiceschanged: null,
    getVoices: function () { return voces; },
    speak: function (u) {
      var id = 'u' + (++n);
      pend[id] = u;
      synth.speaking = true;
      try { LinkAndroid.speak(String(u.text || ''), Number(u.rate) || 1, id); }
      catch (e) { window.__linkTTS(id, 'end'); }
    },
    cancel: function () {
      try { LinkAndroid.stopSpeaking(); } catch (e) {}
      var ks = Object.keys(pend);
      pend = {};
      synth.speaking = false;
      ks.forEach(function () {});
    },
    pause: function () {},
    resume: function () {},
    addEventListener: function () {}
  };
  window.__linkTTS = function (id, ev) {
    var u = pend[id];
    if (!u) return;
    if (ev === 'start') { if (u.onstart) try { u.onstart({}); } catch (e) {} return; }
    delete pend[id];
    if (!Object.keys(pend).length) synth.speaking = false;
    try { if (u.onend) u.onend({}); } catch (e) {}
  };
  try { Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true }); }
  catch (e) { window.speechSynthesis = synth; }
  window.SpeechSynthesisUtterance = Utt;
})();
