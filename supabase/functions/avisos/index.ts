// Avisos del asistente de BordaLink con el celular bloqueado (Web Push).
// Lo llama pg_cron cada minuto con el encabezado x-avisos-token.
// El asistente también lo llama con la sesión del usuario y {"prueba":true} para mandar un aviso de prueba.
// La Orden de trabajo (modo vigilancia de la PC) lo llama con la sesión y {"alerta":{"motivo","equipo","foto"}}.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-avisos-token", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const MIN = 60000;

type Sub = { endpoint: string; owner: string; sub: any; tz_min: number };
type Aviso = { clave: string; title: string; body: string; tag?: string };

let cfg: Record<string, string> | null = null;
async function config() {
  if (cfg) return cfg;
  const { data, error } = await sb.rpc("avisos_config");
  if (error) throw error;
  cfg = data as Record<string, string>;
  webpush.setVapidDetails("mailto:bordalink2017@gmail.com", cfg.vapid_public, cfg.vapid_private);
  return cfg;
}

const minus = (s: string) => s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
// "AAAA-MM-DDTHH:MM" en hora local del aparato -> milisegundos UTC
const aUTC = (f: string, tz: number) => { const t = Date.parse(f.length === 16 ? f + ":00Z" : f + "Z"); return isNaN(t) ? NaN : t + tz * MIN; };
const local = (ms: number, tz: number) => new Date(ms - tz * MIN); // usar getUTC* sobre esto
const hora = (f: string) => { const [h, m] = f.slice(11, 16).split(":").map(Number); const ap = h < 12 ? "a. m." : "p. m."; return ((h % 12) || 12) + ":" + String(m).padStart(2, "0") + " " + ap; };

function avisosDe(J: any, NEG: any, cola: any[], tz: number, ahora: number, nombre: string): Aviso[] {
  const out: Aviso[] = [];
  const tareas: any[] = (J && J.tareas) || [];
  for (const t of tareas) {
    if (t.hecha || !t.fecha || !t.texto) continue;
    const due = aUTC(t.fecha, tz); if (isNaN(due)) continue;
    const av = t.av || {};
    const lead = due - (t.creada || 0) > 45 * MIN;
    if (lead && !av.pre && ahora >= due - 30 * MIN && ahora < due)
      out.push({ clave: `t:${t.id}:pre`, title: nombre, body: "En media hora tienes que " + minus(t.texto) + ".", tag: "t" + t.id });
    else if (ahora >= due && ahora < due + 2 * 60 * MIN + 1) {
      const k = Math.floor((ahora - due) / (30 * MIN)); // 0..4: a la hora y cada media hora
      if (k === 0 && av.at) continue;
      if (k > 0 && (av.n || 0) > k) continue;
      out.push({ clave: `t:${t.id}:${k}`, title: nombre, body: (k === 0 ? "Ya es hora: " : "Sigue pendiente: ") + minus(t.texto) + (k ? '. Cuando lo hagas, márcalo como hecho.' : "."), tag: "t" + t.id });
    }
  }
  // material que pidieron los operadores en la última hora
  for (const m of ((NEG && NEG.opMsgs) || [])) {
    if (!m || !m.t || ahora - m.t > 60 * MIN || !/material/i.test(m.m || "")) continue;
    out.push({ clave: `m:${m.t}`, title: "Material", body: (m.who ? m.who + " " : "") + minus(m.m) + ".", tag: "mat" });
  }
  // resumen de la mañana
  const L = local(ahora, tz), dia = L.toISOString().slice(0, 10), h = L.getUTCHours(), hb = Number((J && J.briefH) || 8);
  if (!(J && J.briefOff) && h >= hb && h < hb + 3 && (!J || J.brief !== new Date(ahora - tz * MIN).toDateString())) {
    const pend = tareas.filter(t => !t.hecha);
    const hoy = pend.filter(t => t.fecha && t.fecha.slice(0, 10) === dia).sort((a, b) => a.fecha < b.fecha ? -1 : 1);
    const atr = pend.filter(t => t.fecha && t.fecha.slice(0, 10) < dia);
    const enCola = cola.filter(c => c.estado !== "terminado").length;
    let s = "";
    if (hoy.length) s += "Hoy: " + hoy.slice(0, 3).map(t => minus(t.texto) + " (" + hora(t.fecha) + ")").join(", ") + (hoy.length > 3 ? " y " + (hoy.length - 3) + " más" : "") + ". ";
    if (atr.length) s += atr.length + (atr.length === 1 ? " pendiente atrasado. " : " pendientes atrasados. ");
    if (enCola) s += enCola + (enCola === 1 ? " trabajo" : " trabajos") + " en la cola de producción.";
    if (s) out.push({ clave: `b:${dia}`, title: "Buenos días", body: s.trim(), tag: "brief" });
  }
  return out;
}

