/* Cache only this game's entry and versioned artwork. The game also runs without this worker. */
'use strict';
const home=self.registration.scope;
const cacheName='moyu-holiday:'+new URL(home).pathname;
async function updatePage(cache,request){
  const response=await fetch(request);
  if(response.ok&&!response.redirected&&response.headers.get('Content-Type')?.includes('text/html')){
    const copy=await response.clone().text();
    if(copy.includes('window.HOLIDAY_BUILD="'))await cache.put(home,response.clone());
  }
  return response;
}
self.addEventListener('install',event=>{
  // The first visit usually already has this URL in the browser HTTP cache.
  event.waitUntil(caches.open(cacheName).then(c=>updatePage(c,home)).catch(()=>{}).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||!request.url.startsWith(home))return;
  const part=request.url.slice(home.length);
  if(request.mode==='navigate'&&(part===''||part==='index.html')){
    // Revalidate in the background, so a slow or unavailable host never holds up a return visit.
    const cached=caches.open(cacheName).then(cache=>cache.match(home)).catch(()=>null);
    const refresh=caches.open(cacheName).then(cache=>updatePage(cache,new Request(home,{cache:'no-cache'})));
    event.waitUntil(refresh.catch(()=>{}));
    event.respondWith(cached.then(hit=>hit||refresh.catch(()=>fetch(request))));
  }else if(/^assets\/(?:hd-[a-z0-9]+\.js|(?:bay|sunset|moon)(?:-tall)?\.webp|holiday\.woff2)\?v=[a-f0-9]{16}$/.test(part)){
    // Keep one revision per asset. An old tab can never receive another revision by mistake.
    const response=(async()=>{
      const cache=await caches.open(cacheName).catch(()=>null);
      const hit=await cache?.match(request).catch(()=>null);
      if(hit)return hit;
      const result=await fetch(request);
      if(cache&&result.ok&&!result.redirected){
        const copy=result.clone();
        await cache.put(request,copy).then(async()=>{
          const prior=await cache.keys(request,{ignoreSearch:true});
          await Promise.all(prior.filter(key=>key.url!==request.url).map(key=>cache.delete(key)));
        }).catch(()=>{});
      }
      return result;
    })();
    event.respondWith(response);
  }
});
