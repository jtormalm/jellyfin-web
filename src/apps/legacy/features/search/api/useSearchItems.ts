import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import { useQuery } from '@tanstack/react-query';
import { CardShape } from 'components/cardbuilder/utils/shape';
import { useEffect, useMemo } from 'react';
import { cacheFullItems } from 'utils/libraryItems';
import { isLowPerf } from 'utils/lowPerf';
import { getCachedPosterItem, markAsPartial } from 'utils/playbackItemCache';
import { waitForInputPause } from 'utils/scheduling';
import { useApi } from '../../../../../hooks/useApi';
import { addSection, getCardOptionsFromType, getItemTypesFromCollectionType, getTitleFromType, isLivetv, isMovies, isMusic, isTVShows, sortSections } from '../utils/search';
import { useArtistsSearch } from './useArtistsSearch';
import { usePeopleSearch } from './usePeopleSearch';
import { useStudiosSearch } from './useStudiosSearch';
import { useVideoSearch } from './useVideoSearch';
import { Section } from '../types';
import { useLiveTvSearch } from './useLiveTvSearch';
import { fetchItemsByType } from './fetchItemsByType';
import { useProgramsSearch } from './useProgramsSearch';
import { LIVETV_CARD_OPTIONS } from '../constants/liveTvCardOptions';
import { ALL_FIELDS, QUERY_OPTIONS } from '../constants/queryOptions';

const MAX_ITEMS_PER_TYPE = 20;

/** Gives the results time to be drawn before more is loaded. */
const FULL_ITEMS_DELAY = 1500;

function addItemsByType(sections: Section[], itemTypes: BaseItemKind[], items: BaseItemDto[] | null | undefined) {
    for (const itemType of itemTypes) {
        addSection(
            sections,
            getTitleFromType(itemType),
            items?.filter(item => item.Type === itemType).slice(0, MAX_ITEMS_PER_TYPE),
            getCardOptionsFromType(itemType)
        );
    }
}

/** On slow devices, load what the details page shows while no keys are being pressed, so it can open from the cache. */
function useFullItemCache(sections?: Section[]) {
    const { __legacyApiClient__: apiClient } = useApi();

    useEffect(() => {
        if (!sections || !apiClient || !isLowPerf()) return;

        const userId = apiClient.getCurrentUserId();
        const ids = sections
            .flatMap(section => section.items)
            .map(item => item.Id ?? '')
            .filter(id => id && !getCachedPosterItem(userId, id));

        let isCurrent = true;
        waitForInputPause(FULL_ITEMS_DELAY).then(() => cacheFullItems(apiClient, {
            Fields: ALL_FIELDS.join(','),
            EnableImageTypes: QUERY_OPTIONS.enableImageTypes.join(','),
            ImageTypeLimit: QUERY_OPTIONS.imageTypeLimit
        }, ids, () => isCurrent)).catch(err => {
            console.warn('[useSearchItems] failed to load the details of the items', err);
        });

        return () => {
            isCurrent = false;
        };
    }, [ apiClient, sections ]);
}

export const useSearchItems = (
    parentId?: string,
    collectionType?: CollectionType,
    searchTerm?: string
) => {
    const { data: artists, isPending: isArtistsPending } = useArtistsSearch(parentId, collectionType, searchTerm);
    const { data: people, isPending: isPeoplePending } = usePeopleSearch(parentId, collectionType, searchTerm);
    const { data: studios, isPending: isStudiosPending } = useStudiosSearch(parentId, collectionType, searchTerm);
    const { data: videos, isPending: isVideosPending } = useVideoSearch(parentId, collectionType, searchTerm);
    const { data: programs, isPending: isProgramsPending } = useProgramsSearch(parentId, collectionType, searchTerm);
    const { data: liveTvSections, isPending: isLiveTvPending } = useLiveTvSearch(parentId, collectionType, searchTerm);
    const { api, user } = useApi();
    const userId = user?.Id;

    const isGlobal = !collectionType;
    const isLiveTvSearch = !!collectionType && isLivetv(collectionType);
    const isVideoLibrary = !!collectionType && (isMovies(collectionType) || isTVShows(collectionType));

    // Doesn't wait for the searches above, it is the slowest one
    const { data: items, isPending: isItemsPending } = useQuery({
        queryKey: ['Search', 'ItemsByType', collectionType, parentId, searchTerm, isLowPerf()],
        queryFn: async ({ signal }) => {
            const itemTypes = getItemTypesFromCollectionType(collectionType);
            const { Items } = await fetchItemsByType(
                api!,
                userId,
                {
                    includeItemTypes: itemTypes,
                    parentId,
                    searchTerm,
                    isMissing: itemTypes.includes(BaseItemKind.Episode) && !user?.Configuration?.DisplayMissingEpisodes ? false : undefined,
                    limit: 50
                },
                { signal }
            );
            return Items ?? [];
        },
        enabled: !!api && !!userId && !isLiveTvSearch
    });

    // Searches that are not used for this collection type stay pending
    const isPending = isLiveTvSearch ?
        isLiveTvPending :
        isItemsPending
            || (isGlobal && (isVideosPending || isProgramsPending))
            || ((isGlobal || isMusic(collectionType)) && isArtistsPending)
            || ((isGlobal || isVideoLibrary) && (isPeoplePending || isStudiosPending));

    const data = useMemo(() => {
        if (isPending) return;
        const sections: Section[] = isLiveTvSearch ? [ ...liveTvSections ?? [] ] : [];

        addSection(sections, 'Artists', artists?.Items, {
            coverImage: true
        });

        addSection(sections, 'Programs', programs?.Items, {
            ...LIVETV_CARD_OPTIONS
        });

        addSection(sections, 'People', people?.Items, {
            coverImage: true
        });

        addSection(sections, 'Studios', studios?.Items, {
            shape: CardShape.SquareOverflow
        });

        addSection(sections, 'HeaderVideos', videos?.Items, {
            showParentTitle: true
        });

        if (!isLiveTvSearch) {
            addItemsByType(sections, getItemTypesFromCollectionType(collectionType), items);
        }

        if (isLowPerf()) {
            // Not in the queries: their results can also come from the saved cache
            sections.forEach(section => {
                markAsPartial(section.items);
            });
        }

        return sortSections(sections);
    }, [ artists, collectionType, isLiveTvSearch, isPending, items, liveTvSections, people, programs, studios, videos ]);

    useFullItemCache(data);

    return { data, isPending };
};
