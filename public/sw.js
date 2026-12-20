const CACHE_VERSION = 'dev';
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
];

const CACHE_NAME = 'suivi-animaux-' + CACHE_VERSION;
const FONTS_CACHE_NAME = 'suivi-animaux-fonts-v1';

const BYPASS_HOSTS = [
  'firebaseapp.com',
  'firebaseio.com',
  'accounts.google.com',
  'recaptcha.net',
];

function shouldBypassExternal(url) {
  const host = url.hostname;
  if (host === 'fonts.googleapis.com' || host === 'fonts.gstatic.com') {
    return false;
  }
  if (host === 'www.gstatic.com' && url.pathname.startsWith('/recaptcha')) {
    return true;
  }
  if (host === 'googleapis.com' || host.endsWith('.googleapis.com')) {
    return true;
  }
  return BYPASS_HOSTS.some((h) => host === h || host.endsWith('.' + h));
}

function isFontRequest(url) {
  return url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
}

function isCacheableResponse(response) {
  return Boolean(response && (response.ok || response.type === 'opaque'));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
          )
        )
      )
      .then(() => {
        if (!self.registration.active) {
          return self.skipWaiting();
        }
        return undefined;
      })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith('suivi-animaux-') && key !== CACHE_NAME && key !== FONTS_CACHE_NAME
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Polices Google : Stale-While-Revalidate dans un cache dédié
  if (isFontRequest(url)) {
    event.respondWith(
      caches.open(FONTS_CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) => {
          const networkPromise = fetch(request)
            .then((response) => {
              if (isCacheableResponse(response)) {
                cache.put(request, response.clone()).catch(() => undefined);
              }
              return response;
            })
            .catch(() => cached);
          return cached || networkPromise;
        })
      )
    );
    return;
  }

  // Ne jamais intercepter Firebase, Auth, reCAPTCHA ni les origines externes
  if (url.origin !== self.location.origin || shouldBypassExternal(url)) {
    return;
  }

  // Navigation (pages HTML) : Network-First avec repli hors-ligne sur ./index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => {
                cache.put('./index.html', copy).catch(() => undefined);
              })
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() =>
          caches.open(CACHE_NAME).then((cache) =>
            cache
              .match('./index.html', { ignoreSearch: true })
              .then((hit) => hit || cache.match('./', { ignoreSearch: true }))
              .then((hit) => hit || caches.match(request, { ignoreSearch: true }))
          )
        )
    );
    return;
  }

  // Assets buildés (hashés) : Cache-First avec remplissage en arrière-plan
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) => {
          if (cached) return cached;
          return fetch(request).then((response) => {
            if (response && response.ok && response.type === 'basic') {
              cache.put(request, response.clone()).catch(() => undefined);
            }
            return response;
          });
        })
      )
    );
    return;
  }

  // Autres ressources statiques même origine (icônes, manifest) : Stale-While-Revalidate
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(request).then((cached) => {
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              cache.put(request, response.clone()).catch(() => undefined);
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    )
  );
});
