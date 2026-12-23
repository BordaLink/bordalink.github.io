// Guía de fotos y recorrido inmersivo
function tomas(p) {
  const r = [], add = (id, sala, t, x, y, a, tipo) => r.push({ id, sala, t, x, y, a, pano: tipo === 'p' });
  add('fachada', 'Fachada', 'Colóquese en diagonal, desde la acera de enfrente, para mostrar el frente y un costado. Evite vehículos y cables al centro.', 14, 86, -45);
  if (p.tipo === 'Terreno') { add('fondo', 'Terreno', 'Desde el fondo, apunte hacia la calle para mostrar el tamaño.', 50, 12, 90); add('pano', 'Terreno completo', 'Colóquese en el centro y tome una panorámica girando despacio.', 50, 50, -90, 'p'); return r; }
  const otros = () => (p.extra || []).forEach(e => add(e.id, e.n, 'Colóquese en la puerta y muestre el espacio completo. Incluya un borde del cuarto anterior para indicar cómo conectan.', 50, 92, -90));
  if (p.tipo === 'Local o taller') { add('entrada', 'Entrada', 'Desde la puerta, muestre todo el espacio hacia el fondo.', 50, 92, -90); add('pano', 'Área principal', 'Colóquese en el centro y tome una panorámica girando despacio.', 50, 50, -90, 'p'); add('fondo', 'Desde el fondo', 'Colóquese al fondo y apunte hacia la entrada.', 12, 12, 45); add('ban1', 'Baño', 'Desde la puerta, con la tapa cerrada.', 50, 92, -80); otros(); return r; }
  add('sala', 'Sala', 'Colóquese en el centro de la sala. Abra cortinas, encienda las luces y tome una panorámica girando despacio.', 50, 55, -90, 'p');
  add('sala2', 'Sala, segunda vista', 'Colóquese en la esquina junto a la entrada y apunte a la ventana.', 12, 88, -45);
  add('comedor', 'Comedor', 'Desde la esquina más lejana, que la mesa quede completa.', 88, 88, -135);
  add('cocina', 'Cocina', 'Desde la puerta, a la altura del pecho. Retire utensilios y objetos de la barra.', 50, 90, -90);
  for (let i = 1; i <= Math.min(8, num(p.rec) || 1); i++) add('rec' + i, i === 1 ? 'Recámara principal' : 'Recámara ' + i, 'Colóquese en la esquina de la puerta y apunte a la ventana. Cama tendida y piso libre.', 12, 88, -45);
  for (let i = 1; i <= Math.min(6, Math.ceil(num(p.banos)) || 1); i++) add('ban' + i, 'Baño ' + (i > 1 ? i : ''), 'Desde la puerta, con la tapa cerrada. Evite aparecer en el espejo.', 50, 92, -80);
  if (p.alberca) add('alberca', 'Alberca', 'Colóquese en una esquina de la alberca y tome una panorámica. De preferencia al atardecer.', 14, 84, -45, 'p');
  otros();
  add('vista', 'Terraza o patio', 'Colóquese en la salida y apunte hacia afuera, con el horizonte nivelado.', 50, 88, -90, 'p');
  return r;
}
function croquis(s) {
  const g = Math.PI / 180, L = 60, pt = d => { const a = (s.a + d) * g; return `${(s.x + L * Math.cos(a)).toFixed(1)} ${(s.y + L * Math.sin(a)).toFixed(1)}`; };
  const cono = s.pano ? `<circle cx="${s.x}" cy="${s.y}" r="32" fill="#d9a52c" opacity=".3"/><path d="M${s.x + 24} ${s.y - 14}a28 28 0 1 1-8-10m0-9v10h-10" fill="none" stroke="#d9a52c" stroke-width="3"/>` : `<path d="M${s.x} ${s.y}L${pt(-32)}L${pt(32)}Z" fill="#d9a52c" opacity=".4"/>`;
  return `<svg viewBox="-6 -6 112 112" role="img" aria-label="Dónde colocarse y hacia dónde apuntar"><rect width="100" height="100" fill="none" stroke="currentColor" stroke-width="3"/><path d="M30 0h40" stroke="#8d8f96" stroke-width="6"/><svg width="100" height="100" viewBox="0 0 100 100">${cono}</svg><circle cx="${s.x}" cy="${s.y}" r="6" fill="#d9a52c"/></svg>`;
}
// Achica, mide luz y nitidez, y aclara la foto (sin inventar nada)
async function prepararFoto(file, aclarar) {
  const bm = await createImageBitmap(file, { imageOrientation: 'from-image' }), pano = bm.width / bm.height >= 1.9;
  const k = Math.min(1, (pano ? 4096 : 1800) / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
  c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
  const x = c.getContext('2d'); x.drawImage(bm, 0, 0, c.width, c.height);
  const s = document.createElement('canvas'), w = s.width = 320, h = s.height = Math.max(3, Math.round(320 * c.height / c.width)), sx = s.getContext('2d', { willReadFrequently: true });
  sx.drawImage(c, 0, 0, w, h); const d = sx.getImageData(0, 0, w, h).data, l = new Float32Array(w * h); let m = 0;
  for (let i = 0; i < l.length; i++) m += l[i] = .3 * d[i * 4] + .59 * d[i * 4 + 1] + .11 * d[i * 4 + 2]; m /= l.length;
  let s1 = 0, s2 = 0, n = 0; for (let yy = 1; yy < h - 1; yy++) for (let xx = 1; xx < w - 1; xx++) { const i = yy * w + xx, v = 4 * l[i] - l[i - 1] - l[i + 1] - l[i - w] - l[i + w]; s1 += v; s2 += v * v; n++; }
  const nit = s2 / n - (s1 / n) ** 2, av = [];
  if (m < 62) av.push('resultó oscura'); if (m > 215) av.push('tiene exceso de luz'); if (nit < 45) av.push('se ve movida o borrosa'); if (!pano && bm.height > bm.width) av.push('está en vertical; gire el celular');
  if (aclarar && m < 125) { const f = Math.min(1.4, 125 / Math.max(m, 1)), o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const ox = o.getContext('2d'); ox.drawImage(c, 0, 0); ox.globalCompositeOperation = 'screen'; ox.globalAlpha = Math.min(.7, (f - 1) * 1.5); ox.drawImage(c, 0, 0); x.drawImage(o, 0, 0); }
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .85)); return { blob, pano, avisos: av, ratio: c.width / c.height };
}
// Escenas de muestra: se trazan rayo por rayo, no son fotos
function muestra(tipo) {
  const W = 2048, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H), T = tipo === 'terraza';
  const R = T ? [-4, 4, -1.5, 3, -5, 4] : [-3.4, 3.4, -1.5, 1.6, -3.2, 3.2];
  const cajas = T ? [[-3.6, -2.4, -1.5, -1.05, -1, 1.6, [232, 226, 214]], [-3.8, -3.6, -1.5, -.6, -1, 1.6, [214, 206, 190]], [1.6, 2.6, -1.5, -.9, -1.6, -.6, [146, 96, 62]], [-4, 4, -.55, -.48, -5, -4.94, [240, 244, 245]]]
    : [[-3.2, -2.2, -1.5, -.95, -1.6, 1.6, [222, 214, 200]], [-3.4, -3.15, -1.5, -.4, -1.6, 1.6, [206, 196, 180]], [-1.4, -.4, -1.5, -1.05, -.7, .7, [140, 92, 60]], [3.0, 3.4, -1.5, -.8, -1.2, 1.2, [120, 78, 52]], [3.3, 3.4, -.4, .7, -.9, .9, [22, 30, 34]], [-3.4, -3.36, 0, .9, -.9, .9, [240, 86, 58]]];
  const cielo = (dx, dy, dz) => { const el = dy / Math.hypot(dx, dz), az = Math.atan2(dx, -dz); if (el < 0) { const g = Math.exp(-((az * 5) ** 2)), o = Math.sin(1 / (.02 - el) * 3 + az * 40) * 7; return [20 + 190 * g + o, 92 + 60 * g + o, 116 + 5 * g + o]; }
    const mt = .055 + .035 * Math.sin(az * 5 + 1) + .025 * Math.sin(az * 11); if (Math.abs(az) > .45 && el < mt) return [28, 66, 78]; if (Math.hypot(az, el - .07) < .05) return [255, 236, 190]; const t = Math.min(1, el * 1.6); return [250 - 160 * t, 150 + 10 * t, 112 + 90 * t]; };
  for (let j = 0; j < H; j++) { const ph = (.5 - (j + .5) / H) * Math.PI, cy = Math.cos(ph), dy = Math.sin(ph); for (let i = 0; i < W; i++) {
    const th = ((i + .5) / W - .5) * 2 * Math.PI, D = [Math.sin(th) * cy, dy, -Math.cos(th) * cy]; let best = 1e9, col;
    for (const b of cajas) { let a = 0, z = 1e9, eje = 0; for (let k = 0; k < 3; k++) { let u = b[k * 2] / D[k], v = b[k * 2 + 1] / D[k]; if (u > v) [u, v] = [v, u]; if (u > a) { a = u; eje = k; } z = Math.min(z, v); } if (a < z && a > .01 && a < best) { best = a; const s = [.86, 1.04, .72][eje]; col = b[6].map(q => q * s); } }
    let t = 1e9, e = 0; for (let k = 0; k < 3; k++) { const q = (D[k] > 0 ? R[k * 2 + 1] : R[k * 2]) / D[k]; if (q < t) { t = q; e = k; } }
    if (t < best) { const P = D.map(q => q * t), so = .74 + .26 * Math.exp(-(t * t) / 22);
      if (e === 1 && dy < 0) { const tb = T ? (Math.floor(P[0]) + Math.floor(P[2])) & 1 : Math.floor(P[0] / .3) & 1, ln = T ? 0 : Math.abs(P[0] / .3 % 1) < .04 ? -26 : 0; col = (T ? [206, 190, 168] : [176, 128, 88]).map(q => (q + tb * 9 + ln) * so); const de = [[-2.7, 0], [-.9, 0]].some(q => !T && Math.hypot(P[0] - q[0], P[2]) < .95); if (de) col = col.map(q => q * .8); }
      else if (e === 1) { col = T ? (Math.abs(P[2] % 1) < .16 && P[2] > -2 ? [120, 78, 52] : P[2] > -2 ? cielo(...D) : cielo(...D)) : [244, 241, 235].map(q => q * so); if (!T && [-1.6, 0, 1.6].some(z => Math.hypot(P[0], P[2] - z) < .09)) col = [255, 250, 230]; }
      else if (T && !(e === 2 && P[2] > 0)) { const vid = e === 2 && P[1] < -.55; col = cielo(...D); if (vid) col = col.map(q => q * .85 + 26); if (e === 0 && P[2] > 2.4) col = [236, 230, 220].map(q => q * so); }
      else if (!T && e === 2 && P[2] < 0 && Math.abs(P[0]) < 2.7 && P[1] > -1.25 && P[1] < 1.2) col = Math.abs(Math.abs(P[0]) - .9) < .035 || Math.abs(P[0]) > 2.64 || P[1] > 1.15 || P[1] < -1.2 ? [38, 50, 55] : cielo(...D);
      else { col = (e === 0 ? [232, 226, 216] : [240, 236, 228]).map(q => q * so); if (e === 2 && P[2] > 0 && Math.abs(P[0] - 1.3) < .5 && P[1] < .65) col = [150, 104, 70]; } }
    const o = (j * W + i) * 4; im.data[o] = col[0]; im.data[o + 1] = col[1]; im.data[o + 2] = col[2]; im.data[o + 3] = 255; } }
  x.putImageData(im, 0, 0); return c;
}
const cargarThree = () => window.THREE ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
let cerrarTour = () => {};
async function abrirTour(titulo, salas, ejemplo) { // salas: [{n, url|canvas, pano}]
  const T = document.getElementById('tour'); T.hidden = false; document.body.style.overflow = 'hidden'; T.textContent = '';
  const el = (t, c, x) => { const e = document.createElement(t); e.className = c || ''; if (x) e.textContent = x; return e; };
  const esc = el('div', 'scene'), top = el('div', 'top'), rooms = el('div', 'rooms'), tt = el('div'), sub = el('div', 'sm'), paso = el('button', 'paso'), capa = el('div', 'mist'); tt.append(el('h3', '', titulo), sub);
  const x = el('button', 'btn c', 'Salir'); top.append(tt, x); T.append(capa, esc, paso, top, rooms); const zonas = salas.some(s => s.zona) ? [...new Set(salas.map(s => s.zona))] : null; let act = 0; let vivo = true, limpia = () => {};
  const tecla = e => { if (e.key === 'Escape') cerrarTour(); if (e.key === 'ArrowRight') ir((act + 1) % salas.length); if (e.key === 'ArrowLeft') ir((act - 1 + salas.length) % salas.length); }; addEventListener('keydown', tecla);
  cerrarTour = x.onclick = () => { vivo = false; limpia(); removeEventListener('keydown', tecla); T.hidden = true; T.textContent = ''; document.body.style.overflow = ''; }; x.focus();
  let vez = 0;
  const ir = async i => { const mi = ++vez; limpia(); limpia = () => {}; act = i; const s = salas[i], ib = zonas ? zonas.indexOf(s.zona) : i, sig = salas[(i + 1) % salas.length]; [...rooms.children].forEach((b, j) => b.classList.toggle('on', ib === j)); rooms.scrollTo({ left: rooms.children[ib].offsetLeft - rooms.clientWidth / 2 + rooms.children[ib].offsetWidth / 2 }); esc.textContent = ''; sub.textContent = [zonas ? `${i + 1} de ${salas.length}: ${s.n}` : ejemplo ? 'Escena de muestra, no es una casa real' : s.n, s.ret && 'imagen retocada', s.acceso && 'acceso, no incluido en la venta'].filter(Boolean).join(', ');
    paso.hidden = salas.length < 2; paso.textContent = '↑ ' + (i === salas.length - 1 ? 'Volver al inicio' : s.acc || 'Ir a ' + sig.n); paso.style.cssText = ''; capa.style.backgroundImage = s.url && !s.pano ? `url('${s.url}')` : ''; paso.onclick = () => { const im = esc.querySelector('img'); if (im && !matchMedia('(prefers-reduced-motion:reduce)').matches) { im.style.transition = 'transform .28s ease-in,opacity .28s'; im.style.transformOrigin = `${(s.hx ?? .5) * 100}% ${(s.hy ?? .55) * 100}%`; im.style.transform = 'scale(1.5)'; im.style.opacity = '.25'; setTimeout(() => vivo && act === i && ir((i + 1) % salas.length), 270); } else ir((i + 1) % salas.length); };
    let drag = null, vx = 0, vy = 0; const mov = f => { esc.onpointerdown = e => { drag = [e.clientX, e.clientY]; esc.setPointerCapture(e.pointerId); }; esc.onpointermove = e => { if (!drag) return; f(e.clientX - drag[0], e.clientY - drag[1]); drag = [e.clientX, e.clientY]; }; esc.onpointerup = esc.onpointercancel = () => drag = null; };
    if (s.pano) { try { await cargarThree(); if (!vivo || mi !== vez) return;
      const r = new THREE.WebGLRenderer({ antialias: true }); r.setPixelRatio(Math.min(2, devicePixelRatio)); esc.append(r.domElement); const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(72, 1, .1, 100), tex = s.canvas ? new THREE.CanvasTexture(s.canvas) : await new Promise((ok, no) => new THREE.TextureLoader().load(s.url, ok, undefined, no)); if (!vivo || mi !== vez) { r.dispose(); return; }
      tex.minFilter = THREE.LinearFilter; const rat = tex.image.width / tex.image.height, esfera = s.canvas || (rat > 1.95 && rat < 2.05); let geo, lim = 1.3, arco = Math.PI * 2;
      if (esfera) geo = new THREE.SphereGeometry(20, 64, 40); else { arco = Math.min(Math.PI * 2, rat * .95); const al = arco * 20 / rat; geo = new THREE.CylinderGeometry(20, 20, al, 96, 1, true, Math.PI - arco / 2, arco); lim = Math.max(0, Math.atan(al / 40) - .3); cam.fov = Math.min(72, 2 * Math.atan(al / 40) * 180 / Math.PI * .92); }
      geo.scale(-1, 1, 1); if (esfera) geo.rotateY(-Math.PI / 2); sc.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex })));
      let yaw = 0, pit = 0; const pinta = () => { if (!vivo) return; const w = esc.clientWidth, h = esc.clientHeight; if (!w) return; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); const mz = Math.max(0, arco / 2 - Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect)); if (arco < 6.2) yaw = Math.max(-mz, Math.min(mz, yaw)); pit = Math.max(-lim, Math.min(lim, pit)); cam.lookAt(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), -Math.cos(yaw) * Math.cos(pit)); r.render(sc, cam); };
      mov((dx, dy) => { yaw -= dx * .0042; pit += dy * .0042; pinta(); }); const ro = new ResizeObserver(pinta); ro.observe(esc); pinta(); limpia = () => { ro.disconnect(); tex.dispose(); geo.dispose(); r.dispose(); r.forceContextLoss(); }; return; } catch (e) { if (!vivo || mi !== vez) return; esc.textContent = ''; } }
    const im = s.canvas || new Image(); if (!s.canvas) { im.src = s.url; im.alt = s.n; im.draggable = false; try { await im.decode(); } catch { if (vivo && mi === vez) esc.append(el('p', 'wrap', 'No se pudo cargar esta foto.')); return; } } if (!vivo || mi !== vez) return; esc.append(im);
    let ox = 0, oy = 0; const pon = () => { const w = esc.clientWidth, h = esc.clientHeight, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, k = iw < ih && w > h ? Math.min(w / iw, h / ih * 1.35) : Math.max(w / iw, h / ih) * 1.06, W = iw * k, H = ih * k, lx = Math.max(0, (W - w) / 2), ly = Math.max(0, (H - h) / 2); ox = Math.max(-lx, Math.min(lx, ox)); oy = Math.max(-ly, Math.min(ly, oy)); if (s.hx) { paso.style.left = Math.max(90, Math.min(w - 90, (w - W) / 2 + ox + s.hx * W)) + 'px'; paso.style.top = Math.max(130, Math.min(h - 130, (h - H) / 2 + oy + s.hy * H)) + 'px'; paso.style.bottom = 'auto'; } im.style.cssText = `inset:auto;animation:entra .35s;width:${W}px;height:${H}px;max-width:none;left:${(w - W) / 2 + ox}px;top:${(h - H) / 2 + oy}px`; };
    mov((dx, dy) => { ox += dx * 1.2; oy += dy * 1.2; pon(); }); const ro = new ResizeObserver(pon); ro.observe(esc); pon(); limpia = () => ro.disconnect(); };
  (zonas || salas.map(s => s.n)).forEach((n, i) => { const b = el('button', '', n); b.onclick = () => ir(zonas ? salas.findIndex(s => s.zona === n) : i); rooms.append(b); }); ir(0);
}
function abrirCasa3D() { // casa de muestra para caminar, página aparte
  const T = document.getElementById('tour'); T.hidden = false; document.body.style.overflow = 'hidden'; T.innerHTML = '<iframe src="mirador.html" title="Casa Mirador en 3D, casa de muestra" allow="fullscreen; xr-spatial-tracking"></iframe><button class="btn c" id="sal3d">Salir</button>';
  cerrarTour = document.getElementById('sal3d').onclick = () => { T.hidden = true; T.textContent = ''; document.body.style.overflow = ''; };
}
