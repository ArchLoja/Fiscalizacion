// Service Worker de la app de Fiscalización (carpeta enviarInfo).
// Solo administra sus propias cachés (prefijo enviar-info-) para no borrar las del portal principal.
const CACHE_NAME = "enviar-info-v30";
const APP_FILES = [
  "./",
  "./index.html",
  "./styles.css",
  "./js/config.js",
  "./js/controlador/consultas.js",
  "./js/controlador/escaner.js",
  "./js/controlador/extraer.js",
  "./js/controlador/navegacion.js",
  "./js/controlador/registro.js",
  "./js/controlador/revision.js",
  "./js/controlador/sesion.js",
  "./js/controlador/visor.js",
  "./js/main.js",
  "./js/modelo/almacen.js",
  "./js/modelo/api.js",
  "./js/modelo/catalogos.js",
  "./js/modelo/consultas.js",
  "./js/modelo/datos.js",
  "./js/modelo/destinos.js",
  "./js/modelo/estado.js",
  "./js/modelo/fechas.js",
  "./js/modelo/informe.js",
  "./js/modelo/nombres.js",
  "./js/modelo/numeros.js",
  "./js/modelo/rango.js",
  "./js/modelo/revision.js",
  "./js/servicios/archivo.js",
  "./js/servicios/imagen.js",
  "./js/servicios/ocr.js",
  "./js/vista/comun.js",
  "./js/vista/consultas.js",
  "./js/vista/extraer.js",
  "./js/vista/marco.js",
  "./js/vista/nuevo.js",
  "./js/vista/registro.js",
  "./js/vista/revision.js",
  "./js/vista/visor.js",
  "./manifest.json",
  "./assets/fiscalizacion-192.png",
  "./assets/fiscalizacion-512.png",
  "./assets/fiscalizacion-apple.png"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key.startsWith("enviar-info-") && key !== CACHE_NAME).map(key => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  // Las llamadas a Google Apps Script nunca pasan por la caché.
  if (url.hostname.includes("google.com") || url.hostname.includes("googleusercontent.com")) return;
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request).then(response => {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
      return response;
    }).catch(() => caches.match(request).then(cached => cached || caches.match("./index.html")))
  );
});
