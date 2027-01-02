import TabbedView from 'components/tabbedview/tabbedview';
import globalize from 'lib/globalize';
import 'elements/emby-tabs/emby-tabs';
import 'elements/emby-button/emby-button';
import 'elements/emby-scroller/emby-scroller';
import LibraryMenu from 'scripts/libraryMenu';
import { getEagerLegacyController } from 'utils/eagerRouteRegistry';

class HomeView extends TabbedView {
    setTitle() {
        LibraryMenu.setTitle(null);
    }

    onPause() {
        super.onPause(this);
        document.querySelector('.headerTabs.sectionTabs')?.classList.add('hide');
        document.querySelector('.skinHeader').classList.remove('noHomeButtonHeader');
        document.body.classList.remove('home-page-active');
    }

    onResume(options) {
        document.querySelector('.skinHeader').classList.add('noHomeButtonHeader');
        document.body.classList.add('home-page-active');
        super.onResume(this, options);
    }

    getDefaultTabIndex() {
        return 0;
    }

    getTabs() {
        return [{
            name: globalize.translate('Home')
        }, {
            name: globalize.translate('Favorites')
        }];
    }

    getTabController(index) {
        if (index == null) {
            throw new Error('index cannot be null');
        }

        let depends = '';

        switch (index) {
            case 0:
                depends = 'hometab';
                break;

            case 1:
                depends = 'favorites';
        }

        const instance = this;
        const loadController = getEagerLegacyController(depends)
            || import(/* webpackChunkName: "[request]" */ `../controllers/${depends}`);
        return loadController.then(({ default: ControllerFactory }) => {
            let controller = instance.tabControllers[index];

            if (!controller) {
                controller = new ControllerFactory(instance.view.querySelector(".tabContent[data-index='" + index + "']"), instance.params);
                instance.tabControllers[index] = controller;
            }

            return controller;
        });
    }
}

export default HomeView;
