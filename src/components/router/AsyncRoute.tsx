import type { RouteObject } from 'react-router-dom';

import { AppType } from 'constants/appType';
import { getEagerAsyncRoute } from 'utils/eagerRouteRegistry';

export interface AsyncRoute {
    /** The URL path for this route. */
    path: string
    /**
     * The relative path to the page component in the routes directory.
     * Will fallback to using the `path` value if not specified.
     */
    page?: string
    /** The app that this page is part of. */
    type?: AppType
}

const importRoute = (page: string, type: AppType) => {
    switch (type) {
        case AppType.Dashboard:
            return import(/* webpackChunkName: "[request]" */ `../../apps/dashboard/routes/${page}`);
        case AppType.Modern:
            return import(/* webpackChunkName: "[request]" */ `../../apps/modern/routes/${page}`);
        case AppType.Legacy:
            return import(/* webpackChunkName: "[request]" */ `../../apps/legacy/routes/${page}`);
    }
};

export const toAsyncPageRoute = ({
    path,
    page,
    type = AppType.Legacy
}: AsyncRoute): RouteObject => {
    const key = page ?? path;
    return {
        path,
        lazy: async () => {
            const eager = type === AppType.Legacy ? getEagerAsyncRoute(key) : null;
            const {
                // If there is a default export, use it as the Component for compatibility
                default: Component,
                ...route
            } = await (eager || importRoute(key, type));

            return {
                Component,
                ...route
            };
        }
    };
};
