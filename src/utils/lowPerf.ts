import browser from 'scripts/browser';

export type LowPerfMode = 'auto' | 'on' | 'off';

const STORAGE_KEY = 'abyss-lowPerfMode';

export interface DetectLowPerfOptions {
    userAgent?: string;
    tizenVersion?: number;
    supportsBackdropFilter?: boolean;
}

function getQueryOverride(): LowPerfMode | null {
    try {
        const search = window.location?.search || '';
        const hash = window.location?.hash || '';
        const hashQueryIndex = hash.indexOf('?');
        const hashQuery = hashQueryIndex >= 0 ? hash.slice(hashQueryIndex) : '';
        const raw = new URLSearchParams(search).get('lowperf')
            ?? new URLSearchParams(hashQuery).get('lowperf');
        if (raw === '1' || raw === 'on' || raw === 'true') return 'on';
        if (raw === '0' || raw === 'off' || raw === 'false') return 'off';
        if (raw === 'auto') return 'auto';
    } catch {
        // Ignore URL parsing issues on legacy engines
    }
    return null;
}

export function getLowPerfMode(): LowPerfMode {
    try {
        const val = window.localStorage?.getItem(STORAGE_KEY);
        if (val === 'on' || val === 'off' || val === 'auto') {
            return val;
        }
    } catch {
        // Ignore storage errors
    }
    return 'auto';
}

function hasBackdropFilterSupport(): boolean {
    try {
        if (typeof window.CSS?.supports !== 'function') return false;
        return window.CSS.supports('backdrop-filter', 'blur(1px)')
            || window.CSS.supports('-webkit-backdrop-filter', 'blur(1px)');
    } catch {
        return false;
    }
}

export function detectLowPerf(options: DetectLowPerfOptions = {}): boolean {
    const tizenVersion = options.tizenVersion !== undefined
        ? options.tizenVersion
        : browser.tizenVersion;
    if (typeof tizenVersion === 'number' && !isNaN(tizenVersion) && tizenVersion > 0 && tizenVersion < 7) {
        return true;
    }

    const ua = options.userAgent !== undefined
        ? options.userAgent
        : (typeof navigator !== 'undefined' ? navigator.userAgent || '' : '');

    const chromeMatch = /Chrome\/(\d+)/i.exec(ua);
    if (chromeMatch) {
        if (parseInt(chromeMatch[1], 10) < 90) {
            return true;
        }
    } else {
        const firefoxMatch = /Firefox\/(\d+)/i.exec(ua);
        if (firefoxMatch) {
            if (parseInt(firefoxMatch[1], 10) < 90) {
                return true;
            }
        } else if (/Safari\//i.test(ua)) {
            const safariMatch = /Version\/(\d+)/i.exec(ua);
            if (safariMatch && parseInt(safariMatch[1], 10) < 15) {
                return true;
            }
        }
    }

    const supportsBackdrop = options.supportsBackdropFilter !== undefined
        ? options.supportsBackdropFilter
        : hasBackdropFilterSupport();
    if (!supportsBackdrop) {
        return true;
    }

    return false;
}

let cachedLowPerf = false;
let initialized = false;

function applyClass(value: boolean): void {
    try {
        document.documentElement?.classList?.toggle('low-perf', value);
    } catch {
        // Ignore DOM errors in non-browser environments
    }
}

export function initLowPerf(): boolean {
    const queryOverride = getQueryOverride();
    if (queryOverride) {
        try {
            window.localStorage?.setItem(STORAGE_KEY, queryOverride);
        } catch {
            // Ignore storage errors
        }
    }

    const mode = getLowPerfMode();
    if (mode === 'on') {
        cachedLowPerf = true;
    } else if (mode === 'off') {
        cachedLowPerf = false;
    } else {
        cachedLowPerf = detectLowPerf();
    }

    initialized = true;
    applyClass(cachedLowPerf);
    return cachedLowPerf;
}

export function setLowPerfMode(mode: LowPerfMode): void {
    try {
        window.localStorage?.setItem(STORAGE_KEY, mode);
    } catch {
        // Ignore storage errors
    }
    if (mode === 'on') {
        cachedLowPerf = true;
    } else if (mode === 'off') {
        cachedLowPerf = false;
    } else {
        cachedLowPerf = detectLowPerf();
    }
    initialized = true;
    applyClass(cachedLowPerf);
}

export function isLowPerf(): boolean {
    if (!initialized) {
        return initLowPerf();
    }
    return cachedLowPerf;
}

export function getContinueWatchingLimit(enableOverflow = true): number {
    const normalLimit = enableOverflow ? 16 : 5;
    return isLowPerf() ? Math.min(normalLimit, 10) : normalLimit;
}

initLowPerf();
