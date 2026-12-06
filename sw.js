/* Kerogo Tools AcademIA : mise en cache de la page hébergée (préparé le 28 novembre 2026, publication prévue avec l'envoi du 5 décembre).
 * But : dès la deuxième visite, la page s'ouvre depuis le navigateur, sans attendre GitHub (2,5 s mesurées).
 * Conditions de Katia (28 novembre 2026, 4e message) :
 *  1. la page se recharge toute seule dès qu'une nouvelle version existe : à chaque ouverture (et quand l'onglet revient au premier plan),
 *     la page est redemandée à GitHub ; si son numéro de version (KTA_VERSION) a changé, la page est prévenue et se recharge ;
 *  2. le cache ne garde que la page (index.html), jamais les données des personnes. Il ne touche jamais :
 *     - aux appels à Apps Script (script.google.com) ni à la connexion Google (accounts.google.com) ;
 *     - à Firestore ni à Firebase (googleapis.com, gstatic.com) ;
 *     - à aucun autre fichier, ni à aucun autre site.
 * Retour en arrière : publier sw-retrait.js sous le nom sw.js (il efface le cache, se désinstalle et recharge les onglets ouverts). */
const CACHE = 'kta-page-v2';
const CLE = './index.html';
const version = (texte) => ((String(texte || '').match(/KTA_VERSION = '([^']+)'/) || [])[1]) || '';

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.add(CLE)).catch(() => {})); });   // dès la 1re visite
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((cles) => Promise.all(cles.filter((c) => c.startsWith('kta-page-') && c !== CACHE).map((c) => caches.delete(c))))
    .then(() => self.clients.claim()));
});

/* Redemande la page à GitHub ; si la version a changé, la range et prévient les onglets ouverts */
async function rafraichir(cache) {
  let rep;
  try { rep = await fetch(CLE, { cache: 'no-cache' }); } catch (e) { return null; }
  if (!rep || !rep.ok) return null;
  const garde = await cache.match(CLE), avant = garde ? version(await garde.clone().text()) : '';
  const apres = version(await rep.clone().text());
  await cache.put(CLE, rep.clone());
  if (avant && apres && apres !== avant) {
    const onglets = await self.clients.matchAll({ type: 'window' });
    onglets.forEach((o) => o.postMessage({ type: 'kta-nouvelle-version', version: apres }));
  }
  return rep;
}

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;            // seulement le site de la page
  const racine = new URL('./', self.location).pathname;
  /* Seulement la page de production elle-même : jamais une autre page du site, comme la page d'essai essai/ (4 décembre 2026) */
  const page = url.pathname === racine || url.pathname === racine + 'index.html';
  if (!page) return;                                                                   // aucun autre fichier n'est gardé
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const garde = await cache.match(CLE);
    const frais = rafraichir(cache);
    if (garde) { e.waitUntil(frais); return garde; }
    return (await frais) || new Response('Hors ligne : recharge la page dans un instant.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }));
});

/* L'onglet revient au premier plan : la page demande si une nouvelle version existe */
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'kta-verifier') e.waitUntil(caches.open(CACHE).then(rafraichir));
});
