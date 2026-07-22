/* Wildcard Rummy service worker — offline-first cache. */
var CACHE = "wildcard-rummy-v1";
var ASSETS = ["./", "./index.html", "./manifest.json"];

self.addEventListener("install", function(e){
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then(function(c){ return c.addAll(ASSETS); }).catch(function(){})
  );
});

self.addEventListener("activate", function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(k){
        if(k !== CACHE) return caches.delete(k);
      }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function(e){
  if(e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request).then(function(hit){
      if(hit) return hit;
      return fetch(e.request).then(function(res){
        // cache same-origin successful responses for next time
        try{
          if(res && res.status === 200 && res.type === "basic"){
            var clone = res.clone();
            caches.open(CACHE).then(function(c){ c.put(e.request, clone); });
          }
        }catch(err){}
        return res;
      }).catch(function(){ return caches.match("./index.html"); });
    })
  );
});
