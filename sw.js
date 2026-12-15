const C='bordalink-v11';
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','manifest.json','icon-192.png','icon-512.png','icon-maskable-512.png'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C&&k!=='bordaconnect-compartido').map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  // BordaConnect: un DST compartido desde WhatsApp/Archivos llega aqui (share_target)
  if(e.request.method==='POST'&&new URL(e.request.url).pathname.endsWith('/bordaconnect/compartir')){
    e.respondWith((async()=>{
      try{const fd=await e.request.formData(),f=fd.get('dst');
        if(f){const c=await caches.open('bordaconnect-compartido');
          await c.put('compartido',new Response(f,{headers:{'x-nombre':encodeURIComponent(f.name||'Diseno.DST')}}))}}catch(x){}
      return Response.redirect(new URL('bordaconnect/?compartido=1',self.registration.scope).href,303)})());
    return;
  }
  // Solo archivos de la propia app; la nube (Supabase) y Gemini nunca se guardan en caché
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.location.origin))return;
  e.respondWith(fetch(e.request).then(r=>{const k=r.clone();caches.open(C).then(c=>c.put(e.request,k));return r}).catch(()=>caches.match(e.request)));
});

// Avisos del asistente aunque el celular esté bloqueado (los manda la función "avisos" de Supabase)
self.addEventListener('push',e=>{
  let d={};try{d=e.data?e.data.json():{}}catch(x){d={body:e.data&&e.data.text()}}
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{
    // Si el asistente está abierto en pantalla, él mismo lo dice en voz alta
    if(cs.some(c=>c.visibilityState==='visible'&&c.url.includes('/asistente/'))&&d.tag!=='prueba')return;
    return self.registration.showNotification(d.title||'Asistente',{body:d.body||'',icon:'asistente/asistente-192.png',badge:'asistente/asistente-192.png',tag:d.tag||undefined,renotify:true,vibrate:[200,100,200],data:{url:d.url||'./asistente/'}});
  }));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();const url=new URL((e.notification.data&&e.notification.data.url)||'./asistente/',self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{const c=cs.find(c=>c.url.startsWith(url));return c?c.focus():self.clients.openWindow(url)}));
});
