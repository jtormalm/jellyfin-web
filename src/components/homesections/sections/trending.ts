import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import type { ApiClient } from 'jellyfin-apiclient';

import cardBuilder from 'components/cardbuilder/cardBuilder';
import { getPortraitShape } from 'components/cardbuilder/utils/shape';
import layoutManager from 'components/layoutManager';
import { queryClient } from 'utils/query/queryClient';
import { cachePlaybackItems } from 'utils/playbackItemCache';
import { isLowPerf } from 'utils/lowPerf';

import type { SectionContainerElement, SectionOptions } from './section';

export const TRENDING_API_URL = 'https://utils.jellyfin.nu/api/trending';
const TRENDING_LIMIT = 16;
export const SHARED_TRENDING_FIELDS = [
    'PrimaryImageAspectRatio',
    'BasicSyncInfo',
    'ProductionYear',
    'Overview',
    'RunTimeTicks',
    'UserData',
    'OfficialRating',
    'CommunityRating',
    'SeriesName',
    'SeriesId',
    'ParentIndexNumber',
    'IndexNumber',
    'PlaybackPositionTicks',
    'MediaSources',
    'MediaStreams'
].join(',');

interface TrendingApiResponse {
    success?: boolean;
    itemIds?: string[];
}

function shuffle<T>(list: T[]): T[] {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

export function fetchSharedTrendingItems(apiClient: ApiClient): Promise<BaseItemDto[]> {
    const userId = apiClient.getCurrentUserId();
    if (!userId) return Promise.resolve([]);

    return queryClient.fetchQuery({
        queryKey: ['User', userId, 'TrendingItems'],
        staleTime: 30_000,
        queryFn: async () => {
            const win = window as Window & { __trendingIdsPromise?: Promise<TrendingApiResponse | null> };
            let data: TrendingApiResponse | null = null;
            if (win.__trendingIdsPromise) {
                const earlyPromise = win.__trendingIdsPromise;
                win.__trendingIdsPromise = undefined;
                data = await earlyPromise;
            }
            if (!data) {
                if (typeof fetch === 'function') {
                    const response = await fetch(TRENDING_API_URL);
                    if (!response.ok) {
                        return [];
                    }
                    data = (await response.json()) as TrendingApiResponse;
                } else {
                    data = await new Promise<TrendingApiResponse | null>((resolve) => {
                        const xhr = new XMLHttpRequest();
                        xhr.open('GET', TRENDING_API_URL, true);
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
                    if (!data) {
                        return [];
                    }
                }
            }
            const allIds = data.itemIds ?? [];
            if (!allIds.length) {
                return [];
            }

            const result = await apiClient.getItems(userId, {
                Ids: allIds.join(','),
                Fields: SHARED_TRENDING_FIELDS,
                ImageTypeLimit: 1,
                EnableImageTypes: 'Primary,Backdrop,Thumb,Logo',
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
