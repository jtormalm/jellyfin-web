import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { ImageType } from '@jellyfin/sdk/lib/generated-client/models/image-type';
import { ItemFields } from '@jellyfin/sdk/lib/generated-client/models/item-fields';
import type { MediaType } from '@jellyfin/sdk/lib/generated-client/models/media-type';
import type { ApiClient } from 'jellyfin-apiclient';

import { getResumeItemsQuery } from 'apps/legacy/features/libraries/api/useResumeItems';
import cardBuilder from 'components/cardbuilder/cardBuilder';
import { getBackdropShape, getPortraitShape } from 'components/cardbuilder/utils/shape';
import layoutManager from 'components/layoutManager';
import globalize from 'lib/globalize';
import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import { queryClient } from 'utils/query/queryClient';
import { cachePlaybackItems } from 'utils/playbackItemCache';
import { getContinueWatchingLimit } from 'utils/lowPerf';
import type { UserSettings } from 'scripts/settings/userSettings';

import type { SectionContainerElement, SectionOptions } from './section';

const dataMonitorHints: Record<string, string> = {
    Audio: 'audioplayback,markplayed',
    Video: 'videoplayback,markplayed'
};

function fetchContinueWatching(apiClient: ApiClient, limit: number) {
    const userId = apiClient.getCurrentUserId();
    return queryClient.fetchQuery({
        queryKey: ['User', userId, 'ContinueWatching', { limit }],
        staleTime: 30_000,
        queryFn: async () => {
            const url = apiClient.getUrl('ContinueWatching', {
                limit,
                fields: 'PrimaryImageAspectRatio,DateCreated,Path,MediaSourceCount,MediaSources,MediaStreams',
                imageTypeLimit: 1,
                enableImageTypes: 'Primary,Backdrop,Thumb',
                enableTotalRecordCount: false
            });
            const data = await apiClient.getJSON(url);
            if (Array.isArray(data)) {
                return { Items: data, TotalRecordCount: data.length };
            }
            if (data && Array.isArray(data.Items)) {
                return data;
            }
            throw new Error('Unexpected ContinueWatching response');
        }
    }).then((result) => {
        cachePlaybackItems(userId, result.Items);
        return result;
    });
}

export function prefetchContinueWatching(apiClient: ApiClient, limit = getContinueWatchingLimit(true)) {
    if (!apiClient?.getCurrentUserId?.()) return;
    fetchContinueWatching(apiClient, limit).catch(() => {
        // Fallback is handled by getItemsToResumeFn when the section loads.
    });
}

function getItemsToResumeFn(
    apiClient: ApiClient,
    mediaType: MediaType,
    { enableOverflow }: SectionOptions
) {
    return async function () {
        const api = ServerConnections.getApi(apiClient.serverId());
        const limit = getContinueWatchingLimit(enableOverflow);

        if (mediaType === 'Video') {
            try {
                return await fetchContinueWatching(apiClient, limit);
            } catch (err) {
                console.warn('[ContinueWatching] plugin endpoint failed, falling back to Resume', err);
            }
        }

        const options = {
            userId: apiClient.getCurrentUserId(),
            limit,
            fields: [
                ItemFields.PrimaryImageAspectRatio,
                ItemFields.MediaSources,
                ItemFields.MediaStreams
            ],
            imageTypeLimit: 1,
            enableImageTypes: [
                ImageType.Primary,
                ImageType.Backdrop,
                ImageType.Thumb
            ],
            enableTotalRecordCount: false,
            mediaTypes: [ mediaType ]
        };

        const result = await queryClient
            .fetchQuery(getResumeItemsQuery(api, options));
        cachePlaybackItems(options.userId, result.Items);
        return result;
    };
}

function getItemsToResumeHtmlFn(
    useEpisodeImages: boolean,
    mediaType: MediaType,
    { enableOverflow }: SectionOptions
) {
    return function (items: BaseItemDto[]) {
        const cardLayout = false;
        return cardBuilder.getCardsHtml({
            items: items,
            preferThumb: true,
            inheritThumb: !useEpisodeImages,
            shape: (mediaType === 'Book') ?
                getPortraitShape(enableOverflow) :
                getBackdropShape(enableOverflow),
            overlayText: false,
            showTitle: true,
            showParentTitle: true,
            lazy: true,
            showDetailsMenu: true,
            overlayPlayButton: true,
            context: 'home',
            centerText: !cardLayout,
            allowBottomPadding: false,
            cardLayout: cardLayout,
            showYear: true,
            lines: 2
        });
    };
}

export function loadResume(
    elem: HTMLElement,
    apiClient: ApiClient,
    titleLabel: string,
    mediaType: MediaType,
    userSettings: UserSettings,
    options: SectionOptions
) {
    let html = '';

    const dataMonitor = dataMonitorHints[mediaType] ?? 'markplayed';

    html += '<h2 class="sectionTitle sectionTitle-cards padded-left">' + globalize.translate(titleLabel) + '</h2>';
    if (options.enableOverflow) {
        html += '<div is="emby-scroller" class="padded-top-focusscale padded-bottom-focusscale" data-centerfocus="true">';
        html += `<div is="emby-itemscontainer" class="itemsContainer scrollSlider focuscontainer-x" data-monitor="${dataMonitor}">`;
    } else {
        html += `<div is="emby-itemscontainer" class="itemsContainer padded-left padded-right vertical-wrap focuscontainer-x" data-monitor="${dataMonitor}">`;
    }

    if (options.enableOverflow) {
        html += '</div>';
    }
    html += '</div>';

    elem.classList.add('hide');
    elem.innerHTML = html;

    const itemsContainer: SectionContainerElement | null = elem.querySelector('.itemsContainer');
    if (!itemsContainer) return;
    itemsContainer.fetchData = getItemsToResumeFn(apiClient, mediaType, options);
    itemsContainer.getItemsHtml = getItemsToResumeHtmlFn(userSettings.useEpisodeImagesInNextUpAndResume(), mediaType, options);
    itemsContainer.parentContainer = elem;
    if (mediaType === 'Video') {
        itemsContainer.afterRefresh = () => {
            (window as Window & { __appSplash?: { markReady: (part: string) => void } }).__appSplash?.markReady('continueWatching');
        };
    }
}
