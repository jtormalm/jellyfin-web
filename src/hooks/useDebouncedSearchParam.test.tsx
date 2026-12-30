import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import useDebouncedSearchParam from './useDebouncedSearchParam';

const urlOverride = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock('react-router-dom', async importOriginal => {
    const original = await importOriginal<typeof import('react-router-dom')>();
    return { ...original, useSearchParams: () => urlOverride.value ?? original.useSearchParams() };
});

type HookResult = ReturnType<typeof useDebouncedSearchParam>;

describe('useDebouncedSearchParam', () => {
    let root: Root;
    let router: ReturnType<typeof createMemoryRouter>;
    let result: HookResult;

    const Test = () => {
        result = useDebouncedSearchParam('query', 500);
        return null;
    };
    const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
    const type = (value: string) => act(async () => {
        result[1](value);
    });

    beforeEach(async () => {
        vi.useFakeTimers();
        urlOverride.value = undefined;
        vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        router = createMemoryRouter([ {
            path: '/search',
            element: <Test />,
            loader: () => null
        } ], { initialEntries: [ '/search?query=first&parentId=1' ] });
        root = createRoot(document.createElement('div'));
        await act(async () => {
            root.render(<RouterProvider router={router} />);
        });
        await wait(10);
    });

    afterEach(() => {
        act(() => root.unmount());
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('Should start with the value in the URL', () => {
        expect([ result[0], result[2] ]).toEqual([ 'first', 'first' ]);
    });

    it('Should only change the URL after the delay, and keep other params', async () => {
        await type('iron');
        await wait(400);
        expect([ result[0], result[2] ]).toEqual([ 'iron', 'first' ]);
        expect(router.state.location.search).toBe('?query=first&parentId=1');

        await wait(100);
        await wait(10);
        expect(result[2]).toBe('iron');
        expect(router.state.location.search).toBe('?query=iron&parentId=1');
        expect(router.state.historyAction).toBe('REPLACE');
    });

    it('Should remove the param when the value is cleared', async () => {
        await type('');
        await wait(500);
        await wait(10);
        expect(router.state.location.search).toBe('?parentId=1');
    });

    it('Should not lose letters when the URL is updated late', async () => {
        const setSearchParams = vi.fn();
        const setUrl = (query: string) => {
            urlOverride.value = [ new URLSearchParams({ query }), setSearchParams ];
            return act(async () => {
                root.render(<Test key='late' />);
            });
        };
        await setUrl('');
        await type('sta');
        await wait(500);
        await type('star');
        await wait(500);
        expect(setSearchParams).toHaveBeenCalledTimes(2);

        await setUrl('sta');
        expect(result[0]).toBe('star');
        await setUrl('star');
        await wait(1000);
        expect([ result[0], result[2] ]).toEqual([ 'star', 'star' ]);
        expect(setSearchParams).toHaveBeenCalledTimes(2);

        // Not our own update
        await setUrl('sta');
        expect(result[0]).toBe('sta');
    });

    it('Should follow changes of the URL', async () => {
        await act(async () => {
            void router.navigate('/search?query=other');
        });
        await wait(10);
        expect(result[0]).toBe('other');
        await wait(500);
        expect(result[2]).toBe('other');
        expect(router.state.location.search).toBe('?query=other');
    });
});
