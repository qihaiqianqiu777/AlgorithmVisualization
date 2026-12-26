/**
 * 极简离线缓存 Service Worker（Network-first + 离线回退缓存）。
 * 首次在线访问后，断网也能正常打开编辑器、解释 C++ 并查看所有内置算法。
 */

const CACHE_NAME = "algviz-offline-v4";
const PRECACHE = [
    "./",
    "./index.html",
    "./styles.css",
    "./favicon.svg",
    "./manifest.webmanifest",
    "./vendor/editor.js",
    "./vendor/fluxa-webcp.js",
    "./src/main.js",
    "./src/live-worker.js",
    "./src/gif-worker.js",
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(PRECACHE))
            .then(() => self.skipWaiting())
            .catch(() => {}),
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener("fetch", (event) => {
    if (event.request.method !== "GET") return;
    const url = new URL(event.request.url);
    if (url.origin !== self.location.origin) return;
    event.respondWith(
        fetch(event.request)
            .then((response) => {
                if (response && response.status === 200) {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
                }
                return response;
            })
            .catch(() => caches.match(event.request)),
    );
});
