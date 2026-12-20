
import layoutManager from '../layoutManager';

export class LazyLoader {
    constructor(options) {
        this.options = options;
    }

    createObserver() {
        const callback = this.options.callback;

        if (layoutManager.tv && typeof IntersectionObserver !== 'undefined' && IntersectionObserver.prototype) {
            IntersectionObserver.prototype.USE_MUTATION_OBSERVER = false;
        }

        const newObserver = new IntersectionObserver(
            (entries, observer) => {
                entries.forEach(entry => {
                    callback(entry, observer);
                    if (layoutManager.tv && entry.isIntersecting) {
                        observer.unobserve(entry.target);
                    }
                });
            },
            {
                rootMargin: '50%',
                threshold: 0
            });

        this.observer = newObserver;
    }

    addElements(elements) {
        let observer = this.observer;

        if (!observer) {
            this.createObserver();
            observer = this.observer;
        }

        Array.from(elements).forEach(element => {
            observer.observe(element);
        });
    }

    destroyObserver() {
        const observer = this.observer;

        if (observer) {
            observer.disconnect();
            this.observer = null;
        }
    }

    destroy() {
        this.destroyObserver();
        this.options = null;
    }
}

const sharedLoaders = new Map();

function unveilElements(elements, root, callback) {
    if (!elements.length) {
        return;
    }
    let lazyLoader = sharedLoaders.get(callback);
    if (!lazyLoader) {
        lazyLoader = new LazyLoader({
            callback: callback
        });
        sharedLoaders.set(callback, lazyLoader);
    }
    lazyLoader.addElements(elements);
}

export function lazyChildren(elem, callback) {
    unveilElements(elem.getElementsByClassName('lazy'), elem, callback);
}

export default {
    LazyLoader: LazyLoader,
    lazyChildren: lazyChildren
};
