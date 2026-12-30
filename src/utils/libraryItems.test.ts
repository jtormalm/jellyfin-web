import type { ApiClient } from 'jellyfin-apiclient';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getLibraryItems } from './libraryItems';
import { cachePlaybackItems, getCachedPosterItem } from './playbackItemCache';

const lowPerf = vi.hoisted(() => ({ value: true }));
vi.mock('./lowPerf', () => ({ isLowPerf: () => lowPerf.value }));

const USER_ID = 'user';
const query = { SortBy: 'Random', Fields: 'PrimaryImageAspectRatio,Overview,MediaSources', ImageTypeLimit: 1 };
const ids = Array.from({ length: 25 }, (_, i) => `item${i}`);

describe('getLibraryItems', () => {
    let getItems: ReturnType<typeof vi.fn>;
    let apiClient: ApiClient;

    beforeEach(() => {
        vi.useFakeTimers();
        lowPerf.value = true;
        getItems = vi.fn((_userId, { Ids, Fields }) => Promise.resolve({
            Items: (Ids?.split(',') ?? ids).map((Id: string) => ({ Id, ...(Fields.includes('Overview') && { Overview: 'Text' }) }))
        }));
        apiClient = { getCurrentUserId: () => USER_ID, getItems } as unknown as ApiClient;
    });

    afterEach(() => {
        vi.useRealTimers();
        // Another user clears the cache
        cachePlaybackItems('other', [{ Id: 'other' }]);
    });

    it('Should request everything at once on other devices', async () => {
        lowPerf.value = false;
        await getLibraryItems(apiClient, query, () => true);
        await vi.runAllTimersAsync();
        expect(getItems).toHaveBeenCalledTimes(1);
        expect(getItems).toHaveBeenCalledWith(USER_ID, query);
    });

    it('Should load the fields of the details page later, and only cache complete items', async () => {
        const { Items } = await getLibraryItems(apiClient, query, () => true);
        expect(getItems).toHaveBeenCalledTimes(1);
        expect(getItems).toHaveBeenCalledWith(USER_ID, { ...query, Fields: 'PrimaryImageAspectRatio' });

        cachePlaybackItems(USER_ID, Items);
        expect(getCachedPosterItem(USER_ID, 'item0')).toBeNull();

        await vi.runAllTimersAsync();
        expect(getItems.mock.calls.slice(1).map(([ , { Ids } ]) => Ids.split(',').length)).toEqual([ 20, 5 ]);
        expect(getItems.mock.calls[1][1].Fields).toBe(query.Fields);
        expect(getCachedPosterItem(USER_ID, 'item24')?.Overview).toBe('Text');
    });

    it('Should stop when the page is closed', async () => {
        await getLibraryItems(apiClient, query, () => false);
        await vi.runAllTimersAsync();
        expect(getItems).toHaveBeenCalledTimes(1);
    });
});
