/* Computer Architecture — always-fresh app, offline shell as the fallback.
   index.html is NETWORK-FIRST: the network wins and the cache is only used
   when there is no connection, so a new publish shows on the next open.
   The old worker kept a stale copy for up to the HTTP cache window and could
   serve an older build long after a publish. */
var BUILD = "2027-01-01.2050";
var CACHE = "arch-" + BUILD;
var DOC = "/architecture/index.html";
var SHELL = [
  "/architecture/",
  "/architecture/manifest.webmanifest",
  "/architecture/icon-192.png",
  "/architecture/icon-512.png",
  "/architecture/icon-maskable-512.png"
];

/* bypass the HTTP cache: a publish must be visible on the next open */
function fresh(url) {
  return fetch(new Request(url, { cache: "reload", credentials: "same-origin" }));
}

function offlinePage() {
  return new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Computer Architecture</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;' +
    'background:#070b13;color:#f5c451;font:600 15px system-ui,sans-serif;text-align:center;padding:24px">' +
    '<div><div style="font-size:34px;margin-bottom:10px">&#9889;</div>' +
    'No connection right now.<br><span style="opacity:.7;font-weight:400">Reconnect and open it again.</span></div>',
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

self.addEventListener("install", function (e) {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(SHELL.map(function (u) {
        return c.add(new Request(u, { cache: "reload" })).catch(function () {});
      }));
    })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("message", function (e) {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;

  var isDoc = req.mode === "navigate" ||
              url.pathname === "/architecture/" ||
              url.pathname === "/architecture/index.html";

  if (isDoc) {
    e.respondWith(
      fresh(req.url).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(DOC, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(DOC, { ignoreSearch: true }).then(function (r) {
          if (r) return r;
          return caches.match("/architecture/", { ignoreSearch: true });
        }).then(function (r) { return r || offlinePage(); });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(function (hit) {
      var net = fresh(req.url).then(function (res) {
        if (res && res.status === 200 && res.type === "basic") {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit || new Response("", { status: 504 }); });
      return hit || net;
    })
  );
});