async function mandar(subs: Sub[], a: { title: string; body: string; tag?: string }, url = "./asistente/") {
  let ok = 0;
  for (const s of subs) {
    try { await webpush.sendNotification(s.sub, JSON.stringify({ ...a, url }), { TTL: 3600, urgency: "high" }); ok++; }
    catch (e: any) { if (e && (e.statusCode === 404 || e.statusCode === 410)) await sb.from("push_subs").delete().eq("endpoint", s.endpoint); else console.error("push", e && e.statusCode, e && e.body); }
  }
  return ok;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const c = await config();
    const body = await req.json().catch(() => ({}));
    // aviso de prueba desde el asistente
    if (body && body.prueba) {
      const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: u } = await sb.auth.getUser(tok);
      if (!u || !u.user) return json({ error: "sin sesión" }, 401);
      const { data: subs } = await sb.from("push_subs").select("*").eq("owner", u.user.id);
      const n = await mandar((subs || []) as Sub[], { title: body.nombre || "Asistente", body: "Así te voy a avisar aunque tengas el celular bloqueado.", tag: "prueba" });
      return json({ enviados: n, aparatos: (subs || []).length });
    }
    // alerta de intento de acceso desde la PC del taller (Orden de trabajo en modo vigilancia)
    if (body && body.alerta) {
      const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: u } = await sb.auth.getUser(tok);
      if (!u || !u.user) return json({ error: "sin sesión" }, 401);
      const a = body.alerta || {};
      const motivo = String(a.motivo || "Intento de acceso").slice(0, 300);
      const equipo = String(a.equipo || "PC del taller").slice(0, 80);
      const foto = typeof a.foto === "string" && a.foto.startsWith("data:image/") && a.foto.length < 400000 ? a.foto : null;
      await sb.from("orden_alertas").insert({ owner: u.user.id, motivo, equipo, foto });
      const { data: subs } = await sb.from("push_subs").select("*").eq("owner", u.user.id);
      const n = await mandar((subs || []) as Sub[], { title: "⚠️ Alerta: " + equipo, body: motivo + (foto ? " Se tomó una foto." : ""), tag: "alerta-" + Date.now() }, "./orden/");
      return json({ enviados: n, aparatos: (subs || []).length });
    }
    if (req.headers.get("x-avisos-token") !== c.avisos_token) return json({ error: "no autorizado" }, 401);

    const ahora = Date.now();
    const { data: subs, error } = await sb.from("push_subs").select("*");
    if (error) throw error;
    const porDueno = new Map<string, Sub[]>();
    for (const s of (subs || []) as Sub[]) { if (!porDueno.has(s.owner)) porDueno.set(s.owner, []); porDueno.get(s.owner)!.push(s); }
    let total = 0;
    for (const [owner, ss] of porDueno) {
      const [j, e, q] = await Promise.all([
        sb.from("jarvis").select("data").eq("owner", owner).maybeSingle(),
        sb.from("estados").select("data").eq("owner", owner).maybeSingle(),
        sb.from("cola").select("estado").eq("owner", owner),
      ]);
      const J = j.data && j.data.data, NEG = e.data && e.data.data;
      const nombre = (J && J.nombreAsistente) || "Asistente";
      for (const a of avisosDe(J, NEG, q.data || [], ss[0].tz_min ?? 360, ahora, nombre)) {
        const { error: dup } = await sb.from("push_enviados").insert({ owner, clave: a.clave });
        if (dup) continue; // ya se mandó
        total += await mandar(ss, a);
      }
    }
    if (new Date(ahora).getUTCMinutes() === 0) await sb.from("push_enviados").delete().lt("enviado", new Date(ahora - 8 * 24 * 60 * MIN).toISOString());
    return json({ dueños: porDueno.size, enviados: total });
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
