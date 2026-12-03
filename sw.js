// Service Worker v6 com atualização imediata em localhost e cache offline completo (Parte I).
const CACHE_NAME = 'oncomon-cache-v6';

const ARQUIVOS_ESSENCIAIS = [
  './',
  './index.html',
  './style.css',
  './dados.json',
  './textos.json',
  './src/motor.js',
  './src/clinico.js',
  './src/encontros.js',
  './src/narracao.js',
  './src/arvore.js',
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
  './arte/bg_b1.png',
  './arte/bg_b2.png',
  './arte/bg_b3.png',
  './arte/bg_b4.png',
  './arte/bg_b4_vasos.png',
  './arte/bg_b5.png',
  './arte/bg_b6.png',
  './arte/bg_clinico.png',
  './arte/bg_fibras.png',
  './arte/bg_vaso.png',
  './arte/fx_apoptose.png',
  './arte/fx_critico.png',
  './arte/fx_freio.png',
  './arte/fx_inimigo_alvo.png',
  './arte/fx_inimigo_ambiente.png',
  './arte/fx_inimigo_fisico.png',
  './arte/fx_inimigo_nk.png',
  './arte/fx_inimigo_quimio.png',
  './arte/fx_inimigo_radio.png',
  './arte/fx_inimigo_t.png',
  './arte/fx_invasao.png',
  './arte/fx_necrose.png',
  './arte/fx_pdl1.png',
  './arte/fx_plasticidade.png',
  './arte/fx_sinal.png',
  './arte/fx_telomerase.png',
  './arte/fx_vasos.png',
  './arte/fx_warburg.png',
  './arte/icones_golpes.png',
  './arte/icones_hallmarks.png',
  './arte/icones_itens.png',
  './arte/inter_1.png',
  './arte/inter_2.png',
  './arte/inter_3.png',
  './arte/inter_4.png',
  './arte/logo_oncomon.png',
  './arte/mapa_sprites.png',
  './arte/mapa_tiles.png',
  './arte/ret_bento.png',
  './arte/ret_cida.png',
  './arte/ret_iris.png',
  './arte/ret_lin.png',
  './arte/ret_rosa.png',
  './arte/ret_teo.png',
  './arte/sp_apoptose_clone.png',
  './arte/sp_chefe_b1.png',
  './arte/sp_chefe_b2.png',
  './arte/sp_chefe_b3.png',
  './arte/sp_chefe_b4.png',
  './arte/sp_chefe_b5.png',
  './arte/sp_chefe_b6.png',
  './arte/sp_chefe_t1.png',
  './arte/sp_chefe_t2.png',
  './arte/sp_chefe_t3.png',
  './arte/sp_chefe_t4.png',
  './arte/sp_clone_colon_costas.png',
  './arte/sp_clone_colon_frente.png',
  './arte/sp_clone_displasica_costas.png',
  './arte/sp_clone_displasica_frente.png',
  './arte/sp_clone_glia_costas.png',
  './arte/sp_clone_glia_frente.png',
  './arte/sp_clone_insitu_costas.png',
  './arte/sp_clone_insitu_frente.png',
  './arte/sp_clone_mama_costas.png',
  './arte/sp_clone_mama_frente.png',
  './arte/sp_clone_metastatico_costas.png',
  './arte/sp_clone_metastatico_frente.png',
  './arte/sp_clone_pele_costas.png',
  './arte/sp_clone_pele_frente.png',
  './arte/sp_clone_pulmao_costas.png',
  './arte/sp_clone_pulmao_frente.png',
  './arte/sp_evolucao_insitu.png',
  './arte/sp_evolucao_metastatico.png',
  './arte/sp_macrofago_m1.png',
  './arte/sp_macrofago_tam.png',
  './arte/sp_morte_b1.png',
  './arte/sp_morte_b2.png',
  './arte/sp_morte_b3.png',
  './arte/sp_morte_b4.png',
  './arte/sp_morte_b5.png',
  './arte/sp_morte_b6.png',
  './arte/sp_parp.png',
  './arte/vin_anoikis.png',
  './arte/vin_cart.png',
  './arte/vin_cd47.png',
  './arte/vin_ctdna.png',
  './arte/vin_displasia.png',
  './arte/vin_dsb.png',
  './arte/vin_equipe.png',
  './arte/vin_fuso.png',
  './arte/vin_hipoxia.png',
  './arte/vin_insitu.png',
  './arte/vin_invasao.png',
  './arte/vin_nicho.png',
  './arte/vin_nk.png',
  './arte/vin_normal.png',
  './arte/vin_pdl1.png',
  './arte/vin_persister.png',
  './arte/vin_vasos.png'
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
