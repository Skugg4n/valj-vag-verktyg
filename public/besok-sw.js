/* Makes the visit centre (/besok) open without a network. Registered with the
   scope /besok only, so the rest of the tool is never touched.

   /besok-files.json (written by the build) names the version, its page and
   every file it needs. With a network the newest version is fetched as a whole
   before it is shown. Otherwise the last complete version on this computer is
   used. Versions are never mixed. */
var PREFIX = 'besok-files-';
var META = 'besok-meta';
var LIST_WAIT = 3000;
var DOWNLOAD_WAIT = 10000;

function waitMax(promise, ms) {
  return Promise.race([promise, new Promise(function (_, no) {
    setTimeout(function () { no(new Error('timeout')); }, ms);
  })]);
}

async function readCurrent() {
  var hit = await (await caches.open(META)).match('/current');
  return hit ? hit.json() : null;
}

async function fetchList() {
  var res = await fetch('/besok-files.json', { cache: 'no-store' });
  var list = await res.json();
  if (!list.version || !list.html || !Array.isArray(list.files)) throw new Error('bad list');
  return list;
}

async function download(list) {
  var current = await readCurrent();
  if (current && current.version === list.version) return;
  var cache = await caches.open(PREFIX + list.version);
  await Promise.all(list.files.map(async function (file) {
    var res = await caches.match(file, { ignoreVary: true });
    if (!res) {
      res = await fetch(file, { cache: 'reload' });
      // A missing file is answered with the start page, not with an error.
      if (!res.ok || /text\/html/.test(res.headers.get('content-type') || '')) throw new Error('missing ' + file);
    }
    await cache.put(file, res);
  }));
  await (await caches.open(META)).put('/current', new Response(JSON.stringify({
    version: list.version, html: list.html, previous: current ? current.version : '',
  })));
  // Keep the version before this one: another tab may still be using it.
  var keep = [PREFIX + list.version, current ? PREFIX + current.version : ''];
  var names = await caches.keys();
  await Promise.all(names.filter(function (n) {
    return n.indexOf(PREFIX) === 0 && keep.indexOf(n) < 0;
  }).map(function (n) { return caches.delete(n); }));
}

async function openPage(event) {
  var current = await readCurrent();
  if (!current) return fetch(event.request);
  try {
    var list = await waitMax(fetchList(), LIST_WAIT);
    if (list.version !== current.version) {
      var job = download(list);
      // Too slow to wait for: it goes on in the background, for next time.
      event.waitUntil(job.catch(function () {}));
      await waitMax(job, DOWNLOAD_WAIT);
      current = await readCurrent();
    }
  } catch { /* no network, or a poor one: use what is here */ }
  return new Response(current.html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

self.addEventListener('install', function (event) {
  self.skipWaiting();
  event.waitUntil(fetchList().then(download));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  var url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    if (/^\/besok\/?$/.test(url.pathname)) event.respondWith(openPage(event));
    return;
  }
  if (url.pathname.indexOf('/assets/') === 0) {
    event.respondWith(caches.match(url.pathname, { ignoreVary: true }).then(function (hit) {
      return hit || fetch(req);
    }));
  }
});
