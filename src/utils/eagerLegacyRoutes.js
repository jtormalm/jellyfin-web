/**
 * Eagerly bundles common legacy routes and their default sub-tabs into `main`
 * via `webpackMode: "eager"` (0 RTTs on first click, lazy evaluation to avoid
 * circular-import issues). Imported at the end of `src/index.jsx` so route CSS
 * stays after base/icon styles in `main.jellyfin.css`.
 */

import { registerEagerRoutes } from './eagerRouteRegistry';

const ASYNC_ROUTES = new Map([
    ['search', () => import(/* webpackMode: "eager" */ '../apps/legacy/routes/search')],
    ['user/settings', () => import(/* webpackMode: "eager" */ '../apps/legacy/routes/user/settings')],
    ['user/userprofile', () => import(/* webpackMode: "eager" */ '../apps/legacy/routes/user/userprofile')],
    ['quickConnect', () => import(/* webpackMode: "eager" */ '../apps/legacy/routes/quickConnect')]
]);

const LEGACY_CONTROLLERS = new Map([
    ['home', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/home')],
    ['hometab', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/hometab')],
    ['favorites', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/favorites')],
    ['itemDetails/index', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/itemDetails/index')],
    ['movies/moviesrecommended', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/movies/moviesrecommended')],
    ['movies/movies', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/movies/movies')],
    ['shows/tvrecommended', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/shows/tvrecommended')],
    ['shows/tvshows', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/shows/tvshows')],
    ['list', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/list')],
    ['playback/video/index', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/playback/video/index')],
    ['user/display/index', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/user/display/index')],
    ['user/home/index', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/user/home/index')],
    ['user/playback/index', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/user/playback/index')],
    ['user/subtitles/index', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/user/subtitles/index')],
    ['user/controls/index', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/user/controls/index')]
]);

const LEGACY_VIEWS = new Map([
    ['home.html', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/home.html')],
    ['itemDetails/index.html', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/itemDetails/index.html')],
    ['movies/movies.html', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/movies/movies.html')],
    ['shows/tvrecommended.html', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/shows/tvrecommended.html')],
    ['list.html', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/list.html')],
    ['playback/video/index.html', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/playback/video/index.html')],
    ['user/display/index.html', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/user/display/index.html')],
    ['user/home/index.html', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/user/home/index.html')],
    ['user/playback/index.html', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/user/playback/index.html')],
    ['user/subtitles/index.html', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/user/subtitles/index.html')],
    ['user/controls/index.html', () => import(/* webpackMode: "eager" */ '../apps/legacy/controllers/user/controls/index.html')]
]);

registerEagerRoutes(
    (key) => {
        const loader = ASYNC_ROUTES.get(key);
        return loader ? loader() : null;
    },
    (controller) => {
        const loader = LEGACY_CONTROLLERS.get(controller);
        return loader ? loader() : null;
    },
    (view) => {
        const loader = LEGACY_VIEWS.get(view);
        return loader ? loader() : null;
    }
);
