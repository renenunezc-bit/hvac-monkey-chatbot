/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
declare const self: ServiceWorkerGlobalScope
self.skipWaiting(); clientsClaim(); cleanupOutdatedCaches(); precacheAndRoute(self.__WB_MANIFEST)
const shell = createHandlerBoundToURL('index.html')
const TILES = 'tiles-v1'
self.addEventListener('fetch', (e: FetchEvent) => {
  const u = new URL(e.request.url)
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => shell({ request: e.request, url: u, event: e } as any)))
  // keep recently viewed satellite tiles for use in the field without signal
  else if (u.hostname === 'server.arcgisonline.com') e.respondWith((async () => {
    const c = await caches.open(TILES), hit = await c.match(e.request); if (hit) return hit
    const r = await fetch(e.request); if (r.ok) { await c.put(e.request, r.clone()); const k = await c.keys(); if (k.length > 400) await c.delete(k[0]) } return r
  })())
})
self.addEventListener('push', (e: PushEvent) => {
  const d = e.data?.json() ?? {}
  e.waitUntil(self.registration.showNotification(d.title ?? 'TurfIQ', { body: d.body, tag: d.tag, icon: 'icon-192.png', badge: 'icon-192.png', data: { url: d.url ?? './' } }))
})
self.addEventListener('notificationclick', (e: NotificationEvent) => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((c) => (c[0] ? c[0].focus() : self.clients.openWindow(e.notification.data?.url ?? './'))))
})
