// Datos y cálculos. Todo es ESTIMACIÓN; los supuestos propios están marcados.
const UMA = 117.31; // UMA diaria 2026
const FECHA_DATOS = 'diciembre de 2026';
// m2: precio promedio de OFERTA por m² construido (portales). cat: suelo catastral en UMA/m², [mín, máx] del decreto 469.
const COLONIAS = [
  { n: 'Acapulco Centro', m2: 12916, cat: [7.10, 18.94] },
  { n: 'Aeropuerto', m2: 38851, cat: [9.47, 14.20] },
  { n: 'Alta Costa Azul', m2: 12093 },
  { n: 'Costa Azul', m2: 20554, casa: 12985, cat: [4.73, 33.14] },
  { n: 'Cuauhtémoc Infonavit', m2: 9676 },
  { n: 'Ciudad Renacimiento', m2: 6900, cat: [4.73, 11.84] },
  { n: 'El Cayaco', m2: 12585, cat: [3.79, 7.10] },
  { n: 'El Coloso', m2: 5083, cat: [3.79, 7.10] },
  { n: 'El Roble', m2: 10186 },
  { n: 'Farallón', m2: 14969, cat: [9.47, 23.68] },
  { n: 'Guitarrón', m2: 17067, cat: [23.68, 33.14] },
  { n: 'Hornos Insurgentes', m2: 13491 },
  { n: 'Icacos', m2: 33200, cat: [7.10, 23.68] },
  { n: 'Jardín de los Amates', m2: 10913 },
  { n: 'La Garita', m2: 8910, cat: [7.10, 11.84] },
  { n: 'La Poza', m2: 20818, cat: [4.73, 33.14] },
  { n: 'Las Brisas', m2: 17473, cat: [23.68, 26.04] },
  { n: 'Las Cruces', m2: 8911, cat: [3.79, 11.84] },
  { n: 'Las Playas', m2: 14929 },
  { n: 'Llano Largo, Joyas del Marqués II', m2: 8552, cat: [3.79, 7.10] },
  { n: 'Llano Largo, Villa Tulipanes', m2: 9164, cat: [3.79, 7.10] },
  { n: 'Lomas de Costa Azul', m2: 13003 },
  { n: 'Magallanes', m2: 16026 },
  { n: 'Paso Limonero', m2: 4707 },
  { n: 'Pie de la Cuesta', m2: 12549, cat: [4.73, 11.84] },
  { n: 'Playa Diamante', m2: 37643, casa: 29466, cat: [18.94, 33.14] },
  { n: 'Progreso', m2: 12559, cat: [9.47, 11.84] },
  { n: 'Puerto Marqués', m2: 21847, cat: [7.10, 28.41] },
  { n: 'Vista Alegre', m2: 10876 },
];
// Clases del decreto 469: UMA de construcción en casa y en departamento
const CLASES = [
  { n: 'Popular', c: 18.92, d: 18.92 }, { n: 'Económica', c: 33.16, d: 28.40 }, { n: 'Interés social', c: 42.60, d: 33.16 },
  { n: 'Medio', c: 56.80, d: 42.60 }, { n: 'Media alta', c: 71.00, d: 56.80 }, { n: 'Semilujo', c: 85.20, d: 66.68 },
  { n: 'Lujo', c: 94.68, d: 85.20 }, { n: 'Plus', c: 118.36, d: 118.36 },
];
const MAT = {
  muros: ['Muros', [['Aparentes o sin aplanar', 0], ['Aplanado y pintura', 2.4], ['Pasta o acabado fino', 4], ['Cantera, mármol o madera', 6.5]]],
  pisos: ['Pisos', [['Firme de concreto', 0], ['Loseta económica', 2], ['Loseta media o cerámica', 3], ['Porcelanato', 4.6], ['Mármol', 6.5]]],
  techo: ['Techo', [['Lámina', 0], ['Losa sencilla o vigueta', 2.6], ['Losa con claros amplios', 4.4], ['Losa con plafón o doble altura', 6]]],
  cocina: ['Cocina y baños', [['Básicos', 1], ['Completos', 3], ['Integral y canceles', 4.6], ['Lujo, granito o mármol', 6.5]]],
};
const EDO = [['Nuevo', 1], ['Bueno', .968], ['Regular', .9191], ['Reparaciones sencillas', .8199], ['Reparaciones medias', .668], ['Reparaciones importantes', .474], ['Daños graves', .248]];
const VISTA = [['Sin vista especial', 1], ['Vista parcial al mar', 1.08], ['Vista completa al mar', 1.18], ['Frente al mar', 1.3]]; // supuesto propio
const num = v => { const x = parseFloat(String(v ?? '').replace(/[^\d.]/g, '')); return isFinite(x) ? x : 0; };
const mx = v => '$' + Math.round(v).toLocaleString('es-MX');
const red = v => { const p = v > 3e6 ? 5e4 : v > 5e5 ? 1e4 : 1e3; return Math.round(v / p) * p; };
const mediana = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

