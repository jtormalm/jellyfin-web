import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runInSteps, waitForInputPause } from './scheduling';

const lowPerf = vi.hoisted(() => ({ value: true }));
vi.mock('./lowPerf', () => ({ isLowPerf: () => lowPerf.value }));

const pressKey = () => window.dispatchEvent(new KeyboardEvent('keydown'));

describe('scheduling', () => {
    let startTime = Date.now();

    beforeEach(() => {
        vi.useFakeTimers();
        // No key was pressed recently, also not in the previous test
        startTime += 100000;
        vi.setSystemTime(startTime);
        lowPerf.value = true;
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('waitForInputPause should wait until no key was pressed for a while', async () => {
        const done = vi.fn();
        void waitForInputPause(1000).then(done);
        await vi.advanceTimersByTimeAsync(800);
        pressKey();
        await vi.advanceTimersByTimeAsync(900);
        expect(done).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(200);
        expect(done).toHaveBeenCalled();
    });

    describe('runInSteps', () => {
        it('Should run everything right away on other devices', () => {
            lowPerf.value = false;
            const step = vi.fn();
            runInSteps([ step, step ], () => true);
            expect(step).toHaveBeenCalledTimes(2);
        });

        it('Should wait while paused and then continue', () => {
            let paused = false;
            const step = vi.fn();
            runInSteps([ step, step, step ], () => true, () => paused);
            vi.advanceTimersByTime(50);
            expect(step).toHaveBeenCalledTimes(1);
            paused = true;
            vi.advanceTimersByTime(5000);
            expect(step).toHaveBeenCalledTimes(1);
            paused = false;
            vi.advanceTimersByTime(1000);
            expect(step).toHaveBeenCalledTimes(3);
        });

        it('Should drop the steps of a closed page, also while paused', () => {
            let current = true;
            const step = vi.fn();
            runInSteps([ step ], () => current, () => true);
            vi.advanceTimersByTime(1000);
            current = false;
            vi.advanceTimersByTime(1000);
            expect(step).not.toHaveBeenCalled();
            expect(vi.getTimerCount()).toBe(0);
        });
    });
});
