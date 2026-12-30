import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('lib/globalize', () => ({ default: { getCurrentDateTimeLocale: () => 'sv-SE' } }));

describe('datetime', () => {
    let datetime;
    const date = new Date(2026, 2, 5, 21, 4, 9);

    beforeAll(async () => {
        ({ default: datetime } = await import('./datetime'));
    });

    it.each([
        {},
        { weekday: 'long' },
        { weekday: 'short', month: 'short', day: 'numeric' },
        { hour: 'numeric', minute: '2-digit' },
        { month: 'long', year: 'numeric' },
        { timeZone: 'UTC' },
        { dateStyle: 'medium' },
        { timeStyle: 'short' }
    ])('Should format dates like the browser functions with %j', options => {
        const attempt = fn => {
            try {
                return fn();
            } catch (err) {
                return err.name;
            }
        };
        for (const name of [ 'toLocaleString', 'toLocaleDateString', 'toLocaleTimeString' ]) {
            for (const value of [ date, new Date(2020, 11, 31, 0, 0, 0) ]) {
                expect(attempt(() => datetime[name](value, options))).toBe(attempt(() => value[name]('sv-SE', options)));
            }
        }
    });

    it('Should format numbers like the browser functions', () => {
        expect(datetime.toLocaleString(2026, { useGrouping: false })).toBe('2026');
        expect(datetime.toLocaleString(12345.5)).toBe((12345.5).toLocaleString('sv-SE'));
    });

    it('Should handle invalid dates like the browser functions', () => {
        expect(datetime.toLocaleString(new Date(NaN))).toBe('Invalid Date');
    });

    it('Should not create a new formatter every time', () => {
        const spy = vi.spyOn(Intl, 'DateTimeFormat');
        const options = { hour: 'numeric', minute: '2-digit', hour12: true };
        datetime.toLocaleTimeString(date, options);
        datetime.toLocaleTimeString(date, options);
        expect(spy).toHaveBeenCalledTimes(1);
        spy.mockRestore();
    });
});
