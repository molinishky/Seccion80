// Sección 80: siempre trae lo más nuevo de internet (red primero) y, sin señal, usa la copia guardada en el teléfono.
// Se guarda: la página, meta.json, la cuenta cifrada y los archivos cifrados del trabajador (d/…) y las imágenes.
// Con señal lenta (datos móviles) no se espera de más: si internet tarda, se usa la copia guardada y se renueva por detrás.
// Los datos siguen cifrados con el IBM y PIN de cada quien; nadie más los puede abrir.
// Sin internet funcionan la app y los juegos: al instalarse guarda de una vez todas las imágenes de la app y de los juegos,
// las leyes, el tabulador, la letra y la librería de PDF (la lista la escribe armar.py; solo baja lo que no tenga ya).
const CACHE = 's80-v3';
const PRECACHE = ["an_poster.webp", "an_poster_hd.webp", "asist_dinero_cabeza.webp", "asist_dinero_cuerpo.webp", "asist_explica_cabeza.webp", "asist_explica_cuerpo.webp", "asist_lamenta_cabeza.webp", "asist_lamenta_cuerpo.webp", "asist_ok_cabeza.webp", "asist_ok_cuerpo.webp", "asist_piensa_cabeza.webp", "asist_piensa_cuerpo.webp", "asist_relaja_cabeza.webp", "asist_relaja_cuerpo.webp", "asist_saluda_cabeza.webp", "asist_saluda_cuerpo.webp", "asist_senala_cabeza.webp", "asist_senala_cuerpo.webp", "ba_card.webp", "ba_fondo.webp", "billar_escudo.webp", "billar_logo.webp", "billar_memorial.webp", "cm_globos.webp", "dm_card.webp", "dm_el.webp", "dm_ella.webp", "dm_fondo.webp", "es_arboles.webp", "es_cerro.webp", "es_nubes.webp", "escudo.png", "gu_card.webp", "gu_virgen.webp", "halloween.webp", "hw_banner.webp", "hw_fondo.webp", "icono-180.png", "icono-192.png", "icono-512.png", "jg_billar.webp", "jg_estiba.webp", "jg_rintin.webp", "jg_sudoku.webp", "libros.json", "manifest.webmanifest", "nm_escudo.webp", "nm_fondo_claro.webp", "nm_fondo_oscuro.webp", "nv_card.webp", "nv_escudo_pulso.webp", "nv_guirnalda.webp", "nv_guirnalda_esc_hd.webp", "nv_guirnalda_esc_md.webp", "nv_poster.jpg", "nv_regalo1.webp", "nv_regalo2.webp", "nv_regalo3.webp", "plantilla_prestamo.pdf", "rb_logo.webp", "re_card.webp", "re_fondo.webp", "retrato.png", "rv_card.webp", "rv_fondo.webp", "rv_splash.webp", "sb_barril.webp", "sb_bomba.webp", "sb_cohete_h.webp", "sb_cohete_v.webp", "sb_corazon.webp", "sb_diamante.webp", "sb_estrella.webp", "sb_estrella_m.webp", "sb_flor.webp", "sb_jardin.webp", "sb_logo.webp", "sb_pay3_aplaude.webp", "sb_pay3_cae.webp", "sb_pay3_espera.webp", "sb_pay3_inicio.webp", "sb_pay3_reloj.webp", "sb_pay_baila.webp", "sb_pay_presenta.webp", "sb_pay_sentado.webp", "sb_pay_v.webp", "sb_payaso.webp", "sb_rayo.webp", "sb_reglas.webp", "sb_sol.webp", "sb_trebol.webp", "tabulador.json", "three.min.js", "billar.js", "juegos3d.js", "f_baloo2.woff2", "f_lilitaone.woff2", "f_russoone.woff2", "bola8_musica.mp3", "rintin_musica.mp3", "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap", "https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"]; // armar.py · 15fb47c60e
const EXTERNOS = /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com)\//;
self.addEventListener('install', e => {
  self.skipWaiting();
  // la primera vez la página se abrió antes de que esto existiera: se guarda de una vez
  e.waitUntil(caches.open(CACHE).then(async c => {
    const base = new URL(self.registration.scope).pathname;
    await Promise.all([['./', './'], ['meta.json', base + 'meta.json']]
      .map(([u, k]) => fetch(u, { cache: 'no-store' }).then(r => r.ok && c.put(k, r)).catch(() => {})));
    // imágenes, leyes y juegos para usar sin internet: solo lo que falte (no gasta datos de nuevo)
    for (const f of PRECACHE) {
      const k = /^https?:/.test(f) ? f : base + f;
      if (await c.match(k)) continue;
      try { const r = await fetch(f, { mode: /^https?:/.test(f) ? 'cors' : 'same-origin' }); if (r.ok) await c.put(k, r); } catch (err) {}
    }
  }));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
const copia = (r, desde) => {
  const h = new Headers(r.headers); h.set('X-S80-Copia', desde || '1');
  return r.blob().then(b => new Response(b, { status: r.status, statusText: r.statusText, headers: h }));
};
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (EXTERNOS.test(req.url)) {   // letra y librería de PDF: la copia guardada al instante (no cambian)
    e.respondWith(caches.open(CACHE).then(async c => (await c.match(req.url)) || fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req.url, r.clone()); return r; }).catch(() => Response.error())));
    return;
  }
  if (url.origin !== location.origin) return;
  if (/\/(panel|esquelas|declaracion|privacidad)\//.test(url.pathname)) return;                       // el panel de administración no se guarda aquí
  const esPagina = req.mode === 'navigate' || url.pathname.endsWith('/index.html');
  const esDato = /\/(version|datos|meta)\.json$/.test(url.pathname) || /\/d\/[^/]+\/[0-9a-f]+\.(bin|json)$/.test(url.pathname) || /\/(billar|juegos3d|three\.min)\.js$/.test(url.pathname);   // juego de billar: lo más nuevo y, sin señal, la copia
  const esImagen = /\.(webp|png|jpe?g|svg|woff2?|ico|pdf|webmanifest)$/i.test(url.pathname) || /\/(libros|tabulador)\.json$/.test(url.pathname);
  if (esPagina || esDato) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE), clave = esPagina ? './' : url.pathname;   // sin ?v=…: una copia por archivo
      const red = fetch(req, { cache: 'no-store' }).then(r => { if (r.ok) e.waitUntil(c.put(clave, r.clone())); return r; });
      const g = await c.match(clave);
      if (!g) { try { return await red; } catch (err) { return Response.error(); } }
      // hay copia: se espera a internet unos segundos; si tarda (señal lenta) va la copia y la nueva se guarda al llegar
      const lento = new Promise(res => setTimeout(() => res('lento'), esPagina ? 4000 : 7000));
      const r = await Promise.race([red.catch(() => 'sinred'), lento]);
      if (r === 'sinred') return copia(g);
      if (r === 'lento') { e.waitUntil(red.catch(() => {})); return copia(g, 'lenta'); }
      return r;
    })());
  } else if (/\.mp3$/i.test(url.pathname)) {
    // música de los juegos: de la copia guardada (funciona sin internet); el iPhone pide la canción por partes (Range)
    e.respondWith((async () => {
      const c = await caches.open(CACHE); let g = await c.match(url.pathname);
      if (!g) { try { const r = await fetch(url.pathname); if (r.ok) { await c.put(url.pathname, r.clone()); g = r; } else return r; } catch (err) { return Response.error(); } }
      const rango = req.headers.get('range'), datos = await g.clone().arrayBuffer(), n = datos.byteLength;
      if (!rango) return new Response(datos, { status: 200, headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(n), 'Accept-Ranges': 'bytes' } });
      const m = /bytes=(\d*)-(\d*)/.exec(rango) || [], ini = m[1] ? +m[1] : 0, fin = m[2] ? Math.min(+m[2], n - 1) : n - 1;
      return new Response(datos.slice(ini, fin + 1), { status: 206, headers: { 'Content-Type': 'audio/mpeg', 'Content-Range': `bytes ${ini}-${fin}/${n}`, 'Content-Length': String(fin - ini + 1), 'Accept-Ranges': 'bytes' } });
    })());
  } else if (esImagen) {
    // imágenes: la copia guardada al instante y se renueva por detrás
    e.respondWith((async () => {
      const c = await caches.open(CACHE), g = await c.match(url.pathname);
      const red = fetch(req).then(r => { if (r.ok) c.put(url.pathname, r.clone()); return r; }).catch(() => null);
      return g || (await red) || Response.error();
    })());
  }
});

// Avisos en el teléfono: GitHub los manda al publicar (nómina nueva, fondo, préstamos o aviso del sobre). Nunca llevan cantidades.
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (err) { d = { texto: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Sección 80', {
    body: d.texto || 'Hay algo nuevo en tu app.', icon: 'icono-192.png', badge: 'icono-192.png', tag: d.tag || 's80', renotify: true, data: { abrir: d.abrir || '' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const abrir = (e.notification.data && e.notification.data.abrir) || '', destino = new URL('./' + abrir, self.registration.scope).href;
  e.waitUntil((async () => {
    const ws = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of ws) { if ('focus' in w) { if (abrir) try { w.postMessage({ s80: 'abrir', abrir }); } catch (err) {} return w.focus(); } }   // la app ya abierta: solo se enfoca
    return self.clients.openWindow(destino);
  })());
});
