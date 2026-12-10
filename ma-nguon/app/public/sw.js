const CACHE = 'cdguard-field-v37-mobile-measurement';
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const response = await fetch('/', {cache:'no-cache'});
    if (!response.ok) throw new Error('App unavailable');
    const html = await response.clone().text();
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"\s]+)"/g)].map(match => match[1]);
    await cache.put('/', response);
    await cache.addAll([...new Set(['/manifest.json', '/caguard-logo.png', ...assets])]);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('cdguard-field-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  // Let the browser stream byte ranges; Cache Storage cannot store a 206 response.
  if (request.headers.has('range')) return;
  if (url.pathname.endsWith('.cjs') || url.pathname.endsWith('.map')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    if (cached && url.pathname.startsWith('/assets/')) return cached;
    try {
      const response = await fetch(request, request.mode === 'navigate' ? {cache:'no-cache'} : undefined);
      // A SPA fallback must not poison the module cache with HTML under a .js URL.
      if (url.pathname.startsWith('/assets/') && response.status === 200
        && /text\/html/i.test(response.headers.get('content-type') || '')) {
        return new Response('Mã ứng dụng đã thay đổi. Hãy tải lại app.', {status:503,headers:{'content-type':'text/plain','cache-control':'no-store'}});
      }
      if (response.status === 200 && response.type === 'basic') {
        // A full cache must not turn a successful online request into a broken page.
        try {await cache.put(request, response.clone());
          if(request.mode === 'navigate' && url.pathname === '/') await cache.put('/', response.clone());
        } catch {}
      }
      return response;
    } catch {
      return cached || (request.mode === 'navigate' ? await cache.match('/') : null) || new Response('Nội dung này chưa được tải để xem ngoại tuyến.', { status: 503 });
    }
  })());
});

// Native Web Push delivery; no polling or permission prompts in the service worker.
self.addEventListener('push', event => {
  let payload; try { payload=event.data?.json(); } catch { return; }
  const notification=payload?.notification || payload?.data;
  if(!notification || typeof notification.title!=='string' || typeof notification.body!=='string') return;
  event.waitUntil(self.registration.showNotification(notification.title,{body:notification.body,tag:'cdguard-garden-alert',data:{url:self.location.origin+'/?f2=alerts'}}));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const client=windows.find(w=>new URL(w.url).origin===self.location.origin);
    if(client){await client.focus();client.postMessage({type:'OPEN_F2_ALERTS'});}
    else await self.clients.openWindow(self.location.origin+'/?f2=alerts');
  })());
});

