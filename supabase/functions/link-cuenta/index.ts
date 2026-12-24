// Crea una cuenta nueva de Link con clave de invitación. Cada cuenta ve solo sus propios datos.
// {"nombre","correo","clave","invitacion"} -> {"ok":true}
// La clave de invitación vive en link_secretos (k = 'invitacion'); si se borra, ya nadie puede crear cuenta.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "https://bordalink.github.io", "Vary": "Origin", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const MAX_CUENTAS = 30;
const limpia = (s: unknown) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Solo POST" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "formato" }, 400); }
  const ip = (req.headers.get("x-forwarded-for") || "?").split(",")[0].trim().slice(0, 60);
  const { data: ok, error } = await sb.rpc("brm_consumir", { p_accion: "link_cuenta", p_quien: "ip:" + ip, p_max: 15, p_dia: 100 });
  if (error) { console.error(error.message); return json({ error: "servidor" }, 500); }
  if (!ok) return json({ error: "limite" }, 429);

  const { data: s } = await sb.from("link_secretos").select("v").eq("k", "invitacion").maybeSingle();
  const buena = limpia(s?.v);
  if (!buena) return json({ error: "cerrado" }, 403);
  if (limpia(b?.invitacion) !== buena) return json({ error: "invitacion" }, 403);

  const nombre = String(b?.nombre ?? "").trim().slice(0, 60), correo = String(b?.correo ?? "").trim().toLowerCase(), clave = String(b?.clave ?? "");
  if (!nombre) return json({ error: "nombre" }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) || correo.length > 120 || correo.endsWith("@equipo.mondragon.app")) return json({ error: "correo" }, 400);
  if (clave.length < 8 || clave.length > 72) return json({ error: "clave" }, 400);

  const { data: n, error: e1 } = await sb.rpc("link_total_nuevas");
  if (e1) { console.error(e1.message); return json({ error: "servidor" }, 500); }
  if ((n ?? 0) >= MAX_CUENTAS) return json({ error: "lleno" }, 403);
  const { error: e2 } = await sb.auth.admin.createUser({ email: correo, password: clave, email_confirm: true, user_metadata: { nombre }, app_metadata: { origen: "link_invitado" } });
  if (e2) {
    if (/already|registered|exists/i.test(e2.message)) return json({ error: "existe" }, 409);
    if (/password|weak/i.test(e2.message)) return json({ error: "clave" }, 400);
    console.error("alta", e2.message); return json({ error: "servidor" }, 500);
  }
  return json({ ok: true });
});
