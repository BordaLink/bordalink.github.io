// Conversación con Link a pantalla completa: Link habla, escucha, muestra y opera la app.
// api: { rol(), nombre(), casas(), cfg(), mudo(q), saludo(), avisa(t), ia() }
function Conversa(api) {
  const R = document.getElementById('voces'), E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), $ = q => R.querySelector(q);
  R.innerHTML = `<div class="v-top osc">${LOGO}<span class="row" style="flex-wrap:nowrap"><span id="v-son"></span><button class="btn" id="v-sal">Menú</button></span></div><div id="v-ve"></div><div id="v-med"><button id="v-orb" aria-label="Hablar con Link"><i></i><i></i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" aria-hidden="true"><circle cx="9" cy="12" r="5.500"/><circle cx="15" cy="12" r="5.500"/></svg></button><p id="v-est" role="status"></p><p id="v-dice" aria-live="polite"></p><p id="v-oye"></p></div><div id="v-pie"><div id="v-ops"></div><form id="v-f"><input id="v-q" autocomplete="off" aria-label="Escriba a Link" placeholder="También puede escribir"><button class="btn c" aria-label="Enviar">Enviar</button></form></div>`;
  let vivo = null, enVivo = !!api.vivo, asa = '', H = [], tts = null, dict = null, est = 'quieto', turno = 0, abierto = false, gesto = false, dicho = '', porDecir = null, oido = '', parcial = '', reloj = 0, espera = 0, plataforma = false, corta = null;
  const TXT = { conecta: 'Conectando', quieto: '', piensa: 'Un momento', habla: '', oye: 'Le escucho' };
  const pon = e => { est = e; R.dataset.est = e; $('#v-est').textContent = e === 'quieto' ? (enVivo || dict ? 'Toque el círculo para hablar' : '') : e === 'habla' && (enVivo || dict) ? 'Toque el círculo para interrumpir' : TXT[e]; $('#v-orb').disabled = !dict && !enVivo; };
  const para = () => Promise.resolve(tts?.stop?.()).catch(() => {});
  // ---- voz de Link
  const hablado = t => t.replace(/\$\s?([\d,]+)(?:\.\d+)?/g, (_, n) => n.replace(/,/g, '') + ' pesos').replace(/pesos pesos/g, 'pesos').replace(/m²/g, 'metros cuadrados').replace(/•/g, '').slice(0, 1900);
  async function di(t, mas) { // resuelve true si se escuchó completo
    if (!tts || !gesto || !t.trim()) { if (!tts) porDecir = t; return false; }
    try { await tts[mas ? 'add' : 'speak'](hablado(t), { language: 'es-MX' }); return true; } catch (e) { if (e?.code === 'not_granted' || e?.code === 'unavailable') tts = null; else if (e?.code === 'stopped' && plataforma) porDecir = t; return false; }
  }
  // Después de hablar, Link intenta escuchar solo; si el navegador exige un toque, queda el círculo listo
  async function dice(t, ops, voz) {
    const n = turno; dicho = t; $('#v-dice').textContent = t; opciones(ops); if (!voz) { if (tts && gesto) pon('habla'); voz = di(t); } const bien = await voz; if (n !== turno || !abierto) return; pon('quieto'); if (bien) escucha();
  }
  function opciones(l) { $('#v-ops').innerHTML = (l || []).slice(0, 3).map(o => `<button>${E(o)}</button>`).join(''); }
  // ---- oído
  function escucha() { // debe llamarse sin esperar nada antes cuando viene de un toque
    if (!dict || est === 'oye' || est === 'piensa') return; oido = parcial = ''; turno++; pon('oye'); $('#v-oye').textContent = '';
    const n = turno; dict.start({ language: 'es' }).then(() => { if (n === turno && est === 'oye') { clearTimeout(espera); espera = setTimeout(() => { if (est === 'oye' && !oido && !parcial) calla(); }, 15000); } }).catch(e => { if (e?.code === 'not_granted' || e?.code === 'unavailable') { dict = null; api.avisa('El micrófono no está permitido aquí. Puede escribir o elegir una opción.'); } if (est === 'oye') pon('quieto'); });
  }
  const calla = () => { clearTimeout(reloj); clearTimeout(espera); Promise.resolve(dict?.stop()).catch(() => {}); if (est === 'oye') pon('quieto'); };
  function pausa() { clearTimeout(reloj); reloj = setTimeout(async () => { if (est !== 'oye') return; const n = turno; await dict.stop().catch(() => {}); if (n !== turno || est !== 'oye') return; const q = (oido + ' ' + parcial).trim(); q ? pide(q) : pon('quieto'); }, 1500); }
  // ---- conversación en vivo: el micrófono queda abierto y Link contesta con voz
  const verOps = { name: 'mostrar_opciones', description: 'Pone en pantalla 2 o 3 respuestas cortas que la persona puede tocar.', inputSchema: { type: 'object', properties: { opciones: { type: 'array', items: { type: 'string' } } }, required: ['opciones'] }, execute: async i => { opciones((i.opciones || []).map(x => String(x).slice(0, 45))); return { ok: true }; } };
  function enciende(primero) {
    pon('conecta'); const n = ++turno; let sin = false, yo;
    yo = vivo = Vivo.sesion({ handle: asa, pide: h => { const c = api.cfg(muestra); return api.vivo({ guion: c.guion, tools: [...c.tools, verOps] }, h); }, on: {
      estado: e => { if (yo === vivo && abierto) pon(e === 'oye' && sin ? 'quieto' : e); },
      oye: (t, nuevo) => { if (yo !== vivo) return; const o = $('#v-oye'); if (nuevo) { o.textContent = ''; opciones(); } o.textContent = (o.textContent + t).trimStart(); },
      dice: (t, nuevo) => { if (yo !== vivo) return; const d = $('#v-dice'); if (nuevo) d.textContent = ''; d.textContent = (d.textContent + t).trimStart(); },
      sinMic: () => { sin = true; api.avisa('No hay permiso de micrófono. Puede escribir o tocar una opción.'); }, asa: h => { asa = h; },
      fin: (m, d) => { if (yo !== vivo) return; vivo = null; if (!abierto) return; pon('quieto'); if (m === 'silencio') { $('#v-est').textContent = 'En pausa. Toque el círculo para seguir'; return; } if (m === 'cierre') return; if (m === 'corte') { asa = ''; return api.avisa('Se cortó la conversación. Toque el círculo para seguir.'); }
        if (m === 'conexion' && asa) { asa = ''; return enciende('(Se retomó la conversación. Pregunte en qué puede ayudar.)'); }
        console.warn('sin voz en vivo', m, d); enVivo = false; pon('quieto'); api.avisa(m === 'rate_limited' ? 'Se alcanzó el límite de voz en vivo de hoy. Sigo con la voz de su celular.' : 'La voz en vivo no está disponible. Sigo con la voz de su celular.'); if (n === turno || !$('#v-dice').textContent) dice($('#v-dice').textContent || dicho, api.cfg(muestra).ops); } } });
    vivo.inicia(primero);
  }
  // ---- lo que Link enseña
  function muestra(v) {
    const V = $('#v-ve'); if (!v) { V.innerHTML = ''; R.classList.remove('con'); return; } R.classList.add('con');
    if (v.dato) V.innerHTML = `<div class="v-dato"><span>${E(v.titulo)}</span><b>${E(v.dato)}</b><span>${E(v.nota)}</span></div>`;
    else if (v.lista) V.innerHTML = `<ul class="v-lista">${v.lista.map(x => `<li><b>${E(x[0])}</b><span>${E(x[1] || '')}</span></li>`).join('')}</ul>`;
    else { const c = (v.ids || []).map(id => api.casas().find(p => p.id === id)).filter(Boolean); if (!c.length) return muestra(null);
      V.innerHTML = c.length === 1 ? uno(c[0], v.foto) : `<div class="v-fila">${c.map(p => `<button data-id="${E(p.id)}" style="background-image:url('${E(p.foto)}')"><span><b>${E(p.nombre)}</b>${num(p.precio) ? mx(num(p.precio)) : 'Sin precio'}${p.ejemplo ? ' (ejemplo)' : ''}</span></button>`).join('')}</div>`; }
  }
  const uno = (p, f) => `<div class="v-una" style="background-image:url('${E(f?.url || p.foto)}')">${CURVA}<span>${f ? E(f.n) : ''}</span></div><div class="v-pie1"><b>${E(p.nombre)}</b><b class="v-pr">${num(p.precio) ? mx(num(p.precio)) : ''}</b><span>${E(p.colonia)}${p.ejemplo ? '. Ejemplo, propiedad ficticia' : ''}</span></div>`;
  // ---- turno completo
  const parte = t => { const i = t.search(/\n?\s*OPCIONES\s*:/i); return i < 0 ? [t.trim(), null] : [t.slice(0, i).trim(), t.slice(i).replace(/^\s*OPCIONES\s*:/i, '').split('|').map(x => x.trim().replace(/[.*]+$/, '')).filter(x => x && x.length < 45)]; };
  async function pide(q) {
    q = (typeof limpiaId === 'function' ? limpiaId(q) : q).trim(); if (!q) return; if (enVivo) { $('#v-oye').textContent = q; $('#v-dice').textContent = ''; opciones(); if (vivo?.vive()) return vivo.texto(q); return enciende(q); } if (est === 'piensa') return; const n = ++turno; clearTimeout(espera); clearTimeout(reloj); if (dict?.active?.()) Promise.resolve(dict.stop()).catch(() => {}); para(); porDecir = null;
    pon('piensa'); $('#v-oye').textContent = q; $('#v-dice').textContent = ''; opciones(); H.push({ role: 'user', content: q }); const cfg = api.cfg(muestra), ia = api.ia(); let primera = '', voz = null;
    try {
      if (!ia) throw { code: 'sin' };
      const h = H.slice(-14).map(x => ({ ...x })); while (h[0]?.role !== 'user') h.shift(); h[0].content = cfg.guion + '\n\nMensaje: ' + h[0].content; corta?.abort(); corta = new AbortController();
      const r = await ia(h, { tools: cfg.tools, cache: false, signal: corta.signal, onText: o => { if (n !== turno || /^Thinking/.test(o.text)) return; $('#v-dice').textContent = parte(o.text)[0]; } });
      if (n !== turno) return; const [t, ops] = parte(r.text); if (!t) throw {}; H.push({ role: 'assistant', content: t }); dice(t, ops || cfg.ops, voz);
    } catch (e) {
      if (n !== turno) return; H.pop(); if (e?.code === 'sin' || e?.code === 'not_granted') { const m = api.mudo(q); if (m.ids?.length || m.lista) muestra(m); return dice(m.t, m.ops || cfg.ops); }
      dice(e?.code === 'rate_limited' ? 'El servicio está saturado en este momento. Intente de nuevo en unos minutos.' : 'No alcancé a entenderle. ¿Me lo puede repetir?', cfg.ops);
    }
  }
  // ---- controles
  $('#v-orb').onclick = () => { gesto = true; if (enVivo) { if (!vivo?.vive()) return enciende(asa ? '' : '(La persona regresó a la conversación. Pregúntele en qué puede ayudarle.)'); return est === 'habla' ? vivo.interrumpe() : est === 'oye' || est === 'quieto' ? vivo.fin() : undefined; } if (est === 'oye') { const q = (oido + ' ' + parcial).trim(); return q ? pide(q) : calla(); } if (est === 'piensa') return; para(); est = 'quieto'; escucha(); };
  $('#v-ops').onclick = e => { const b = e.target.closest('button'); if (b) { gesto = true; pide(b.textContent); } };
  $('#v-ve').onclick = e => { const b = e.target.closest('[data-id]'); if (b) { gesto = true; const p = api.casas().find(x => x.id === b.dataset.id); if (p) pide('Quiero ver ' + p.nombre); } };
  $('#v-f').onsubmit = e => { e.preventDefault(); const q = $('#v-q'); gesto = true; if (est === 'piensa' && !enVivo) return; const v = q.value; q.value = ''; q.blur(); pide(v); };
  $('#v-q').onfocus = () => { if (est === 'oye') calla(); };
  function cierra() { abierto = false; const x = vivo; vivo = null; x?.fin(); turno++; corta?.abort(); calla(); para(); porDecir = null; pon('quieto'); R.hidden = true; document.body.classList.remove('voz'); }
  $('#v-sal').onclick = cierra;
  function abre(nuevo) { gesto = true; abierto = true; R.hidden = false; document.body.classList.add('voz'); turno++; if (nuevo) { H = []; asa = ''; } if (vivo) { const x = vivo; vivo = null; x.fin(); } muestra(null); $('#v-oye').textContent = ''; const s = api.saludo(); H.push({ role: 'user', content: '(La persona acaba de entrar.)' }, { role: 'assistant', content: s.t }); if (s.ver) muestra(s.ver); dicho = s.t; if (enVivo) { $('#v-dice').textContent = s.t; opciones(s.ops); return enciende(`(La persona acaba de entrar. Salúdela diciendo exactamente esto: ${s.t})`); } pon('quieto'); dice(s.t, s.ops); }
  pon('quieto');
  return { abre, cierra, pide, enVivo: () => enVivo, abierto: () => abierto,
    ponVoz(t) { tts = t; if (!t) return; t.onState?.(({ state }) => { if (abierto && est !== 'oye' && est !== 'piensa' && (state === 'speaking' || state === 'starting')) pon('habla'); });
      t.onSound?.(({ drawn, on }) => { plataforma = drawn; if (on && porDecir && abierto) { const x = porDecir; porDecir = null; dice(x, [...$('#v-ops').children].map(b => b.textContent)); } });
      t.soundButton?.($('#v-son'), { tone: 'dark' }).then(p => { plataforma = p; $('#v-son').classList.toggle('va', p); }).catch(() => {});
      if (abierto && porDecir && est === 'quieto') { const x = porDecir; porDecir = null; dice(x, [...$('#v-ops').children].map(b => b.textContent)); } },
    ponOido(d) { dict = d; if (!d) return; d.onPartial(({ text }) => { if (est !== 'oye') return; parcial = text; $('#v-oye').textContent = (oido + ' ' + text).trim(); if (text) pausa(); }); d.onFinal(({ text }) => { if (est !== 'oye') return; oido += text; parcial = ''; $('#v-oye').textContent = oido.trim(); pausa(); }); d.onState(({ state, reason }) => { if (state === 'idle' && est === 'oye' && reason && reason !== 'stopped') { const q = (oido + ' ' + parcial).trim(); q ? pide(q) : pon('quieto'); } }); if (est === 'quieto') pon('quieto'); } };
}
