import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SimpleObserver } from './simpleObserver';

const rect = (left, top, width = 100, height = 100) => ({ left, top, width, height, right: left + width, bottom: top + height });

const addElement = (elementRect, parent = document.body) => {
    const element = document.createElement('div');
    element.getBoundingClientRect = vi.fn(() => elementRect);
    parent.appendChild(element);
    return element;
};

describe('SimpleObserver', () => {
    let frames;
    let callback;
    let observer;
    const runFrame = () => frames.splice(0).forEach(frame => {
        frame();
    });
    const shown = () => callback.mock.calls.map(([ entry ]) => entry.target);

    beforeEach(() => {
        frames = [];
        vi.stubGlobal('requestAnimationFrame', fn => frames.push(fn));
        vi.stubGlobal('cancelAnimationFrame', vi.fn());
        vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1000);
        vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(1000);
        callback = vi.fn();
        observer = new SimpleObserver(callback);
    });

    afterEach(() => {
        observer.disconnect();
        document.body.innerHTML = '';
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('Should call back once for elements within half a screen', () => {
        const near = addElement(rect(0, 1400));
        const far = addElement(rect(0, 1600));
        observer.observe(near);
        observer.observe(far);
        runFrame();
        observer.requestCheck();
        runFrame();
        expect(shown()).toEqual([ near ]);
    });

    it('Should measure every element once when many are added', () => {
        const elements = Array.from({ length: 50 }, () => addElement(rect(0, 5000)));
        for (const element of elements) observer.observe(element);
        runFrame();
        for (const element of elements) expect(element.getBoundingClientRect).toHaveBeenCalledTimes(1);
    });

    it('Should skip elements outside their scroller', () => {
        const scroller = addElement(rect(0, 0, 500, 100));
        scroller.style.overflow = 'hidden';
        const inside = addElement(rect(400, 0), scroller);
        const outside = addElement(rect(700, 0), scroller);
        observer.observe(inside);
        observer.observe(outside);
        runFrame();
        expect(shown()).toEqual([ inside ]);
    });

    it('Should check again after scrolling', () => {
        vi.useFakeTimers({ toFake: [ 'setTimeout', 'clearTimeout' ] });
        const element = addElement(rect(0, 5000));
        observer.observe(element);
        runFrame();
        element.getBoundingClientRect = () => rect(0, 500);
        document.body.dispatchEvent(new Event('scroll'));
        vi.advanceTimersByTime(100);
        expect(shown()).toEqual([ element ]);
    });

    it('Should wait for hidden elements and forget removed ones', () => {
        const hidden = addElement(rect(0, 0, 0, 0));
        const removed = addElement(rect(0, 0, 0, 0));
        observer.observe(hidden);
        observer.observe(removed);
        removed.remove();
        runFrame();
        expect(callback).not.toHaveBeenCalled();
        expect([ ...observer.targets ]).toEqual([ hidden ]);

        hidden.getBoundingClientRect = () => rect(0, 0);
        document.dispatchEvent(new Event('viewshow'));
        runFrame();
        expect(shown()).toEqual([ hidden ]);
    });
});
