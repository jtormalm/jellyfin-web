import type { BaseItemDtoQueryResult } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto-query-result';
import type { ApiClient } from 'jellyfin-apiclient';

import { HOME_PREVIEW_FIELDS } from './homeFields';
import { isLowPerf } from './lowPerf';
import { cachePlaybackItems, markAsPartial } from './playbackItemCache';
import { waitForInputPause } from './scheduling';

/** Small enough to not block key presses for long while the response is read. */
const ITEMS_PER_REQUEST = 20;
const INPUT_PAUSE = 700;

interface DetailsQuery {
    Fields: string
    EnableImageTypes?: unknown
    ImageTypeLimit?: unknown
}

interface LibraryQuery extends DetailsQuery {
    [key: string]: unknown
}

/** Loads everything the details page shows, so it can still open from the cache. */
export async function cacheFullItems(apiClient: ApiClient, query: DetailsQuery, ids: string[], isCurrent: () => boolean) {
    const userId = apiClient.getCurrentUserId();
    for (let i = 0; i < ids.length; i += ITEMS_PER_REQUEST) {
        await waitForInputPause(INPUT_PAUSE);
        if (!isCurrent()) return;

        const { Items } = await apiClient.getItems(userId, {
            Ids: ids.slice(i, i + ITEMS_PER_REQUEST).join(','),
            Fields: query.Fields,
            EnableImageTypes: query.EnableImageTypes,
            ImageTypeLimit: query.ImageTypeLimit
        });
        cachePlaybackItems(userId, Items);
    }
}

/**
 * Gets the items of a library page. The fields for the details page make the response about ten times as big and slow,
 * so slow devices show the cards first and load those fields afterwards, while no keys are being pressed.
 * @param isCurrent Returns false once the items are no longer shown, to stop loading the other fields.
 */
export async function getLibraryItems(
    apiClient: ApiClient,
    query: LibraryQuery,
    isCurrent: () => boolean
): Promise<BaseItemDtoQueryResult> {
    const userId = apiClient.getCurrentUserId();
    if (!isLowPerf()) {
        return apiClient.getItems(userId, query);
    }

    const previewFields: string[] = HOME_PREVIEW_FIELDS;
    const result: BaseItemDtoQueryResult = await apiClient.getItems(userId, {
        ...query,
        Fields: query.Fields.split(',').filter(field => !previewFields.includes(field)).join(',')
    });

    const items = result.Items ?? [];
    markAsPartial(items);
    cacheFullItems(apiClient, query, items.map(item => item.Id ?? '').filter(Boolean), isCurrent)
        .catch(err => {
            console.warn('[libraryItems] failed to load the details of the items', err);
        });

    return result;
}
