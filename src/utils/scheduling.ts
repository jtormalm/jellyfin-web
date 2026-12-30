import { isLowPerf } from 'utils/lowPerf';

/** Pause between steps, so key presses are handled while a page is still being filled in. */
const STEP_DELAY = 40;

/** Time without key presses before the user counts as idle. */
const INPUT_PAUSE = 250;
/** Longest time the steps are held back by key presses. */
const MAX_INPUT_WAIT = 1000;

let lastInputTime = 0;

if (typeof window !== 'undefined') {
    window.addEventListener('keydown', () => {
        lastInputTime = Date.now();
    }, true);
}

/** Time in milliseconds since the last key press. */
export const getTimeSinceInput = () => Date.now() - lastInputTime;

/** Resolves once no key has been pressed for the given time, and at least that much time has passed. */
export const waitForInputPause = (pause: number) => new Promise<void>(resolve => {
    const check = () => {
        const remaining = pause - getTimeSinceInput();
        if (remaining > 0) {
            setTimeout(check, remaining);
        } else {
            resolve();
        }
    };
    setTimeout(check, pause);
});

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
 * @param isPaused For many steps: they wait while it returns true, and every step can be held back by key presses.
 */
export function runInSteps(steps: (() => void)[], isCurrent: () => boolean, isPaused?: () => boolean) {
    if (!isLowPerf()) {
        steps.forEach(step => {
            step();
        });
        return;
    }

    const queue = steps.slice();
    let waited = 0;
    const next = () => {
        if (isPaused?.() && isCurrent()) {
            setTimeout(next, INPUT_PAUSE);
            return;
        }

        // Don't get in the way while the user is moving around
        if (waited < MAX_INPUT_WAIT && getTimeSinceInput() < INPUT_PAUSE) {
            waited += STEP_DELAY;
            setTimeout(next, STEP_DELAY);
            return;
        }

        if (isPaused) {
            waited = 0;
        }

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
