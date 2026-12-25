import { describe, expect, it } from 'vitest';
import { detectLowPerf } from './lowPerf';

describe('detectLowPerf', () => {
    it('flags old webOS TVs (webOS 3.5, webOS 22) as low-perf', () => {
        // webOS 3.5 (Chromium 38)
        expect(detectLowPerf({
            userAgent: 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/38.0.2125.122 Safari/537.36 WebAppManager',
            supportsBackdropFilter: false
        })).toBe(true);

        // webOS 22 (Chromium 87)
        expect(detectLowPerf({
            userAgent: 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/87.0.4280.88 Safari/537.36 WebAppManager',
            supportsBackdropFilter: true
        })).toBe(true);
    });

    it('treats webOS 23+ (Chromium 94+) as fast', () => {
        expect(detectLowPerf({
            userAgent: 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/94.0.4606.128 Safari/537.36 WebAppManager',
            supportsBackdropFilter: true
        })).toBe(false);
    });

    it('flags Tizen 6.0 and 6.5 as low-perf via tizenVersion even without Chrome/ in UA', () => {
        expect(detectLowPerf({
            userAgent: 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) 76.0.3809.146/6.0 TV Safari/537.36',
            tizenVersion: 6,
            supportsBackdropFilter: true
        })).toBe(true);

        expect(detectLowPerf({
            userAgent: 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36',
            tizenVersion: 6.5,
            supportsBackdropFilter: true
        })).toBe(true);
    });

    it('treats Tizen 7 and 8 as fast', () => {
        expect(detectLowPerf({
            userAgent: 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 7.0) AppleWebKit/537.36 (KHTML, like Gecko) 94.0.4606.31/7.0 TV Safari/537.36',
            tizenVersion: 7,
            supportsBackdropFilter: true
        })).toBe(false);

        expect(detectLowPerf({
            userAgent: 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 8.0) AppleWebKit/537.36 (KHTML, like Gecko) 108.0.5359.1/8.0 TV Safari/537.36',
            tizenVersion: 8,
            supportsBackdropFilter: true
        })).toBe(false);
    });

    it('treats modern Android WebView, iPhone, desktop Chrome, Firefox, and Safari as fast', () => {
        // Android WebView (Chrome 120)
        expect(detectLowPerf({
            userAgent: 'Mozilla/5.0 (Linux; Android 12; Chromecast Build/STTE.220621.019; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.144 Mobile Safari/537.36',
            supportsBackdropFilter: true
        })).toBe(false);

        // iPhone (iOS 17 Safari)
        expect(detectLowPerf({
            userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
            supportsBackdropFilter: true
        })).toBe(false);

        // Desktop Chrome
        expect(detectLowPerf({
            userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            supportsBackdropFilter: true
        })).toBe(false);

        // Desktop Firefox
        expect(detectLowPerf({
            userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0',
            supportsBackdropFilter: true
        })).toBe(false);

        // Desktop Safari
        expect(detectLowPerf({
            userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
            supportsBackdropFilter: true
        })).toBe(false);
    });

    it('flags old Safari (<15), old Firefox (<90), or missing backdrop-filter as low-perf', () => {
        expect(detectLowPerf({
            userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.1 Safari/605.1.15',
            supportsBackdropFilter: true
        })).toBe(true);

        expect(detectLowPerf({
            userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:88.0) Gecko/20100101 Firefox/88.0',
            supportsBackdropFilter: true
        })).toBe(true);

        expect(detectLowPerf({
            userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            supportsBackdropFilter: false
        })).toBe(true);
    });
});
