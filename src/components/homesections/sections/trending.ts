import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import type { ApiClient } from 'jellyfin-apiclient';

import cardBuilder from 'components/cardbuilder/cardBuilder';
import { getPortraitShape } from 'components/cardbuilder/utils/shape';
import { queryClient } from 'utils/query/queryClient';
import { cachePlaybackItems } from 'utils/playbackItemCache';
import { HOME_IMAGE_TYPES_CSV, SHARED_TRENDING_FIELDS } from 'utils/homeFields';
import { isLowPerf } from 'utils/lowPerf';

import type { SectionContainerElement, SectionOptions } from './section';

export const TRENDING_API_URL = 'https://utils.jellyfin.nu/api/trending/items';
const TRENDING_IDS_FALLBACK_URL = 'https://utils.jellyfin.nu/api/trending';
const TRENDING_LIMIT = 16;
export { SHARED_TRENDING_FIELDS };

interface TrendingApiResponse {
    success?: boolean;
    itemIds?: string[];
    items?: BaseItemDto[];
}

function shuffle<T>(list: T[]): T[] {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

async function fetchTrendingApiResponse(url: string, token: string): Promise<TrendingApiResponse | null> {
    if (typeof fetch === 'function') {
        const response = await fetch(url, {
            headers: token ? { 'X-Jellyfin-Token': token } : undefined
        });
        return response.ok ? ((await response.json()) as TrendingApiResponse) : null;
    }

    return new Promise<TrendingApiResponse | null>((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        if (token) {
            xhr.setRequestHeader('X-Jellyfin-Token', token);
        }
        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                try {
                    resolve(JSON.parse(xhr.responseText) as TrendingApiResponse);
                } catch {
                    resolve(null);
                }
            } else {
                resolve(null);
            }
        };
        xhr.onerror = () => resolve(null);
        xhr.send();
    });
}

async function fetchTrendingFallback(apiClient: ApiClient, userId: string): Promise<BaseItemDto[]> {
    const data = await fetchTrendingApiResponse(TRENDING_IDS_FALLBACK_URL, '');
    const allIds = data?.itemIds;
    if (!Array.isArray(allIds)) {
        throw new Error('Failed to fetch trending IDs');
    }
    if (!allIds.length) {
        return [];
    }

    const result = await apiClient.getItems(userId, {
        Ids: allIds.join(','),
        Fields: SHARED_TRENDING_FIELDS,
        ImageTypeLimit: 1,
        EnableImageTypes: HOME_IMAGE_TYPES_CSV,
        EnableTotalRecordCount: false
    });

    const itemsById = new Map<string, BaseItemDto>();
    for (const item of result.Items || []) {
        if (item.Id) {
            itemsById.set(item.Id, item);
        }
    }

    return allIds
        .map(id => itemsById.get(id))
        .filter((item): item is BaseItemDto => Boolean(item));
}

export function fetchSharedTrendingItems(apiClient: ApiClient): Promise<BaseItemDto[]> {
    const userId = apiClient.getCurrentUserId();
    if (!userId) return Promise.resolve([]);

    return queryClient.fetchQuery({
        queryKey: ['User', userId, 'TrendingItems'],
        staleTime: 30_000,
        queryFn: async () => {
            const win = window as Window & {
                __trendingItemsPromise?: Promise<TrendingApiResponse | null>;
                __trendingItemsUserId?: string;
            };
            let data: TrendingApiResponse | null = null;
            if (win.__trendingItemsPromise && win.__trendingItemsUserId === userId) {
                const earlyPromise = win.__trendingItemsPromise;
                win.__trendingItemsPromise = undefined;
                win.__trendingItemsUserId = undefined;
                data = await earlyPromise;
            }
            if (!data) {
                const url = `${TRENDING_API_URL}?userId=${encodeURIComponent(userId)}`;
                data = await fetchTrendingApiResponse(url, apiClient.accessToken());
            }
            if (data && Array.isArray(data.items)) {
                return data.items;
            }

            return fetchTrendingFallback(apiClient, userId);
        }
    }).then((ordered) => {
        cachePlaybackItems(userId, ordered);
        return ordered;
    });
}

let shuffledTrendingOrder: string[] | null = null;
let shuffledTrendingSourceKey = '';

function getTrendingFetchFn(apiClient: ApiClient) {
    return async function () {
        try {
            const allItems = await fetchSharedTrendingItems(apiClient);
            const sourceKey = allItems.map(item => item.Id || '').join(',');
            if (!shuffledTrendingOrder || shuffledTrendingSourceKey !== sourceKey) {
                shuffledTrendingSourceKey = sourceKey;
                shuffledTrendingOrder = [
                    ...shuffle(allItems.slice(0, 8)),
                    ...shuffle(allItems.slice(8))
                ].map(item => item.Id || '');
            }

            const byId = new Map(allItems.map(item => [item.Id || '', item]));
            const orderedItems = shuffledTrendingOrder
                .map(id => byId.get(id))
                .filter((item): item is BaseItemDto => Boolean(item))
                .slice(0, isLowPerf() ? Math.min(TRENDING_LIMIT, 10) : TRENDING_LIMIT);

            return {
                Items: orderedItems,
                TotalRecordCount: orderedItems.length
            };
        } catch (err) {
            console.error('[Trending] failed to load trending items', err);
            return { Items: [], TotalRecordCount: 0 };
        }
    };
}

function getTrendingItemsHtmlFn({ enableOverflow }: SectionOptions) {
    return function (items: BaseItemDto[]) {
        const cardLayout = false;
        return cardBuilder.getCardsHtml({
            items,
            shape: getPortraitShape(enableOverflow),
            overlayText: false,
            showTitle: true,
            showYear: true,
            lazy: true,
            overlayPlayButton: true,
            context: 'home',
            centerText: !cardLayout,
            allowBottomPadding: !enableOverflow,
            cardLayout
        });
    };
}

export function loadTrending(
    elem: HTMLElement,
    apiClient: ApiClient,
    options: SectionOptions
) {
    let html = '';

    html += '<div class="sectionTitleContainer sectionTitleContainer-cards padded-left">';
    html += '<h2 class="sectionTitle sectionTitle-cards">Trending Now</h2>';
    html += '</div>';

    if (options.enableOverflow) {
        html += '<div is="emby-scroller" class="padded-top-focusscale padded-bottom-focusscale" data-centerfocus="true">';
        html += '<div is="emby-itemscontainer" class="itemsContainer scrollSlider focuscontainer-x" data-monitor="markplayed">';
    } else {
        html += '<div is="emby-itemscontainer" class="itemsContainer padded-left padded-right vertical-wrap focuscontainer-x" data-monitor="markplayed">';
    }

    if (options.enableOverflow) {
        html += '</div>';
    }
    html += '</div>';

    elem.classList.add('hide');
    elem.innerHTML = html;

    const itemsContainer: SectionContainerElement | null = elem.querySelector('.itemsContainer');
    if (!itemsContainer) return;
    itemsContainer.fetchData = getTrendingFetchFn(apiClient);
    itemsContainer.getItemsHtml = getTrendingItemsHtmlFn(options);
    itemsContainer.parentContainer = elem;
    itemsContainer.afterRefresh = () => {
        (window as Window & { __appSplash?: { markReady: (part: string) => void } }).__appSplash?.markReady('trending');
    };
}
