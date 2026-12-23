// Prepara un logo en el propio celular: quita el fondo blanco si lo tiene, recorta las orillas y lo deja ligero.
const LogoPrep = (() => {
  const LADO = 640, TOPE = 480000;
  async function lee(archivo) {
    if (!/^image\//.test(archivo.type) && !/\.(png|jpe?g|webp|svg)$/i.test(archivo.name || '')) throw new Error('Ese archivo no es una imagen.');
    const u = URL.createObjectURL(archivo);
    try { const im = new Image(); im.src = u; await im.decode(); const w = im.naturalWidth || 600, h = im.naturalHeight || 600, k = Math.min(1, 1200 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c; }
    catch { throw new Error('No fue posible abrir esa imagen. Pruebe con PNG o JPG.'); } finally { URL.revokeObjectURL(u); }
  }
  // Borra el color parejo del fondo, también en los huecos de las letras
  function sinFondo(c) {
    const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const x = o.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0);
    const w = o.width, h = o.height, d = x.getImageData(0, 0, w, h), p = d.data, esq = [0, w - 1, (h - 1) * w, h * w - 1].map(i => [...p.slice(i * 4, i * 4 + 4)]);
    if (esq.some(e => e[3] < 40)) return { c: o, quito: false }; // ya viene transparente
    const b = esq[0]; if (esq.some(e => Math.max(...[0, 1, 2].map(i => Math.abs(e[i] - b[i]))) > 26)) return { c: o, quito: false }; // el fondo no es parejo
    const dif = i => Math.max(Math.abs(p[i * 4] - b[0]), Math.abs(p[i * 4 + 1] - b[1]), Math.abs(p[i * 4 + 2] - b[2])), v = new Uint8Array(w * h), pila = [];
    const mete = i => { if (!v[i] && dif(i) < 60) { v[i] = 1; pila.push(i); } };
    for (let i = 0; i < w; i++) { mete(i); mete((h - 1) * w + i); } for (let j = 0; j < h; j++) { mete(j * w); mete(j * w + w - 1); }
    for (let i = 0; i < w * h; i++) if (dif(i) < 12) mete(i);
    while (pila.length) { const i = pila.pop(), q = i % w; if (q) mete(i - 1); if (q < w - 1) mete(i + 1); if (i >= w) mete(i - w); if (i < (h - 1) * w) mete(i + w); }
    for (let i = 0; i < v.length; i++) if (v[i]) { const a = dif(i); p[i * 4 + 3] = a < 18 ? 0 : Math.round(255 * (a - 18) / 42); }
    x.putImageData(d, 0, 0); return { c: o, quito: true };
  }
  function listo(c, tope) {
    const w = c.width, h = c.height, p = c.getContext('2d').getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (p[(y * w + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) throw new Error('La imagen salió vacía. Pruebe sin quitar el fondo.');
    const W = x1 - x0 + 1, H = y1 - y0 + 1;
    for (let L = LADO; ; L = Math.round(L * .8)) { const k = Math.min(1, L / Math.max(W, H)), o = document.createElement('canvas'); o.width = Math.max(1, Math.round(W * k)); o.height = Math.max(1, Math.round(H * k)); const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, x0, y0, W, H, 0, 0, o.width, o.height); const u = o.toDataURL('image/png'); if (u.length < tope || L < 160) return { img: u, w: o.width, h: o.height }; }
  }
  // ¿Se perdería sobre un fondo oscuro?
  function oscuro(c) { const p = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, o = 0; for (let i = 0; i < p.length; i += 16) if (p[i + 3] > 128) { n++; if (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11 < 75) o++; } return n && o / n > .3; }
  return { lee, async prepara(c, quita, tope = TOPE) { if (!quita) return { ...listo(c, tope), quito: false, oscuro: false }; const r = sinFondo(c); return { ...listo(r.c, tope), quito: r.quito, oscuro: oscuro(r.c) }; }, vale: u => /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(u || '') };
})();
