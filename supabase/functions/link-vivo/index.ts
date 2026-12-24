// Permiso temporal para que Link platique en vivo (Gemini Live). La clave de Gemini nunca sale del servidor.
// {"instruccion":"...", "herramientas":[...], "voz":"Charon", "reanudar":"..."} -> {"token","modelo","minutos"}
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "https://bordalink.github.io", "Vary": "Origin", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const VOCES = ["Charon", "Orus", "Fenrir", "Puck", "Iapetus", "Algenib", "Kore", "Aoede", "Zephyr"], VIVO = "models/gemini-3.8-live";
// Cuentas creadas desde la invitación de Link (dic 2026): tienen tope propio y no gastan el del taller
const esNueva = (u: any) => Date.parse(u.created_at) > Date.parse("2026-12-24T04:30:00Z");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Solo POST" }, 405);
  const { data: u } = await sb.auth.getUser((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
  if (!u?.user) return json({ error: "sesion" }, 401);
  // Las cuentas del equipo de Mondragón usan su propia función y su propio límite
  if ((u.user.email || "").endsWith("@equipo.mondragon.app")) return json({ error: "cuenta" }, 403);
  let b: any; try { b = await req.json(); } catch { return json({ error: "formato" }, 400); }
  const her = Array.isArray(b.herramientas) ? b.herramientas.slice(0, 40) : [];
  if (JSON.stringify(her).length > 40000) return json({ error: "muy grande" }, 413);
  const { data: ok, error } = await sb.rpc("brm_consumir", esNueva(u.user)
    ? { p_accion: "link_voz_inv", p_quien: "u:" + u.user.id, p_max: 20, p_dia: 100 }
    : { p_accion: "link_voz", p_quien: "u:" + u.user.id, p_max: 120, p_dia: 300 });
  if (error) return json({ error: "servidor" }, 500);
  if (!ok) return json({ error: "limite" }, 429);
  const k = Deno.env.get("GEMINI_API_KEY") || (await sb.from("link_secretos").select("v").eq("k", "gemini").maybeSingle()).data?.v;
  if (!k) return json({ error: "sin clave" }, 503);
  const iso = (m: number) => new Date(Date.now() + m * 60000).toISOString();
  const setup: any = {
    model: VIVO, systemInstruction: { parts: [{ text: String(b.instruccion || "").slice(0, 90000) }] },
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOCES.includes(b.voz) ? b.voz : "Charon" } } } },
    realtimeInputConfig: { automaticActivityDetection: { silenceDurationMs: 650, prefixPaddingMs: 120 } },
    inputAudioTranscription: {}, outputAudioTranscription: {}, contextWindowCompression: { slidingWindow: {} },
    sessionResumption: typeof b.reanudar === "string" && b.reanudar ? { handle: b.reanudar.slice(0, 2000) } : {},
  };
  if (her.length) setup.tools = [{ functionDeclarations: her }];
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens", { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": k }, body: JSON.stringify({ uses: 1, expireTime: iso(28), newSessionExpireTime: iso(1.5), bidiGenerateContentSetup: setup }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("gemini", r.status, JSON.stringify(j).slice(0, 500)); return json({ error: r.status === 429 ? "saturado" : "gemini", detalle: String(j?.error?.message || "").slice(0, 200) }, r.status === 429 ? 429 : 502); }
  return json({ token: j.name, modelo: VIVO, minutos: 28 });
});
