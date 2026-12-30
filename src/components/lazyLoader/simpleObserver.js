/** Time between checks while scrolling, the same as in the IntersectionObserver polyfill. */
const SCROLL_DELAY = 100;

/** How far outside the screen elements are loaded, as a part of the screen size. */
const MARGIN = 0.5;

function intersects(a, b) {
    return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;
}

/**
 * Calls back once for each element that comes near the screen. For browsers without IntersectionObserver: its polyfill
 * measures all waiting elements again for every element that is added, also those on hidden pages, which blocks slow
 * TVs for a long time on pages with many images. This measures them together, once per frame at most.
 */
export class SimpleObserver {
    /** @param {(entry: { target: Element, isIntersecting: boolean, boundingClientRect: DOMRect }) => void} callback */
    constructor(callback) {
        this.callback = callback;
        this.targets = new Set();
        this.frame = null;
        this.timer = null;

        this.check = this.check.bind(this);
        this.requestCheck = () => {
            this.frame = this.frame || requestAnimationFrame(this.check);
        };
        this.onScroll = () => {
            this.timer = this.timer || setTimeout(() => {
                this.timer = null;
                this.check();
            }, SCROLL_DELAY);
        };

        document.addEventListener('scroll', this.onScroll, true);
        window.addEventListener('resize', this.onScroll, true);
        // Elements that were added while their page was hidden
        document.addEventListener('viewshow', this.requestCheck);
    }

    observe(element) {
        this.targets.add(element);
        this.requestCheck();
    }

    disconnect() {
        this.targets.clear();
        cancelAnimationFrame(this.frame);
        clearTimeout(this.timer);
        document.removeEventListener('scroll', this.onScroll, true);
        window.removeEventListener('resize', this.onScroll, true);
        document.removeEventListener('viewshow', this.requestCheck);
    }

    check() {
        this.frame = null;
        if (!this.targets.size) return;

        const width = document.documentElement.clientWidth;
        const height = document.documentElement.clientHeight;
        const area = {
            left: -width * MARGIN,
            right: width * (1 + MARGIN),
            top: -height * MARGIN,
            bottom: height * (1 + MARGIN)
        };
        const clipRects = new Map();
        const visible = [];

        // Measure everything before the callbacks change the page
        this.targets.forEach(target => {
            const rect = target.getBoundingClientRect();
            const isHidden = !rect.width && !rect.height && target.offsetParent === null;
            if (isHidden) {
                if (!document.documentElement.contains(target)) {
                    this.targets.delete(target);
                }
            } else if (intersects(rect, area) && !this.isClipped(target, rect, clipRects)) {
                visible.push({ target, isIntersecting: true, boundingClientRect: rect });
            }
        });

        visible.forEach(entry => {
            this.targets.delete(entry.target);
            this.callback(entry);
        });
    }

    /** Checks if a scroller or another element with hidden overflow hides the element. */
    isClipped(target, rect, clipRects) {
        for (let parent = target.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
            let clipRect = clipRects.get(parent);
            if (clipRect === undefined) {
                clipRect = window.getComputedStyle(parent).overflow === 'visible' ? null : parent.getBoundingClientRect();
                clipRects.set(parent, clipRect);
            }
            if (clipRect && !intersects(rect, clipRect)) {
                return true;
            }
        }
        return false;
    }
}
