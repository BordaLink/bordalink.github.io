// BordaLink · Mejora de imagen y efecto bordado con Gemini. La clave vive en el servidor, nunca en el celular:
// primero el secreto GEMINI_API_KEY y, si no existe, la clave que Link guardó en la nube (tabla link_secretos).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const GBASE = "https://generativelanguage.googleapis.com/v1beta";
const MAX_B64 = 12_000_000; // ~9 MB de imagen
const MODELOS_RESPALDO = ["gemini-3.1-flash-image-preview", "gemini-3-pro-image-preview", "gemini-2.5-flash-image"];

function findImage(o: any): { data: string; mime: string } | null {
  if (!o || typeof o !== "object") return null;
  const inl = o.inlineData || o.inline_data;
  if (inl && inl.data) return { data: inl.data, mime: inl.mimeType || inl.mime_type || "image/png" };
  if ((o.type === "image" || String(o.mime_type || o.mimeType || "").startsWith("image/")) && typeof o.data === "string" && o.data.length > 1000)
    return { data: o.data, mime: o.mime_type || o.mimeType || "image/png" };
  for (const v of Array.isArray(o) ? o : Object.values(o)) { const r = findImage(v); if (r) return r; }
  return null;
}

async function unModelo(key: string, modelo: string, tam: string, prompt: string, img: string, mime: string) {
  const parts = [{ text: prompt }, { inlineData: { mimeType: mime, data: img } }];
  let r = await fetch(`${GBASE}/models/${modelo}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { imageSize: tam } } }),
  });
  let j: any = await r.json().catch(() => ({}));
  if (!r.ok && r.status === 400 && /imageSize|image_size|imageConfig/i.test(j?.error?.message || "")) {
    r = await fetch(`${GBASE}/models/${modelo}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseModalities: ["IMAGE", "TEXT"] } }),
    });
    j = await r.json().catch(() => ({}));
  }
  const out = r.ok ? findImage(j) : null;
  if (out) return out;
  const e: any = new Error(`${modelo}: ${j?.error?.message || (r.ok ? "no regresó imagen" : `HTTP ${r.status}`)}`);
  e.status = r.status;
  throw e;
}

async function gemini(key: string, modelo: string, tam: string, prompt: string, img: string, mime: string) {
  const errores: string[] = [];
  for (const m of [...new Set([modelo, ...MODELOS_RESPALDO])]) {
    try { return { ...(await unModelo(key, m, tam, prompt, img, mime)), modelo: m }; }
    catch (e: any) {
      errores.push(String(e.message || e));
      if (e.status === 429 || e.status === 401 || e.status === 403) break; // sin créditos o clave mala: no tiene caso seguir
    }
  }
  throw new Error(errores.join(" | "));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Solo POST" }, 405);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let key = Deno.env.get("GEMINI_API_KEY") || "";
  if (!key) { const { data } = await sb.from("link_secretos").select("v").eq("k", "gemini").maybeSingle(); key = data?.v || ""; }
  if (!key) return json({ error: "Falta configurar la clave de Gemini en el servidor", code: "no_key" }, 503);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Datos inválidos" }, 400); }
  const tipo = String(body?.tipo || "producto");
  const img = String(body?.image || "").replace(/^data:[^,]+,/, "");
  const mime = /^image\/(png|jpeg|webp)$/.test(body?.mime) ? body.mime : "image/jpeg";
  const detalle = String(body?.detalle || "").replace(/[^\p{L}\p{N} ,.:;#()\/-]/gu, "").slice(0, 200).trim();
  if (!img || img.length > MAX_B64) return json({ error: "Imagen vacía o demasiado grande" }, 400);

  const { data: cfg } = await sb.from("ia_config").select("activo,limite_dia").eq("id", 1).single();
  if (cfg && !cfg.activo) return json({ error: "La mejora con IA está en pausa", code: "pausa" }, 403);
  const desde = new Date(); desde.setUTCHours(6, 0, 0, 0); if (desde > new Date()) desde.setUTCDate(desde.getUTCDate() - 1);
  const { count } = await sb.from("ia_uso").select("id", { count: "exact", head: true }).eq("ok", true).gte("creado", desde.toISOString());
  if ((count ?? 0) >= (cfg?.limite_dia ?? 60)) return json({ error: "Se alcanzó el límite de mejoras de hoy", code: "limite" }, 429);

  const { data: p } = await sb.from("ia_prompts").select("prompt,modelo,tam").eq("tipo", tipo).single();
  if (!p) return json({ error: "Tipo de mejora desconocido" }, 400);
  const prompt = detalle ? `${p.prompt}\n\nORDER DETAILS (only describe the garment, never add them as text): ${detalle}` : p.prompt;
  const t0 = Date.now();
  try {
    const out = await gemini(key, p.modelo, p.tam, prompt, img, mime);
    await sb.from("ia_uso").insert({ tipo, modelo: out.modelo, tam: p.tam, ok: true, ms: Date.now() - t0 });
    return json({ image: out.data, mime: out.mime, tipo, tam: p.tam });
  } catch (e) {
    const msg = String((e as Error).message || e).slice(0, 500);
    await sb.from("ia_uso").insert({ tipo, modelo: p.modelo, tam: p.tam, ok: false, error: msg, ms: Date.now() - t0 });
    return json({ error: "No se pudo generar la imagen", detalle: msg }, 502);
  }
});