function claseDe(f) {
  const v = Object.keys(MAT).map(k => MAT[k][1][+f[k] || 0][1]);
  return Math.max(0, Math.min(CLASES.length - 1, Math.round(v.reduce((a, b) => a + b, 0) / v.length)));
}
function depre(edad, vida, q) { const x = Math.min(1, edad / vida); return Math.max(.1, (1 - (x + x * x) / 2) * q); } // Ross-Heidecke
function valuar(f) {
  const terr = num(f.terreno), cons = num(f.cons), edad = num(f.edad), esT = f.tipo === 'Terreno';
  const col = COLONIAS.find(c => c.n === f.colonia);
  const base = num(f.manual) || (col ? (f.tipo === 'Casa' && col.casa) || col.m2 : 0);
  if (!base || (esT ? !terr : !cons)) return null;
  const vis = VISTA[+f.vista || 0], comps = (f.comps || []).filter(c => num(c.p) && num(c.m)).map(c => num(c.p) / num(c.m));
  const nC = comps.length, wC = nC >= 6 ? 1 : nC >= 3 ? .6 : 0, rango = nC >= 6 ? .1 : nC >= 3 ? .15 : esT ? .35 : .22;
  const fx = []; let v, ci = 0, cat = null;
  if (esT) {
    let u = base * .35; fx.push(['Suelo: 35% del precio construido de la zona', mx(u) + '/m²']); // supuesto propio
    u *= vis[1]; if (vis[1] !== 1) fx.push([vis[0], '×' + vis[1]]);
    if (wC) u = u * (1 - wC) + mediana(comps) * wC;
    v = u * terr;
  } else {
    ci = claseDe(f); const dep = f.tipo !== 'Casa', k = dep ? 'd' : 'c', q = EDO[+f.edo || 0];
    // supuesto propio: calidad y edad pesan amortiguadas, porque el precio de oferta ya mezcla ambas
    const fq = Math.pow(CLASES[ci][k] / CLASES[3][k], .45), d = depre(edad, 60, q[1]), fd = Math.pow(d / depre(15, 60, .968), .7);
    let u = base * fq * fd * vis[1];
    fx.push(['Oferta en la zona', mx(base) + '/m²'], ['Calidad ' + CLASES[ci].n.toLowerCase(), '×' + fq.toFixed(2)], [`${edad} años, estado ${q[0].toLowerCase()}`, '×' + fd.toFixed(2)]);
    if (vis[1] !== 1) fx.push([vis[0], '×' + vis[1]]);
    if (wC) { u = u * (1 - wC) + mediana(comps) * wC; }
    v = u * cons;
    if (!dep) { const ex = terr - cons / Math.max(1, num(f.niveles) || 1) * 1.6; if (ex > 20) { const t = ex * base * .25; v += t; fx.push([`Terreno extra, ${Math.round(ex)} m²`, '+' + mx(t)]); } } // supuesto propio
    if (f.alberca) { v += 180000; fx.push(['Alberca', '+$180,000']); } // supuesto propio
    if (num(f.autos) && dep) { v += 60000 * num(f.autos); fx.push([`${num(f.autos)} estacionamiento(s)`, '+' + mx(60000 * num(f.autos))]); }
  }
  if (nC) fx.push([`${nC} comparable(s)` + (wC ? '' : ', faltan ' + (3 - nC) + ' para que cuenten'), mx(mediana(comps)) + '/m²']);
  if (col && col.cat) { const con = esT ? 0 : CLASES[ci][f.tipo !== 'Casa' ? 'd' : 'c'] * cons * UMA * depre(edad, 60, EDO[+f.edo || 0][1]); cat = col.cat.map(c => c * UMA * terr + con); }
  return { v: red(v), lo: red(v * (1 - rango)), hi: red(v * (1 + rango)), fx, cat, clase: esT ? null : CLASES[ci].n, nC, rango };
}

const TASAS = [[2.6, 3.69], [3, 4.45], [3.5, 5.40], [4, 6.34], [4.5, 7.29], [5, 8.19], [5.5, 8.90], [6, 9.60], [6.6, 10.45]];
function tasaInf(s) {
  const u = s / (UMA * 30.4); if (u <= 2.6) return 3.69; if (u >= 6.6) return 10.45;
  const i = TASAS.findIndex(t => t[0] >= u), a = TASAS[i - 1], b = TASAS[i]; return a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]);
}
function credito(tipo, sueldo, edad) {
  if (!sueldo || edad < 18 || edad > 64) return null;
  const inf = tipo === 'i', plazo = Math.min(30, 70 - edad), tasa = inf ? tasaInf(sueldo) : 8.25, tope = inf ? 2935002 : 1854000;
  const i = tasa / 1200, k = (1 - Math.pow(1 + i, -plazo * 12)) / i; let pago = sueldo * (inf ? .2986 : .30), monto = pago * k;
  if (monto > tope) { monto = tope; pago = tope / k; }
  return { monto, pago, tasa, plazo, tope, bajo: !inf && monto < 203000 };
}
function edadCurp(c) {
  const m = /^[A-Z]{4}(\d\d)(\d\d)(\d\d)[HMX][A-Z]{5}([A-Z0-9])\d$/.exec(c.trim().toUpperCase()); if (!m) return null;
  const y = (/[A-Z]/.test(m[4]) ? 2000 : 1900) + +m[1], d = new Date(y, +m[2] - 1, +m[3]); if (d.getMonth() !== +m[2] - 1) return null;
  const h = new Date(); let e = h.getFullYear() - y; if (h < new Date(h.getFullYear(), +m[2] - 1, +m[3])) e--; return e;
}
