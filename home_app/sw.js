/* Logic Lab Service Worker — Offline-First App Shell + On-Demand Audio Cache */
"use strict";

const ASSET_VERSION = "23";
const APP_CACHE = "logic-lab-app-v" + ASSET_VERSION;
const AUDIO_CACHE = "logic-lab-audio-v1";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./style.css?v=" + ASSET_VERSION,
  "./levels_data.js?v=" + ASSET_VERSION,
  "./audio_manifest.js?v=" + ASSET_VERSION,
  "./engine.js?v=" + ASSET_VERSION,
  "./generators.js?v=" + ASSET_VERSION,
  "./rewards.js?v=" + ASSET_VERSION,
  "./auth.js?v=" + ASSET_VERSION,
  "./examples.js?v=" + ASSET_VERSION,
  "./app.js?v=" + ASSET_VERSION,
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then(function (cache) {
        return cache.addAll(CORE_ASSETS);
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(
          keys.map(function (key) {
            if (key.indexOf("logic-lab-app-") === 0 && key !== APP_CACHE) {
              return caches.delete(key);
            }
            return Promise.resolve(false);
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

function buildRangeResponse(fullResponse, rangeHeader) {
  return fullResponse.clone().arrayBuffer().then(function (buf) {
    const total = buf.byteLength;
    const raw = String(rangeHeader || "").trim();
    const match = /^bytes=(\d*)-(\d*)$/.exec(raw);
    if (!match) {
      return new Response(buf, {
        status: 200,
        headers: {
          "Content-Type": fullResponse.headers.get("Content-Type") || "audio/mpeg",
          "Content-Length": String(total),
          "Accept-Ranges": "bytes",
        },
      });
    }

    let start = match[1] ? parseInt(match[1], 10) : 0;
    let end = match[2] ? parseInt(match[2], 10) : total - 1;
    if (!match[1] && match[2]) {
      const suffix = parseInt(match[2], 10);
      start = Math.max(0, total - suffix);
      end = total - 1;
    }
    if (isNaN(start) || isNaN(end) || start < 0 || start >= total || end < start) {
      return new Response(null, {
        status: 416,
        headers: {
          "Content-Range": "bytes */" + total,
        },
      });
    }
    end = Math.min(end, total - 1);

    const slice = buf.slice(start, end + 1);
    return new Response(slice, {
      status: 206,
      statusText: "Partial Content",
      headers: {
        "Content-Type": fullResponse.headers.get("Content-Type") || "audio/mpeg",
        "Content-Range": "bytes " + start + "-" + end + "/" + total,
        "Content-Length": String(slice.byteLength),
        "Accept-Ranges": "bytes",
      },
    });
  });
}

function handleAudioRequest(request, cleanUrl) {
  const rangeHeader = request.headers.get("Range");
  return caches.open(AUDIO_CACHE).then(function (cache) {
    return cache.match(cleanUrl).then(function (cached) {
      if (cached) {
        return rangeHeader ? buildRangeResponse(cached, rangeHeader) : cached;
      }
      return fetch(cleanUrl).then(function (res) {
        if (res && res.status === 200) {
          cache.put(cleanUrl, res.clone());
          return rangeHeader ? buildRangeResponse(res, rangeHeader) : res;
        }
        return res;
      });
    });
  });
}

self.addEventListener("fetch", function (event) {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf("/api/") === 0) return;
  if (url.pathname === "/ca.crt" || url.pathname === "/sw.js") return;

  // Audio MP3s: separate persistent cache with HTTP Range support for iOS Safari
  if (url.pathname.indexOf("/audio/") === 0 && url.pathname.slice(-4) === ".mp3") {
    const cleanUrl = url.origin + url.pathname;
    event.respondWith(handleAudioRequest(request, cleanUrl));
    return;
  }

  // HTML navigations: network-first with cached app shell fallback
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(function (res) {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(APP_CACHE).then(function (cache) {
              cache.put("./index.html", copy);
            });
          }
          return res;
        })
        .catch(function () {
          return caches.open(APP_CACHE).then(function (cache) {
            return cache.match("./index.html").then(function (hit) {
              return hit || cache.match("./");
            });
          });
        })
    );
    return;
  }

  // Static app shell assets: cache-first with ignoreSearch fallback offline
  event.respondWith(
    caches.open(APP_CACHE).then(function (cache) {
      return cache.match(request).then(function (cached) {
        if (cached) return cached;
        return fetch(request)
          .then(function (res) {
            if (res && res.status === 200 && res.type === "basic") {
              cache.put(request, res.clone());
            }
            return res;
          })
          .catch(function () {
            return cache.match(request, { ignoreSearch: true });
          });
      });
    })
  );
});

self.addEventListener("message", function (event) {
  const data = event.data;
  if (!data || data.type !== "CACHE_AUDIO" || !Array.isArray(data.urls)) return;

  const client = event.source;
  const uniqueUrls = Array.from(
    new Set(
      data.urls
        .filter(function (u) { return typeof u === "string" && u.length > 0; })
        .map(function (u) {
          const parsed = new URL(u, self.location.href);
          return parsed.origin === self.location.origin ? parsed.origin + parsed.pathname : null;
        })
        .filter(Boolean)
    )
  );
  const total = uniqueUrls.length;

  function report(cached, done) {
    if (client && typeof client.postMessage === "function") {
      client.postMessage({
        type: "AUDIO_CACHE_PROGRESS",
        cached: cached,
        total: total,
        done: !!done,
      });
    }
  }

  event.waitUntil(
    caches.open(AUDIO_CACHE).then(function (cache) {
      let cachedCount = 0;
      const missing = [];
      return Promise.all(
        uniqueUrls.map(function (u) {
          return cache.match(u).then(function (hit) {
            if (hit) cachedCount++;
            else missing.push(u);
          });
        })
      ).then(function () {
        report(cachedCount, missing.length === 0);
        if (missing.length === 0) return;

        let index = 0;
        const concurrency = 4;

        function next() {
          if (index >= missing.length) return Promise.resolve();
          const url = missing[index++];
          return fetch(url)
            .then(function (res) {
              if (res && res.status === 200) {
                return cache.put(url, res).then(function () {
                  cachedCount++;
                  if (cachedCount % 8 === 0) report(cachedCount, false);
                });
              }
              return undefined;
            })
            .catch(function () {
              return undefined;
            })
            .then(next);
        }

        const workers = [];
        for (let i = 0; i < Math.min(concurrency, missing.length); i++) {
          workers.push(next());
        }
        return Promise.all(workers).then(function () {
          report(cachedCount, true);
        });
      });
    })
  );
});
