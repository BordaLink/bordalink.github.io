// La app en su propia página: datos y fotos en Supabase, Link con Gemini. Se presenta con la misma forma que usa app.js.
const NUBE = (() => {
  const URLB = 'https://ubfcnkqqbkgdowztlgnn.supabase.co', LLAVE = 'sb_publishable_5RmtLPQGZqXGi73kkRCk7A_OcgDKSc2', DOM = '@equipo.mondragon.app', B = 'brm-fotos';
  const sb = supabase.createClient(URLB, LLAVE, { auth: { storageKey: 'mondragon-auth', detectSessionInUrl: false } });
  let miembro = null; const subs = {}, urls = new Map(), avisos = [];
  const err = code => Object.assign(new Error(code), { code });
  async function fn(accion, d) { const t = (await sb.auth.getSession()).data.session?.access_token, r = await fetch(URLB + '/functions/v1/brm-link', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: LLAVE, ...(t ? { Authorization: 'Bearer ' + t } : {}) }, body: JSON.stringify({ accion, ...d }) }), j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(err(r.status === 429 ? 'rate_limited' : j.error || 'red'), { message: j.error || 'red' }); return j; }
  // ---- fotos privadas: se piden enlaces temporales, y solo salen las de propiedades publicadas
  const idsDe = d => (Array.isArray(d.fotos) ? d.fotos : Object.values(d.fotos || {}).map(f => f?.id)).filter(Boolean);
  async function firma(ids) { const f = [...new Set(ids)].filter(i => (urls.get(i)?.v || 0) < Date.now() + 36e5); if (!f.length) return; const { data } = await sb.storage.from(B).createSignedUrls(f, 6 * 3600); (data || []).forEach(x => x.signedUrl && urls.set(x.path, { u: x.signedUrl, v: Date.now() + 6 * 36e5 })); }
  // ---- documentos
  async function lee(k) { if (miembro) { const { data, error } = await sb.from('brm_docs').select('id,data').eq('col', k).limit(1000); if (error) throw error; return data; } if (k !== 'props') return []; const { data, error } = await sb.rpc('brm_publicas'); if (error) throw error; return data; }
  const vistos = {};
  async function refresca(k) { if (!subs[k]) return; try { const l = await lee(k); await firma(l.flatMap(x => idsDe(x.data))); const h = JSON.stringify(l); if (vistos[k] === h) return; vistos[k] = h; subs[k].f({ docs: l.map(x => ({ id: x.id, data: () => x.data })) }); } catch (e) { console.warn(k, e); subs[k].e?.(e); } }
  const todo = () => Object.keys(subs).forEach(refresca);
  setInterval(() => document.visibilityState === 'visible' && todo(), 60000); document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && todo());
  const db = { collection: k => ({ onSnapshot: (f, e) => { subs[k] = { f, e }; refresca(k); } }), doc: p => { const [col, id] = p.split('/'); return {
    async set(data) { if (miembro) { const { error } = await sb.from('brm_docs').upsert({ col, id, data, actualizado: new Date().toISOString() }); if (error) throw error; delete vistos[col]; setTimeout(() => refresca(col), 400); } else if (col === 'solicitudes') await fn('solicitud', { datos: data }); else throw err('sin acceso'); },
    async delete() { if (!miembro) throw err('sin acceso'); const { error } = await sb.from('brm_docs').delete().eq('col', col).eq('id', id); if (error) throw error; delete vistos[col]; } }; } };
  const a64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
  const assets = { async upload(b) { if (!miembro) return fn('foto', { imagen: await a64(b) }); const id = crypto.randomUUID() + '.jpg', { error } = await sb.storage.from(B).upload(id, b, { contentType: b.type || 'image/jpeg' }); if (error) throw error; await firma([id]); return { id }; }, async delete(id) { if (miembro) await sb.storage.from(B).remove([id]); } };
  // ---- texto con acciones
  async function sample(entrada, o = {}) {
    const l = typeof entrada === 'string' ? [{ role: 'user', content: entrada }] : entrada, c = l.map(m => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.content }] })); for (const i of o.images || []) c.at(-1).parts.push({ inlineData: { mimeType: i.type || 'image/jpeg', data: await a64(i) } });
    for (let v = 0; v < 6; v++) { if (o.signal?.aborted) throw err('aborted'); const r = await fn('texto', { contents: c, herramientas: o.tools ? Vivo.declara(o.tools) : undefined }), p = r.content?.parts || [], f = p.filter(x => x.functionCall); if (!f.length) { const text = p.filter(x => x.text && !x.thought).map(x => x.text).join('').trim(); if (!text) throw err('vacio'); o.onText?.({ text, delta: text }); return { text, truncated: r.fin === 'MAX_TOKENS' }; }
      c.push(r.content); const res = []; for (const x of f) res.push({ functionResponse: { ...(x.functionCall.id ? { id: x.functionCall.id } : {}), name: x.functionCall.name, response: await Vivo.ejecuta(o.tools, x.functionCall) } }); c.push({ role: 'user', parts: res }); }
    throw err('vueltas');
  }
  sample.limits = async () => ({ images: true });
  // ---- voz del propio celular: respaldo gratis si la voz en vivo no está disponible
  const oyE = []; const tts = window.speechSynthesis ? { speak: (t, o = {}) => new Promise((ok, no) => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t), v = speechSynthesis.getVoices(); u.lang = 'es-MX'; u.voice = v.find(x => /es[-_]MX/i.test(x.lang)) || v.find(x => /^es/i.test(x.lang)) || null; u.rate = o.rate || 1; u.onstart = () => oyE.forEach(f => f({ state: 'speaking' })); u.onend = () => { oyE.forEach(f => f({ state: 'idle' })); ok({ playedMs: 0 }); }; u.onerror = () => no(err('stopped')); speechSynthesis.speak(u); }), stop: async () => speechSynthesis.cancel(), onState: f => oyE.push(f) } : null;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null; const P = [], F = [], Z = [];
  const dictation = SR ? { start: () => new Promise((ok, no) => { rec?.abort(); const r = rec = new SR(); r.lang = 'es-MX'; r.interimResults = true; r.continuous = true; r.onstart = () => { Z.forEach(f => f({ state: 'listening' })); ok(); }; r.onresult = e => { let p = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const x = e.results[i]; x.isFinal ? F.forEach(f => f({ text: ' ' + x[0].transcript.trim() })) : p += x[0].transcript; } P.forEach(f => f({ text: p })); }; r.onerror = e => no(err(/not-allowed|service/.test(e.error) ? 'not_granted' : 'upstream_error')); r.onend = () => { if (rec === r) rec = null; Z.forEach(f => f({ state: 'idle', reason: 'viewer_stopped' })); }; r.start(); }), stop: async () => rec?.stop(), active: () => !!rec, onPartial: f => P.push(f), onFinal: f => F.push(f), onState: f => Z.push(f) } : null;
  const downloads = { async save({ filename, data }) { const a = document.createElement('a'), u = URL.createObjectURL(data); a.href = u; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); } };
  const C = { db, assets, sample, tts, dictation, downloads }; window.claude = { use: async n => C[n] || null };
  // ---- acceso del equipo
  async function carga() { const s = (await sb.auth.getSession()).data.session, id = s?.user?.id; let m = null; if (id) m = (await sb.from('brm_miembros').select('nombre').eq('user_id', id).maybeSingle()).data; const cambio = !!m !== !!miembro; miembro = m; if (cambio) { for (const k in vistos) delete vistos[k]; todo(); } avisos.forEach(f => f(miembro)); return miembro; }
  const lista = carga().catch(() => null);
  // ---- logo: lo cambia solo gerencia y lo ve todo el mundo
  const marca = { async lee() { const { data, error } = await sb.rpc('brm_marca'); if (error) throw error; return data; },
    async guarda(d) { if (!miembro) throw err('sin acceso'); const { error } = d ? await sb.from('brm_docs').upsert({ col: 'marca', id: 'logo', data: d, actualizado: new Date().toISOString() }) : await sb.from('brm_docs').delete().eq('col', 'marca').eq('id', 'logo'); if (error) throw error; } };
  return { marca, url: id => urls.get(id)?.u || '', miembro: () => miembro, lista, alCambiar: f => avisos.push(f),
    async entra(u, c) { u = u.trim().toLowerCase(); const { error } = await sb.auth.signInWithPassword({ email: u.includes('@') ? u : u + DOM, password: c }); if (error) throw new Error(/invalid|credentials/i.test(error.message) ? 'El usuario o la contraseña no coinciden.' : 'No fue posible entrar. Verifique su conexión.'); if (!await carga()) { await sb.auth.signOut(); throw new Error('Esa cuenta no tiene acceso a gerencia.'); } },
    async sale() { await sb.auth.signOut(); await carga(); },
    async activa(d) { await fn('activar', d); await this.entra(d.usuario, d.clave); },
    voz: async (cfg, reanudar) => ({ ...await fn('voz', { instruccion: cfg.guion, herramientas: Vivo.declara(cfg.tools, true), reanudar }), tools: cfg.tools }) };
})();
