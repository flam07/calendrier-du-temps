/*
 * sw.js : service worker de la version en ligne (appli web installable).
 * Stratégie « réseau d'abord » : la dernière version publiée est toujours chargée quand
 * il y a du réseau ; sans réseau, la dernière copie reçue est utilisée.
 * Ne touche jamais aux données (elles restent dans localStorage).
 * Non utilisé dans l'APK Cordova ni en ouverture directe du fichier sur PC.
 */
var CACHE = 'calendrier-du-temps-v1';
var FICHIERS = [
    './',
    'index.html',
    'manifest.webmanifest',
    'css/style.css',
    'js/model.js',
    'js/storage.js',
    'js/stats.js',
    'js/grid.js',
    'js/io.js',
    'js/app.js',
    'icones/icone-192.png',
    'icones/icone-512.png'
];

self.addEventListener('install', function (e) {
    e.waitUntil(
        caches.open(CACHE)
            .then(function (c) { return c.addAll(FICHIERS); })
            .then(function () { return self.skipWaiting(); })
    );
});

self.addEventListener('activate', function (e) {
    e.waitUntil(
        caches.keys().then(function (noms) {
            return Promise.all(noms.filter(function (n) { return n !== CACHE; })
                .map(function (n) { return caches.delete(n); }));
        }).then(function () { return self.clients.claim(); })
    );
});

self.addEventListener('fetch', function (e) {
    var req = e.request;
    if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
    e.respondWith(
        fetch(req).then(function (rep) {
            if (rep.ok) {
                var copie = rep.clone();
                caches.open(CACHE).then(function (c) { c.put(req, copie); });
            }
            return rep;
        }).catch(function () {
            return caches.match(req).then(function (r) { return r || caches.match('index.html'); });
        })
    );
});
