import { Action } from 'history';
import { FunctionComponent, useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

import layoutManager from 'components/layoutManager';
import globalize from 'lib/globalize';
import type { RestoreViewFailResponse } from 'types/viewManager';

import viewManager from './viewManager';
import { AppType } from 'constants/appType';
import { getEagerLegacyController, getEagerLegacyView } from 'utils/eagerRouteRegistry';

export interface ViewManagerPageProps {
    appType?: AppType
    controller: string
    view: string
    type?: string
    isFullscreen?: boolean
    isNowPlayingBarEnabled?: boolean
    isThemeMediaSupported?: boolean
    transition?: string
}

interface ViewOptions {
    url: string
    type?: string
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    state: any
    autoFocus: boolean
    fullscreen?: boolean
    transition?: string
    options: {
        supportsThemeMedia?: boolean
        enableMediaControl?: boolean
    }
}

const importController = (
    appType: AppType,
    controller: string,
    view: string
) => {
    switch (appType) {
        case AppType.Dashboard:
            return Promise.all([
                import(/* webpackChunkName: "[request]" */ `../../apps/dashboard/controllers/${controller}`),
                import(/* webpackChunkName: "[request]" */ `../../apps/dashboard/controllers/${view}`)
                    .then(html => globalize.translateHtml(html))
            ]);
        case AppType.Wizard:
            return Promise.all([
                import(/* webpackChunkName: "[request]" */ `../../apps/wizard/controllers/${controller}`),
                import(/* webpackChunkName: "[request]" */ `../../apps/wizard/controllers/${view}`)
                    .then(html => globalize.translateHtml(html))
            ]);
        default: {
            const eagerController = getEagerLegacyController(controller);
            const eagerView = getEagerLegacyView(view);
            return Promise.all([
                eagerController
                    || import(/* webpackChunkName: "[request]" */ `../../apps/legacy/controllers/${controller}`),
                (eagerView
                    || import(/* webpackChunkName: "[request]" */ `../../apps/legacy/controllers/${view}`))
                    .then((html: string) => globalize.translateHtml(html))
            ]);
        }
    }
};

export const preloadVideoPlayerView = () => Promise.all([
    importController(
        AppType.Legacy,
        'playback/video/index',
        'playback/video/index.html'
    ),
    layoutManager.modern ? import('../../apps/modern/routes/video') : null
]);

export const preloadItemDetailsView = () => importController(
    AppType.Legacy,
    'itemDetails/index',
    'itemDetails/index.html'
);

/**
 * Lays out an invisible, empty details page once. The first layout of its elements and fonts takes much longer than the
 * following ones on old TVs, so do it while nobody is waiting.
 */
export const warmUpItemDetailsView = async () => {
    const [ , viewHtml ] = await preloadItemDetailsView();
    const container = document.createElement('div');
    container.className = 'layoutWarmUp';
    container.setAttribute('aria-hidden', 'true');
    container.innerHTML = viewHtml;
    container.querySelectorAll('.hide').forEach(element => {
        element.classList.remove('hide');
    });

    document.body.appendChild(container);
    // Reading the size makes the browser do the layout now
    const height = container.offsetHeight;
    document.body.removeChild(container);
    return height;
};

const loadView = async (
    appType: AppType,
    controller: string,
    view: string,
    viewOptions: ViewOptions
) => {
    const [ controllerFactory, viewHtml ] = await importController(appType, controller, view);

    viewManager.loadView({
        ...viewOptions,
        controllerFactory,
        view: viewHtml
    });
};

/**
 * Page component that renders legacy views via the ViewManager.
 * NOTE: Any new pages should use the generic Page component instead.
 */
const ViewManagerPage: FunctionComponent<ViewManagerPageProps> = ({
    appType = AppType.Legacy,
    controller,
    view,
    type,
    isFullscreen = false,
    isNowPlayingBarEnabled = true,
    isThemeMediaSupported = false,
    transition
}) => {
    const location = useLocation();
    const navigationType = useNavigationType();

    useEffect(() => {
        const loadPage = () => {
            const viewOptions = {
                url: location.pathname + location.search,
                type,
                state: location.state,
                autoFocus: false,
                fullscreen: isFullscreen,
                transition,
                options: {
                    supportsThemeMedia: isThemeMediaSupported,
                    enableMediaControl: isNowPlayingBarEnabled
                }
            };

            if (navigationType !== Action.Pop) {
                console.debug('[ViewManagerPage] loading view [%s]', view);
                return loadView(appType, controller, view, viewOptions);
            }

            console.debug('[ViewManagerPage] restoring view [%s]', view);
            return viewManager.tryRestoreView(viewOptions)
                .catch(async (result?: RestoreViewFailResponse) => {
                    if (!result?.cancelled) {
                        console.debug('[ViewManagerPage] restore failed; loading view [%s]', view);
                        return loadView(appType, controller, view, viewOptions);
                    }
                });
        };

        loadPage();
    },
    // location.state and navigationType are NOT included as dependencies here since dialogs will update state while the current view stays the same
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
        controller,
        view,
        type,
        isFullscreen,
        isNowPlayingBarEnabled,
        isThemeMediaSupported,
        transition,
        location.pathname,
        location.search
    ]);

    return null;
};

export default ViewManagerPage;
