const C='jdj-v1';const OK=p=>p==='/'||p==='/en/'||p.startsWith('/blog/')||p.startsWith('/en/blog/');
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['/','/en/'])).catch(()=>{}));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('jdj-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||r.mode!=='navigate')return;const u=new URL(r.url);if(u.origin!==location.origin||!OK(u.pathname))return;
e.respondWith(fetch(r).then(res=>{if(res.ok){const cl=res.clone();caches.open(C).then(c=>c.put(u.pathname,cl))}return res}).catch(()=>caches.match(u.pathname).then(m=>m||caches.match(u.pathname.startsWith('/en/')?'/en/':'/'))))});
