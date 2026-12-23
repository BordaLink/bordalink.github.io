// Conversación en vivo con Gemini: manda el micrófono, reproduce la voz y ejecuta las acciones de la app.
// on: { estado(e), oye(texto, nuevo), dice(texto, nuevo), fin(motivo) }
const Vivo = (() => {
  const URLV = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=';
  const CAPTA = `registerProcessor('capta',class extends AudioWorkletProcessor{constructor(){super();this.r=sampleRate/16000;this.p=0;this.s=0;this.c=0;this.b=new Int16Array(1600);this.n=0}process(i){const x=i[0][0];if(!x)return true;for(let j=0;j<x.length;j++){this.s+=x[j];this.c++;this.p++;if(this.p>=this.r){this.p-=this.r;const v=Math.max(-1,Math.min(1,this.s/this.c));this.s=0;this.c=0;this.b[this.n++]=v*32767;if(this.n===1600){this.port.postMessage(this.b.slice(0));this.n=0}}}return true}})`;
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  // Esquemas sencillos al formato que pide Gemini
  const esq = s => { if (!s || typeof s !== 'object') return s; const o = {}; if (s.enum) { o.type = 'STRING'; o.enum = s.enum.filter(Boolean); } else o.type = String(s.type || 'string').toUpperCase(); if (s.description) o.description = s.description; if (s.properties) o.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, esq(v)])); if (s.required?.length) o.required = s.required; if (s.items) o.items = esq(s.items); return o; };
  const declara = (l, vivo) => l.map(t => { const p = t.inputSchema && Object.keys(t.inputSchema.properties || {}).length ? { parameters: esq(t.inputSchema) } : {}; return { name: t.name, description: t.description, ...p, ...(vivo ? { behavior: 'BLOCKING' } : {}) }; });
  const ejecuta = async (l, f) => { const t = l.find(x => x.name === f.name); if (!t) return { error: 'Acción desconocida' }; try { return { result: await t.execute(f.args || {}) ?? {} }; } catch (e) { return { error: String(e?.message || 'No se pudo') }; } };

  function sesion({ pide, on, handle: previo, espera = 50000, micro }) { // debe crearse dentro del toque de la persona
    const A = new (window.AudioContext || window.webkitAudioContext)(); A.resume?.();
    const cierraMic = s => { if (!micro) s.getTracks().forEach(t => t.stop()); }; // el micrófono compartido lo cierra la app
    const mic = micro ? micro() : navigator.mediaDevices?.getUserMedia ? navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }) : Promise.reject(new Error('sin micrófono'));
    mic.catch(() => {});
    let ws = null, vive = true, lista = false, pista = null, nodo = null, sig = 0, fuentes = new Set(), turnoU = true, turnoM = true, handle = previo || '', reinicios = 0, ult = Date.now(), herr = [], callar = false, cola = [], estado = '';
    const pon = e => { if (vive && e !== estado) { estado = e; on.estado(e); } };
    const calla = () => { fuentes.forEach(f => { try { f.onended = null; f.stop(); } catch {} }); fuentes.clear(); sig = 0; };
    const manda = o => ws?.readyState === 1 && ws.send(JSON.stringify(o));
    function suena(d) { const s = atob(d), n = s.length >> 1; if (!n) return; const buf = A.createBuffer(1, n, 24000), c = buf.getChannelData(0); for (let i = 0; i < n; i++) { const v = s.charCodeAt(2 * i) | s.charCodeAt(2 * i + 1) << 8; c[i] = (v > 32767 ? v - 65536 : v) / 32768; } const f = A.createBufferSource(); f.buffer = buf; f.connect(A.destination); sig = Math.max(sig, A.currentTime + .06); f.start(sig); sig += buf.duration; fuentes.add(f); pon('habla'); ult = Date.now(); f.onended = () => { fuentes.delete(f); ult = Date.now(); if (!fuentes.size && estado === 'habla') pon('oye'); }; }
    async function conecta(primero) {
      lista = false; const p = await pide(handle); if (!vive) return; herr = p.tools; const w = ws = new WebSocket(URLV + encodeURIComponent(p.token));
      w.onopen = () => w.send(JSON.stringify({ setup: { model: p.modelo } }));
      w.onmessage = async e => { let m; try { m = JSON.parse(typeof e.data === 'string' ? e.data : await e.data.text()); } catch { return; } if (w !== ws || !vive) return;
        if (m.setupComplete) { lista = true; pon('oye'); if (primero) manda({ realtimeInput: { text: primero } }); cola.splice(0).forEach(q => manda({ realtimeInput: { text: q } })); }
        if (m.sessionResumptionUpdate?.resumable && m.sessionResumptionUpdate.newHandle) { handle = m.sessionResumptionUpdate.newHandle; on.asa?.(handle); }
        const s = m.serverContent; if (s) {
          if (s.interrupted) { calla(); callar = false; turnoM = true; pon('oye'); }
          if (s.inputTranscription?.text) { on.oye(s.inputTranscription.text, turnoU); turnoU = false; turnoM = true; ult = Date.now(); }
          if (s.outputTranscription?.text && !callar) { on.dice(s.outputTranscription.text, turnoM); turnoM = false; turnoU = true; }
          for (const x of s.modelTurn?.parts || []) if (x.inlineData?.data && !callar) suena(x.inlineData.data);
          if (s.turnComplete) { callar = false; reinicios = 0; turnoM = true; if (!fuentes.size) pon('oye'); }
        }
        if (m.toolCall) { pon('piensa'); const r = []; for (const f of m.toolCall.functionCalls || []) r.push({ id: f.id, name: f.name, response: await ejecuta(herr, f) }); ult = Date.now(); if (w === ws) manda({ toolResponse: { functionResponses: r } }); }
      };
      w.onclose = e => { if (w !== ws || !vive) return; console.warn('voz cerrada', e.code, e.reason); if (handle && lista && reinicios++ < 4) { pon('piensa'); conecta().catch(x => fin(x?.code || 'red')); } else fin(lista ? 'corte' : 'conexion', e.reason); };
    }
    function fin(m, d) { if (!vive) return; vive = false; clearInterval(reloj); calla(); try { nodo?.disconnect(); } catch {} mic.then(cierraMic).catch(() => {}); try { ws?.close(); } catch {} A.close?.().catch(() => {}); on.fin(m, d); }
    // Sin plática por un rato se pausa solo: el micrófono no se queda abierto ni gasta
    const reloj = setInterval(() => { if (!fuentes.size && Date.now() - ult > espera) fin('silencio'); }, 3000);
    return {
      async inicia(primero) {
        let hay = true; try { pista = await mic; if (!vive) return cierraMic(pista); } catch { hay = false; on.sinMic?.(); }
        if (hay) { const u = URL.createObjectURL(new Blob([CAPTA], { type: 'text/javascript' })); await A.audioWorklet.addModule(u); URL.revokeObjectURL(u); if (!vive) return; nodo = new AudioWorkletNode(A, 'capta', { numberOfOutputs: 0 }); nodo.port.onmessage = e => { if (lista) manda({ realtimeInput: { audio: { data: b64(new Uint8Array(e.data.buffer)), mimeType: 'audio/pcm;rate=16000' } } }); }; A.createMediaStreamSource(pista).connect(nodo); }
        try { await conecta(primero); } catch (e) { fin(e?.code || 'red'); }
      },
      texto(q) { ult = Date.now(); calla(); turnoU = turnoM = true; pon('piensa'); lista ? manda({ realtimeInput: { text: q } }) : cola.push(q); },
      imagen(b) { if (lista) { ult = Date.now(); manda({ realtimeInput: { video: { data: b, mimeType: 'image/jpeg' } } }); } },
      paciencia(ms) { espera = ms; ult = Math.max(ult, Date.now() - ms + 8000); },
      interrumpe() { calla(); callar = true; pon('oye'); }, fin: () => fin('cierre'), vive: () => vive, estado: () => estado,
    };
  }
  return { sesion, declara, ejecuta, CAPTA, b64 };
})();
