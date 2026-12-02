// Service Worker v3 com atualização imediata em localhost e cache offline completo (Parte I).
const CACHE_NAME = 'oncomon-cache-v3';

const ARQUIVOS_ESSENCIAIS = [
  './',
  './index.html',
  './style.css',
  './dados.json',
  './textos.json',
  './src/motor.js',
  './src/clinico.js',
  './src/estado.js',
  './src/cena.js',
  './src/ui.js',
  './src/som.js',
  './arte/pixelify-latin.woff2',
  './arte/pixelify-latin-ext.woff2',
  './arte/chakra-400-latin.woff2',
  './arte/chakra-400-latin-ext.woff2',
  './arte/chakra-600-latin.woff2',
  './arte/chakra-600-latin-ext.woff2',
  './arte/logo_oncomon.png',
  './arte/sp_clone_displasica_frente.png',
  './arte/sp_clone_displasica_costas.png',
  './arte/sp_clone_insitu_frente.png',
  './arte/sp_clone_insitu_costas.png',
  './arte/sp_clone_metastatico_frente.png',
  './arte/sp_clone_metastatico_costas.png',
  './arte/sp_chefe_b1.png',
  './arte/sp_chefe_b2.png',
  './arte/sp_chefe_b3.png',
  './arte/sp_chefe_b4.png',
  './arte/sp_chefe_t1.png',
  './arte/sp_chefe_t2.png',
  './arte/sp_chefe_t3.png',
  './arte/sp_chefe_t4.png',
  './arte/bg_b1.png',
  './arte/bg_b2.png',
  './arte/bg_b3.png',
  './arte/bg_b4.png',
  './arte/bg_b4_vasos.png',
  './arte/bg_t1.png',
  './arte/bg_t2.png',
  './arte/bg_t3.png',
  './arte/bg_t4.png',
  './arte/bg_interludio.png',
  './arte/bg_clinico.png',
  './arte/fx_sinal.png',
  './arte/fx_freio.png',
  './arte/fx_apoptose.png',
  './arte/fx_telomerase.png',
  './arte/fx_vasos.png',
  './arte/fx_pdl1.png',
  './arte/fx_warburg.png',
  './arte/fx_plasticidade.png',
  './arte/fx_invasao.png',
  './arte/fx_necrose.png',
  './arte/fx_inimigo_fisico.png',
  './arte/fx_inimigo_nk.png',
  './arte/fx_inimigo_t.png',
  './arte/fx_inimigo_ambiente.png',
  './arte/fx_inimigo_quimio.png',
  './arte/fx_inimigo_radio.png',
  './arte/fx_inimigo_alvo.png',
  './arte/fx_critico.png',
  './arte/icones_golpes.png',
  './arte/icones_hallmarks.png',
  './arte/icones_itens.png',
  './arte/mapa_sprites.png',
  './arte/mapa_tiles.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ARQUIVOS_ESSENCIAIS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(chaves =>
      Promise.all(chaves.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const ehLocal = self.location.hostname === '127.0.0.1' || self.location.hostname === 'localhost';
  if (ehLocal) {
    // Em desenvolvimento local prioriza rede e mantém cópia em cache p/ modo avião
    event.respondWith(
      fetch(event.request)
        .then(resp => {
          if (resp && resp.status === 200) {
            const copia = resp.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, copia));
          }
          return resp;
        })
        .catch(() => caches.match(event.request, { ignoreSearch: true }))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(resp => {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const copia = resp.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copia));
        }
        return resp;
      });
    })
  );
});
