const CACHE_NAME = 'circuito-ar-v2';

const SHELL = [
  '/index.html',
  '/login.html',
  '/ranking.html',
  '/eventos.html',
  '/perfil.html',
  '/assinantes.html',
  '/agenda-assinantes.html',
  '/circuito-assinantes.html',
  '/offline.html',
  '/logo.png',
  '/icon-192.png',
  '/icon-512.png',
  '/manifest.json'
];

// Instala e faz cache do shell (um arquivo com problema não impede a instalação)
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.allSettled(SHELL.map(url => cache.add(url)))
    )
  );
  self.skipWaiting();
});

// Remove caches antigos
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// fetch com tempo limite e uma nova tentativa (redes móveis oscilam)
async function fetchComRetry(request, tentativas = 2, timeoutMs = 12000) {
  let ultimoErro;
  for (let i = 0; i < tentativas; i++) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeoutMs);
      const res = await fetch(request.clone(), { signal: ctrl.signal });
      clearTimeout(t);
      return res;
    } catch (err) {
      ultimoErro = err;
    }
  }
  throw ultimoErro;
}

async function buscarNoCache(request) {
  const url = new URL(request.url);
  let r = await caches.match(request);
  if (r) return r;
  r = await caches.match(request, { ignoreSearch: true });
  if (r) return r;
  if (url.pathname === '/') return caches.match('/index.html');
  return null;
}

// Estratégia: Supabase/fontes → só rede | resto → rede primeiro, cache como fallback
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return; // deixa POST etc. com o navegador

  const url = new URL(req.url);

  // Supabase e fontes externas: só rede
  if (url.hostname.includes('supabase') || url.hostname.includes('googleapis') || url.hostname.includes('gstatic') || url.hostname.includes('jsdelivr')) {
    e.respondWith(fetch(req).catch(() => new Response('', { status: 503 })));
    return;
  }

  // Outros domínios: não interceptar
  if (url.origin !== self.location.origin) return;

  e.respondWith((async () => {
    try {
      const res = await fetchComRetry(req);
      if (res.ok && res.type === 'basic') {
        const clone = res.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(req, clone));
      }
      return res;
    } catch {
      // Em navegação, tenta de novo com um GET simples (sem as particularidades da requisição de navegação)
      if (req.mode === 'navigate') {
        try {
          return await fetch(req.url, { redirect: 'follow', credentials: 'same-origin' });
        } catch {}
      }
      const cached = await buscarNoCache(req);
      if (cached) return cached;
      if (req.mode === 'navigate') {
        // Só mostra "sem conexão" se o aparelho realmente está offline
        if (self.navigator.onLine === false) return caches.match('/offline.html');
        return Response.error();
      }
      return new Response('', { status: 503 });
    }
  })());
});
