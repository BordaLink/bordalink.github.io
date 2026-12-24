// IA de Link (asistente de BordaLink) con la clave de Gemini guardada en la nube.
// Así cualquier aparato del taller que entre con la cuenta BordaLink puede usar a Link
// sin pegar la clave en cada uno. La clave nunca regresa al navegador.
//   {"estado":true}               -> {"tiene":bool, "puede_guardar":bool}
//   {"guardar_clave":"AIza..."}  -> guarda la clave (solo la cuenta dueña)
//   {"modelo":"...", "cuerpo":{}} -> reenvía a Gemini generateContent y regresa su respuesta
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const DUENOS = ["bordalink2017@gmail.com"];
// Cuentas creadas desde la invitación de Link (dic 2026): tienen tope propio y no gastan el del taller
const esNueva = (u: any) => Date.parse(u.created_at) > Date.parse("2026-12-24T04:30:00Z");
const MODELO_OK = /^gemini-[a-z0-9.\-]+$/;

let clave: string | null = null, claveT = 0;
async function leeClave() {
  if (clave && Date.now() - claveT < 60000) return clave;
  const { data } = await sb.from("link_secretos").select("v").eq("k", "gemini").maybeSingle();
  clave = data?.v || null; claveT = Date.now();
  return clave;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Solo POST" }, 405);
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await sb.auth.getUser(jwt);
  const user = u?.user;
  if (!user) return json({ error: "Inicia sesión" }, 401);
  const dueno = DUENOS.includes((user.email || "").toLowerCase());

  let b: any = {};
  try { b = await req.json(); } catch { return json({ error: "Cuerpo inválido" }, 400); }

  if (b.estado) return json({ tiene: !!(await leeClave()), puede_guardar: dueno });

  if (typeof b.guardar_clave === "string") {
    if (!dueno) return json({ error: "Solo la cuenta dueña puede cambiar la clave" }, 403);
    const k = b.guardar_clave.trim();
    if (k.length < 20) return json({ error: "Esa clave se ve incompleta" }, 400);
    const t = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { headers: { "x-goog-api-key": k } });
    if (!t.ok) return json({ error: "Google no aceptó esa clave" }, 400);
    const { error } = await sb.from("link_secretos").upsert({ k: "gemini", v: k, updated_at: new Date().toISOString() });
    if (error) return json({ error: error.message }, 500);
    clave = k; claveT = Date.now();
    return json({ ok: true });
  }

  if (typeof b.modelo !== "string" || !MODELO_OK.test(b.modelo) || typeof b.cuerpo !== "object") return json({ error: "Petición inválida" }, 400);
  if (esNueva(user)) {
    if (JSON.stringify(b.cuerpo).length > 15_000_000) return json({ error: "muy grande" }, 413);
    const { data: ok, error } = await sb.rpc("brm_consumir", { p_accion: "link_ia_inv", p_quien: "u:" + user.id, p_max: 400, p_dia: 2000 });
    if (error) return json({ error: "servidor" }, 500);
    if (!ok) return json({ error: "limite" }, 429);
  }
  const k = await leeClave();
  if (!k) return json({ error: "Falta la clave de Gemini en la nube" }, 412);
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${b.modelo}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": k }, body: JSON.stringify(b.cuerpo),
  });
  return new Response(await r.text(), { status: r.status, headers: { ...CORS, "Content-Type": "application/json" } });
});
