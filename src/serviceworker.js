const SPLASH_CACHE = 'jf-splash-v1';
const SPLASH_KEY = '/web/__splash_prefix__';
const SPLASH_MARKER = '<!--SPLASH_END-->';

const OFFLINE_OVERLAY_HTML = '<div style="position:fixed;inset:0;z-index:100000;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#101010;color:#fff;font-family:sans-serif;text-align:center;padding:24px;">'
    + '<p style="font-size:1.1rem;margin:0 0 16px;">Can&#39;t reach the server</p>'
    + '<button type="button" onclick="location.reload()" style="padding:10px 24px;font-size:1rem;border:none;border-radius:6px;background:#00a4dc;color:#fff;cursor:pointer;">Retry</button>'
    + '</div></body></html>';

function getApiClient(serverId) {
    return Promise.resolve(window.connectionManager.getApiClient(serverId));
}

function executeAction(action, data, serverId) {
    return getApiClient(serverId).then(function (apiClient) {
        switch (action) {
            case 'cancel-install':
                return apiClient.cancelPackageInstallation(data.id);
            case 'restart':
                return apiClient.restartServer();
            default:
                clients.openWindow('/');
                return Promise.resolve();
        }
    });
}

async function getSavedSplash() {
    try {
        /* eslint-disable-next-line compat/compat -- wrapped in try/catch */
        const cache = await caches.open(SPLASH_CACHE);
        const match = await cache.match(SPLASH_KEY);
        return match ? await match.text() : null;
    } catch {
        return null;
    }
}

async function saveSplash(prefix) {
    try {
        /* eslint-disable-next-line compat/compat -- wrapped in try/catch */
        const cache = await caches.open(SPLASH_CACHE);
        await cache.put(SPLASH_KEY, new Response(prefix, {
            headers: { 'Content-Type': 'text/html; charset=utf-8' }
        }));
    } catch {
        // Ignore cache storage errors
    }
}

function isAppShellNavigation(request) {
    if (request.mode !== 'navigate') {
        return false;
    }
    try {
        const url = new URL(request.url);
        /* eslint-disable-next-line no-restricted-globals -- self is valid in a serviceworker environment */
        if (url.origin !== self.location.origin) {
            return false;
        }
        return url.pathname === '/web/' || url.pathname === '/web/index.html';
    } catch {
        return false;
    }
}

/* eslint-disable-next-line no-restricted-globals -- self is valid in a serviceworker environment */
self.addEventListener('notificationclick', function (event) {
    const notification = event.notification;
    notification.close();

    const data = notification.data;
    const serverId = data.serverId;
    const action = event.action;

    if (!action) {
        clients.openWindow('/');
        event.waitUntil(Promise.resolve());
        return;
    }

    event.waitUntil(executeAction(action, data, serverId));
}, false);

/* eslint-disable-next-line no-restricted-globals -- self is valid in a serviceworker environment */
self.addEventListener('install', function () {
    /* eslint-disable-next-line no-restricted-globals -- self is valid in a serviceworker environment */
    self.skipWaiting();
});

/* eslint-disable-next-line no-restricted-globals -- self is valid in a serviceworker environment */
self.addEventListener('activate', function (event) {
    event.waitUntil(Promise.all([
        /* eslint-disable-next-line no-restricted-globals -- self is valid in a serviceworker environment */
        self.clients.claim(),
        /* eslint-disable-next-line no-restricted-globals -- self is valid in a serviceworker environment */
        self.registration.navigationPreload ? self.registration.navigationPreload.enable() : Promise.resolve()
    ]));
});

/* eslint-disable-next-line no-restricted-globals -- self is valid in a serviceworker environment */
self.addEventListener('fetch', function (event) {
    if (!isAppShellNavigation(event.request)) {
        return;
    }

    const livePromise = (async function () {
        const preloaded = await event.preloadResponse;
        if (preloaded) {
            return preloaded;
        }
        return fetch(event.request);
    })();

    event.respondWith((async function () {
        if (typeof ReadableStream === 'undefined' || typeof TextEncoder === 'undefined') {
            return livePromise;
        }

        const savedSplash = await getSavedSplash();
        if (!savedSplash) {
            const liveRes = await livePromise;
            if (liveRes.ok) {
                const clone = liveRes.clone();
                event.waitUntil(clone.text().then(function (html) {
                    const idx = html.indexOf(SPLASH_MARKER);
                    if (idx !== -1) {
                        return saveSplash(html.slice(0, idx + SPLASH_MARKER.length));
                    }
                    return undefined;
                }).catch(function () {
                    // Ignore
                }));
            }
            return liveRes;
        }

        const encoder = new TextEncoder();
        /* eslint-disable-next-line compat/compat -- guarded by typeof check above */
        const stream = new ReadableStream({
            async start(controller) {
                controller.enqueue(encoder.encode(savedSplash));
                try {
                    const liveRes = await livePromise;
                    if (!liveRes.ok) {
                        controller.enqueue(encoder.encode(OFFLINE_OVERLAY_HTML));
                        controller.close();
                        return;
                    }
                    const html = await liveRes.text();
                    const idx = html.indexOf(SPLASH_MARKER);
                    if (idx === -1) {
                        controller.enqueue(encoder.encode(OFFLINE_OVERLAY_HTML));
                        controller.close();
                        return;
                    }
                    const prefix = html.slice(0, idx + SPLASH_MARKER.length);
                    const suffix = html.slice(idx + SPLASH_MARKER.length);
                    controller.enqueue(encoder.encode(suffix));
                    controller.close();

                    if (prefix !== savedSplash) {
                        event.waitUntil(saveSplash(prefix));
                    }
                } catch {
                    controller.enqueue(encoder.encode(OFFLINE_OVERLAY_HTML));
                    controller.close();
                }
            }
        });

        return new Response(stream, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
    })());
});
