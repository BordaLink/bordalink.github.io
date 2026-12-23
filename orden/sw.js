// Orden de trabajo BordaLink: funciona sin internet una vez abierta.
const C='bordalink-orden-v28';
const CDN=['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','manifest.json','orden-192.png','orden-512.png']).then(()=>Promise.all(CDN.map(u=>fetch(u,{mode:'no-cors'}).then(r=>c.put(u,r)).catch(()=>{}))))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('bordalink-orden-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=e.request.url;if(e.request.method!=='GET')return;
  const mine=u.startsWith(self.registration.scope),lib=CDN.includes(u)||u.startsWith('https://fonts.googleapis.com/')||u.startsWith('https://fonts.gstatic.com/');
  if(!mine&&!lib)return;
  // Primero internet (para tener siempre la versión nueva); si no hay, lo guardado.
  e.respondWith((mine?fetch(e.request,{cache:'no-cache'}):fetch(e.request)).then(r=>{if(r&&(r.ok||r.type==='opaque')){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(m=>m||caches.match('index.html'))));
});
