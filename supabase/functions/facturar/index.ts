// BordaLink · Emite la factura (CFDI 4.0) de una orden con el proveedor de timbrado.
// Secretos: CFDI_KEY (llave del proveedor), CFDI_EMISOR (id del emisor). Mientras CFDI_LIVE no sea "si", solo acepta llaves de prueba.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const env = (k: string) => (Deno.env.get(k) || "").trim();
const API = "https://api.cfdi.express/v1";
const FORMA: Record<string, string> = { "Efectivo": "01", "Cheque": "02", "Transferencia": "03", "Tarjeta de crédito": "04", "Tarjeta de débito": "28" };
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
class Rechazo extends Error { constructor(m: string, public st = 400) { super(m); } }

async function pac(ruta: string, o: { method?: string; body?: unknown; key?: string } = {}) {
  let r: Response;
  try {
    r = await fetch(API + ruta, { method: o.method || "GET", signal: AbortSignal.timeout(45000),
      headers: { Authorization: "Bearer " + env("CFDI_KEY"), "Content-Type": "application/json", ...(o.key ? { "Idempotency-Key": o.key } : {}) },
      ...(o.body ? { body: JSON.stringify(o.body) } : {}) });
  } catch { return { st: 0, d: {} as any }; }
  return { st: r.status, d: await r.json().catch(() => ({})) as any };
}
function motivo(st: number, d: any) {
  if (st === 401 || st === 403) return "La llave del proveedor no es válida.";
  if (d.code === "insufficient_credits") return "Se acabó el saldo de timbres con el proveedor.";
  if (/csd/.test(d.code || "")) return "Tu sello digital (CSD) venció o no está cargado con el proveedor.";
  const L = Array.isArray(d.errors) ? d.errors.map((e: any) => e.message || e.path).filter(Boolean).slice(0, 3).join(" · ") : "";
  return (d.code === "sat_rejected" ? "El SAT la rechazó" + (d.satCode ? " (" + d.satCode + ")" : "") + ": " : "Revisa los datos: ") + (L || d.detail || d.title || "sin detalle");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Solo POST" }, 405);
  try {
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
    const { data: u } = await db.auth.getUser((req.headers.get("Authorization") || "").replace(/^Bearer /i, ""));
    const uid = u?.user?.id; if (!uid) throw new Rechazo("Vuelve a entrar con tu cuenta.", 401);
    const { data: permiso } = await db.from("fac_cuentas_orden").select("user_id").eq("user_id", uid).maybeSingle();
    if (!permiso) throw new Rechazo("Tu cuenta no tiene permiso para facturar.", 403);
    const p = await req.json().catch(() => ({}));
    const llave = env("CFDI_KEY"), live = llave.startsWith("sk_live_"), listo = !!llave && !!env("CFDI_EMISOR") && (!live || env("CFDI_LIVE") === "si");
    const leer = async () => (await db.from("fac_solicitudes").select("*").eq("owner", uid).eq("orden", String(p.orden || "")).maybeSingle()).data;
    const s = await leer();
    const vista = (x: any) => x && { estado: x.estado, uuid: x.pac?.uuid || x.pac?.prueba?.uuid || null, prueba: x.estado === "por_facturar" && !!x.pac?.prueba };
    if (p.accion === "estado") return json({ configurado: listo, prueba: !live, sol: vista(s) });
    if (!listo) throw new Rechazo("Falta conectar el proveedor de timbrado.", 503);
    if (!s) throw new Rechazo("Primero guarda los datos de factura de esta orden.", 404);
    const guardar = async (c: any) => { const { error } = await db.from("fac_solicitudes").update({ ...c, actualizado: new Date().toISOString() }).eq("id", s.id); if (error) throw error; };

    const terminar = async (d: any, previo: any) => {
      const inv = { id: d.id, uuid: d.uuid, total: Number(d.total) };
      if (!d.livemode) { await guardar({ estado: "por_facturar", pac: { canceladas: previo?.canceladas, prueba: inv } }); return json({ ok: true, prueba: true, uuid: d.uuid, total: inv.total }); }
      const fid = previo?.fila || crypto.randomUUID(); let archivo = null;
      try {
        const url = d.files?.pdfUrl; if (url) { const f = await fetch(url); if (f.ok) {
          const path = new Date().toISOString().slice(0, 7) + "/" + crypto.randomUUID() + "-factura.pdf";
          const up = await db.storage.from("fac-evidencias").upload(path, await f.arrayBuffer(), { contentType: "application/pdf" });
          if (!up.error) archivo = { id: path, nombre: "factura-orden-" + s.orden + ".pdf", tipo: "pdf" };
        } }
      } catch { /* el PDF se puede volver a bajar */ }
      const { error } = await db.from("fac_facturas").upsert({ id: fid, fecha: String(d.fecha || new Date().toISOString()).slice(0, 10), solicita: s.solicita, cliente: s.razon, rfc: s.rfc, concepto: s.concepto, folio: d.folioText || "", uuid: d.uuid, estado: "Timbrada", subtotal: Number(d.subtotal), iva: r2(Number(d.total) - Number(d.subtotal)), total: Number(d.total), cp: s.cp, archivo });
      if (error) throw error; // sigue en "timbrando": al revisar se completa sin volver a timbrar
      await guardar({ estado: "facturada", factura_id: fid, pac: { ...inv, canceladas: previo?.canceladas } });
      return json({ ok: true, prueba: false, uuid: d.uuid, total: inv.total });
    };
    const resolver = async (r: { st: number; d: any }, previo: any) => {
      if ((r.st === 200 || r.st === 201) && r.d.status === "stamped" && r.d.uuid) return await terminar(r.d, previo);
      if (r.st === 0 || r.st === 409 || r.st >= 500 || r.st < 300) { if (r.d.id) await guardar({ pac: { ...previo, id: r.d.id } }); return json({ pendiente: true }); }
      await guardar({ estado: "por_facturar", pac: previo?.canceladas ? { canceladas: previo.canceladas } : null });
      throw new Rechazo(motivo(r.st, r.d), 422);
    };

    if (p.accion === "emitir") {
      if (s.estado !== "por_facturar") throw new Rechazo(s.estado === "facturada" ? "Esta orden ya está facturada." : "Esta factura se está procesando. Toca Revisar.", 409);
      const L = Array.isArray(p.items) ? p.items : [];
      if (!L.length || L.length > 20) throw new Rechazo("La orden no tiene prendas con precio.");
      const items = L.map((x: any) => {
        const it = { productCode: String(x.clave || ""), unitCode: String(x.unidad || "").toUpperCase(), description: String(x.desc || "").trim().slice(0, 1000), quantity: Number(x.cant), unitPrice: Number(x.precio) };
        if (!/^\d{8}$/.test(it.productCode)) throw new Rechazo("La clave SAT del producto lleva 8 números.");
        if (!/^[A-Z0-9]{2,3}$/.test(it.unitCode)) throw new Rechazo("Revisa la clave de unidad.");
        if (!it.description || !(it.quantity > 0) || !(it.unitPrice > 0)) throw new Rechazo("Hay una prenda sin nombre, piezas o precio.");
        return it;
      });
      const suma = items.reduce((a: number, x: any) => a + x.quantity * x.unitPrice, 0), total = r2(p.masIva ? r2(suma) + r2(r2(suma) * .16) : suma);
      if (Math.abs(total - Number(s.total)) > .01) throw new Rechazo("La orden cambió. Cierra esta ventana y vuelve a tocar Facturar.", 409);
      const liq = Number(s.pagado) >= Number(s.total);
      if (liq && !FORMA[s.forma]) throw new Rechazo("Falta la forma de pago.");
      const body = { merchantId: env("CFDI_EMISOR"), metodoPago: liq ? "PUE" : "PPD", formaPago: liq ? FORMA[s.forma] : "99", usoCfdi: s.uso, folio: String(s.orden).slice(0, 40), pricesIncludeTax: !p.masIva, lineDecimals: 6, receiver: { rfc: s.rfc, name: s.razon, zip: s.cp, regimenFiscal: s.regimen }, items };
      const previo = { key: crypto.randomUUID(), body, live, fila: crypto.randomUUID(), canceladas: s.pac?.canceladas };
      // candado: solo una petición a la vez puede timbrar esta orden
      const { data: mio, error } = await db.from("fac_solicitudes").update({ estado: "timbrando", pac: previo }).eq("id", s.id).eq("estado", "por_facturar").select("id");
      if (error) throw error; if (!mio?.length) throw new Rechazo("Esta factura ya se está procesando.", 409);
      return await resolver(await pac("/invoices", { method: "POST", body, key: previo.key }), previo);
    }
    if (p.accion === "revisar") {
      if (s.estado !== "timbrando") return json({ sol: vista(s), ok: s.estado === "facturada" });
      if (s.pac?.live !== live) throw new Rechazo("Cambió el modo del proveedor mientras se procesaba.", 409);
      if (s.pac.id) { const r = await pac("/invoices/" + encodeURIComponent(s.pac.id)); if (r.st === 200) return await resolver(r, s.pac); return json({ pendiente: true }); }
      return await resolver(await pac("/invoices", { method: "POST", body: s.pac.body, key: s.pac.key }), s.pac); // misma llave: no timbra dos veces
    }
    const id = s.estado === "facturada" ? s.pac?.id : s.pac?.prueba?.id;
    if (!id) throw new Rechazo("Esta orden todavía no tiene factura.", 404);
    if (p.accion === "archivo") {
      const r = await pac("/invoices/" + encodeURIComponent(id)), url = p.tipo === "xml" ? r.d.files?.xmlUrl : r.d.files?.pdfUrl;
      if (!url) throw new Rechazo("El archivo todavía se está preparando. Intenta en un momento.", 409);
      const f = await fetch(url); if (!f.ok) throw new Rechazo("No se pudo bajar el archivo.", 502);
      const b = new Uint8Array(await f.arrayBuffer()); let t = ""; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192));
      return json({ b64: btoa(t) });
    }
    if (p.accion === "cancelar") {
      if (!["02", "03"].includes(p.motivo)) throw new Rechazo("Elige el motivo.");
      const r = await pac("/invoices/" + encodeURIComponent(id) + "/cancel", { method: "POST", body: { motivo: p.motivo }, key: "cancelar-" + id + "-" + p.motivo });
      if (r.st >= 300 || r.st === 0) throw new Rechazo(r.st === 0 || r.st >= 500 ? "El proveedor no respondió. Intenta en un momento." : motivo(r.st, r.d), 422);
      if (r.d.status !== "cancelled") return json({ enProceso: true });
      if (s.factura_id) { const { error } = await db.from("fac_facturas").update({ estado: "Cancelada" }).eq("id", s.factura_id); if (error) throw error; }
      const c = [...(s.pac?.canceladas || []), ...(s.estado === "facturada" ? [s.pac.uuid] : [])];
      await guardar({ estado: "por_facturar", factura_id: null, pac: c.length ? { canceladas: c } : null });
      return json({ ok: true });
    }
    throw new Rechazo("Acción desconocida.");
  } catch (e: any) {
    if (e instanceof Rechazo) return json({ error: e.message }, e.st);
    console.error(e?.message || e); return json({ error: "No se pudo completar. Intenta otra vez." }, 500);
  }
});
