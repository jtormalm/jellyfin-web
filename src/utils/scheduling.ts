import { isLowPerf } from 'utils/lowPerf';

/** Pause between steps, so key presses are handled while a page is still being filled in. */
const STEP_DELAY = 40;

/** Resolves once the browser has had a chance to draw what was just rendered. */
export const afterPaint = () => new Promise<void>(resolve => {
    requestAnimationFrame(() => {
        setTimeout(resolve, 0);
    });
});

/**
 * Runs the steps right away, or one at a time with pauses in between on slow devices.
 * @param steps The work to do, in order.
 * @param isCurrent Checked before every delayed step. The remaining steps are dropped when it returns false.
 */
export function runInSteps(steps: (() => void)[], isCurrent: () => boolean) {
    if (!isLowPerf()) {
        steps.forEach(step => {
            step();
        });
        return;
    }

    const queue = steps.slice();
    const next = () => {
        const step = queue.shift();
        if (!step || !isCurrent()) return;
        try {
            step();
        } catch (err) {
            console.error('[runInSteps] step failed', err);
        }
        setTimeout(next, STEP_DELAY);
    };
    setTimeout(next, STEP_DELAY);
}
