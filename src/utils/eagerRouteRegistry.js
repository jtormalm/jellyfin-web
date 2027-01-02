/**
 * Lightweight registry for eagerly bundled routes.
 * Kept free of route imports so webpack emits route CSS after base/icon styles
 * when `eagerLegacyRoutes.js` is imported at the end of `src/index.jsx`.
 */

let asyncRouteGetter = null;
let legacyControllerGetter = null;
let legacyViewGetter = null;

export function registerEagerRoutes(getAsync, getController, getView) {
    asyncRouteGetter = getAsync;
    legacyControllerGetter = getController;
    legacyViewGetter = getView;
}

export function getEagerAsyncRoute(key) {
    return asyncRouteGetter ? asyncRouteGetter(key) : null;
}

export function getEagerLegacyController(controller) {
    return legacyControllerGetter ? legacyControllerGetter(controller) : null;
}

export function getEagerLegacyView(view) {
    return legacyViewGetter ? legacyViewGetter(view) : null;
}
