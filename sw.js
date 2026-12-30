/* Faz o site abrir sem internet e mostra os arquivos privados guardados no Supabase. */
const SITE = 'miwahub-site-2', FILES = 'miwahub-arquivos';
const BASE = ['./', 'index.html', 'manifest.webmanifest', 'icone-app-180.png', 'icone-app-192.png', 'icone-app-512.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(SITE).then(c => c.addAll(BASE.map(u => new Request(u, { cache: 'reload' })))));
});
self.addEventListener('activate', e => e.waitUntil(caches.delete('miwahub-site').then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url), root = new URL('./', self.location).pathname;
  if (req.method !== 'GET') return;
  if (url.origin === location.origin && url.pathname.startsWith(root + 'arquivo/')) {
    e.respondWith(privateFile(req, url.pathname.slice((root + 'arquivo/').length)));
  } else if (url.origin === location.origin && url.pathname.startsWith(root)) {
    e.respondWith(newestFirst(req));
  } else if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(savedFirst(req));
  }
});

async function newestFirst(req) {
  const box = await caches.open(SITE);
  const net = fetch(req.mode === 'navigate' ? req : new Request(req, { cache: 'no-cache' })).then(res => { if (res.ok) box.put(req, res.clone()); return res; });
  const saved = await box.match(req, { ignoreSearch: true });
  if (!saved) return net;
  return Promise.race([net.catch(() => saved), new Promise(ok => setTimeout(() => ok(saved), 4000))]);
}
async function savedFirst(req) {
  const box = await caches.open(SITE), saved = await box.match(req);
  if (saved) return saved;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') box.put(req, res.clone());
  return res;
}
async function privateFile(req, path) {
  const box = await caches.open(FILES), id = 'arquivo/' + path;
  const stream = req.headers.has('range') || req.destination === 'video';
  const saved = !stream && await box.match(id);
  if (saved) return saved;
  const access = await (await caches.open('miwahub-acesso')).match('acesso');
  if (!access) return new Response('', { status: 401 });
  const { url, key, token } = await access.json();
  const headers = { apikey: key, Authorization: 'Bearer ' + token };
  if (stream) {
    const res = await fetch(`${url}/storage/v1/object/sign/miwahub/${path}`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{"expiresIn":3600}' });
    if (!res.ok) return new Response('', { status: res.status });
    return Response.redirect(url + '/storage/v1' + (await res.json()).signedURL, 302);
  }
  const res = await fetch(`${url}/storage/v1/object/authenticated/miwahub/${path}`, { headers });
  if (res.ok) box.put(id, res.clone());
  return res;
}
