// Bienes Raíces Mondragón: voz en vivo y texto con Gemini, solicitudes de clientes y alta del equipo.
// La clave de Gemini nunca sale de aquí: el navegador recibe un permiso de pocos minutos y de un solo uso.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const ORIGEN = "https://bordalink.github.io";
const CORS = { "Access-Control-Allow-Origin": ORIGEN, "Vary": "Origin", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const G = "https://generativelanguage.googleapis.com/v1beta";
const VIVO = "models/gemini-3.8-live", TEXTO = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-flash-latest"];
const BASE = "Usted es Link, asistente de Bienes Raíces Mondragón, en Acapulco, México. Hable siempre en español de México y de usted. Atienda solo temas inmobiliarios y del uso de esta aplicación; si le piden otra cosa, regrese con cortesía al tema. Nunca pida CURP, NSS, contraseñas ni datos bancarios.\n\n";
const hex = async (t: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const corto = (x: unknown, n: number) => String(x ?? "").replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, n);

let clave = "", claveT = 0;
async function leeClave() {
  if (clave && Date.now() - claveT < 60000) return clave;
  clave = Deno.env.get("GEMINI_API_KEY") || (await sb.from("link_secretos").select("v").eq("k", "gemini").maybeSingle()).data?.v || ""; claveT = Date.now(); return clave;
}
const errG = async (r: Response) => { const j = await r.json().catch(() => ({})); console.error("gemini", r.status, JSON.stringify(j).slice(0, 500)); return r.status === 429 ? json({ error: "saturado" }, 429) : json({ error: "gemini", detalle: corto(j?.error?.message, 200) }, 502); };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST" || req.headers.get("origin") !== ORIGEN) return json({ error: "no permitido" }, 403);
  if (Number(req.headers.get("content-length") || 0) > 9_000_000) return json({ error: "muy grande" }, 413);
  let b: any; try { b = await req.json(); } catch { return json({ error: "formato" }, 400); }
  const accion = String(b?.accion || "");

  let equipo = false, quien = "";
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (jwt.split(".").length === 3) { const { data } = await sb.auth.getUser(jwt); if (data?.user) { const { data: m } = await sb.from("brm_miembros").select("user_id").eq("user_id", data.user.id).maybeSingle(); if (m) { equipo = true; quien = "u:" + data.user.id; } } }
  if (!quien) quien = "ip:" + (await hex((req.headers.get("x-forwarded-for") || "").split(",")[0].trim() + Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))).slice(0, 24);

  const { data: cfg } = await sb.from("brm_config").select("activo,limites").eq("id", 1).single(), L = cfg?.limites?.[accion];
  if (!L) return json({ error: "accion" }, 400);
  if (!cfg!.activo && accion !== "solicitud" && accion !== "activar") return json({ error: "pausa" }, 503);
  const { data: ok, error: e0 } = await sb.rpc("brm_consumir", { p_accion: equipo ? accion + "_equipo" : accion, p_quien: quien, p_max: equipo ? L.equipo : L.ip, p_dia: equipo ? 100000 : L.dia });
  if (e0) return json({ error: "servidor" }, 500);
  if (!ok) return json({ error: "limite" }, 429);

  if (accion === "voz") {
    const instr = String(b.instruccion || "").slice(0, 60000), her = Array.isArray(b.herramientas) ? b.herramientas.slice(0, 40) : [];
    if (JSON.stringify(her).length > 40000) return json({ error: "muy grande" }, 413);
    const k = await leeClave(); if (!k) return json({ error: "sin clave" }, 503);
    const min = equipo ? 25 : 10, iso = (m: number) => new Date(Date.now() + m * 60000).toISOString();
    const setup: any = {
      model: VIVO, systemInstruction: { parts: [{ text: BASE + instr }] },
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Charon" } } } },
      realtimeInputConfig: { automaticActivityDetection: { silenceDurationMs: 650, prefixPaddingMs: 120 } },
      inputAudioTranscription: {}, outputAudioTranscription: {}, contextWindowCompression: { slidingWindow: {} },
      sessionResumption: typeof b.reanudar === "string" && b.reanudar ? { handle: b.reanudar.slice(0, 2000) } : {},
    };
    if (her.length) setup.tools = [{ functionDeclarations: her }];
    const r = await fetch(`${G}/auth_tokens`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": k }, body: JSON.stringify({ uses: 1, expireTime: iso(min), newSessionExpireTime: iso(1.5), bidiGenerateContentSetup: setup }) });
    if (!r.ok) return await errG(r);
    const t = await r.json(); return json({ token: t.name, modelo: VIVO, minutos: min });
  }

  if (accion === "texto") {
    const c = b.contents; if (!Array.isArray(c) || !c.length || c.length > 60) return json({ error: "formato" }, 400);
    const k = await leeClave(); if (!k) return json({ error: "sin clave" }, 503);
    const cuerpo: any = { systemInstruction: { parts: [{ text: BASE }] }, contents: c, generationConfig: { maxOutputTokens: 3000 } };
    if (Array.isArray(b.herramientas) && b.herramientas.length) cuerpo.tools = [{ functionDeclarations: b.herramientas.slice(0, 40) }];
    let r!: Response;
    for (const m of TEXTO) { r = await fetch(`${G}/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": k }, body: JSON.stringify(cuerpo) }); if (r.ok || ![404, 429, 500, 503].includes(r.status)) break; }
    if (!r.ok) return await errG(r);
    const j = await r.json(); return json({ content: j?.candidates?.[0]?.content || null, fin: j?.candidates?.[0]?.finishReason || "" });
  }

  if (accion === "foto") { // fotos que manda un dueño: quedan privadas, solo el equipo las ve
    const s = String(b.imagen || ""); if (s.length < 200 || s.length > 6_000_000) return json({ error: "imagen" }, 400);
    let bytes: Uint8Array; try { bytes = Uint8Array.from(atob(s), (x) => x.charCodeAt(0)); } catch { return json({ error: "imagen" }, 400); }
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return json({ error: "imagen" }, 400);
    const id = `${crypto.randomUUID()}.jpg`, { error } = await sb.storage.from("brm-fotos").upload(id, bytes, { contentType: "image/jpeg" });
    return error ? json({ error: "servidor" }, 500) : json({ id });
  }

  if (accion === "solicitud") {
    const s = b.datos || {}, tel = String(s.tel || "").replace(/\D/g, "").replace(/^52(?=\d{10}$)/, ""), nombre = corto(s.nombre, 60);
    if (!nombre || tel.length !== 10) return json({ error: "Faltan nombre y teléfono de 10 dígitos" }, 400);
    let d: any = { nombre, tel, t: Date.now() };
    if (s.k === "visita") { const { data: p } = await sb.rpc("brm_publicas"); if (!p?.some((x: any) => x.id === s.casa)) return json({ error: "propiedad" }, 400); d = { ...d, k: "visita", casa: s.casa, cuando: corto(s.cuando, 80), pago: corto(s.pago, 30) }; }
    else if (s.k === "venta" && ["Casa", "Departamento", "Terreno", "Local o taller"].includes(s.tipo)) { const f = (Array.isArray(s.fotos) ? s.fotos : []).map(String).filter((x: string) => /^[0-9a-f-]{36}\.jpg$/.test(x)).slice(0, 6); d = { ...d, k: "venta", tipo: s.tipo, colonia: corto(s.colonia, 60), desc: corto(s.desc, 400), fotos: f }; }
    else return json({ error: "formato" }, 400);
    const { error } = await sb.from("brm_docs").insert({ col: "solicitudes", id: crypto.randomUUID(), data: d });
    return error ? json({ error: "servidor" }, 500) : json({ ok: true });
  }

  if (accion === "activar") { // código de un solo uso; la contraseña la elige la persona
    const u = String(b.usuario || "").trim().toLowerCase(), c = String(b.clave || ""), h = await hex(String(b.codigo || "").trim());
    if (!/^[a-z0-9._-]{3,30}$/.test(u)) return json({ error: "El usuario debe tener de 3 a 30 letras o números, sin espacios." }, 400);
    if (c.length < 8) return json({ error: "La contraseña debe tener al menos 8 caracteres." }, 400);
    const ahora = new Date().toISOString(), { data: inv } = await sb.from("brm_invitaciones").update({ usada: ahora }).eq("hash", h).is("usada", null).gt("vence", ahora).select("hash");
    if (!inv?.length) return json({ error: "El código no es válido o ya se usó." }, 400);
    const suelta = () => sb.from("brm_invitaciones").update({ usada: null }).eq("hash", h);
    const { data: nu, error } = await sb.auth.admin.createUser({ email: `${u}@equipo.mondragon.app`, password: c, email_confirm: true });
    if (error || !nu?.user) { await suelta(); return json({ error: /already|registered/i.test(error?.message || "") ? "Ese usuario ya existe. Elija otro." : "No fue posible crear el acceso. Pruebe con otra contraseña." }, 400); }
    const { error: e2 } = await sb.from("brm_miembros").insert({ user_id: nu.user.id, nombre: corto(b.nombre, 40) || u });
    if (e2) { await sb.auth.admin.deleteUser(nu.user.id); await suelta(); return json({ error: "servidor" }, 500); }
    return json({ ok: true });
  }
  return json({ error: "accion" }, 400);
});
