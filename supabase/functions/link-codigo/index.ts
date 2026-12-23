// Da un código de un solo uso para conectar otro aparato a la MISMA cuenta, sin escribir la contraseña.
// Solo responde a quien ya tiene la sesión abierta; el código siempre es de su propia cuenta.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "https://bordalink.github.io", "Vary": "Origin", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Solo POST" }, 405);
  const { data: u } = await sb.auth.getUser((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
  if (!u?.user?.email) return json({ error: "sesion" }, 401);
  if (u.user.email.endsWith("@equipo.mondragon.app")) return json({ error: "cuenta" }, 403);
  const { data: ok, error } = await sb.rpc("brm_consumir", { p_accion: "link_codigo", p_quien: "u:" + u.user.id, p_max: 15, p_dia: 40 });
  if (error) { console.error(error.message); return json({ error: "servidor" }, 500); }
  if (!ok) return json({ error: "limite" }, 429);
  const { data, error: e2 } = await sb.auth.admin.generateLink({ type: "magiclink", email: u.user.email });
  if (e2 || !data?.properties?.email_otp) { console.error("codigo", e2?.message); return json({ error: "servidor" }, 500); }
  return json({ codigo: data.properties.email_otp, correo: u.user.email });
});
