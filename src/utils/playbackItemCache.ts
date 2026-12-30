import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';

let cachedUserId: string | null = null;
const itemsById = new Map<string, BaseItemDto>();
const posterItemsById = new Map<string, BaseItemDto>();

/** Items without the fields for the details page. Caching them would make that page open half empty. */
const partialItems = new WeakSet<BaseItemDto>();

export function markAsPartial(items: BaseItemDto[]): void {
    for (const item of items) {
        partialItems.add(item);
    }
}

function ensureMediaStreams(item: BaseItemDto): void {
    if (!item.MediaStreams && item.MediaSources?.length) {
        const main = item.MediaSources.find(source => source.Id === item.Id) ?? item.MediaSources[0];
        item.MediaStreams = main.MediaStreams;
    }
}

export function cachePlaybackItems(
    userId: string | null | undefined,
    items: BaseItemDto[] | null | undefined
): void {
    if (!userId || !items?.length) return;
    if (cachedUserId !== userId) {
        itemsById.clear();
        posterItemsById.clear();
        cachedUserId = userId;
    }
    for (const item of items) {
        if (!item?.Id || partialItems.has(item)) continue;
        ensureMediaStreams(item);
        const existingPoster = posterItemsById.get(item.Id);
        const mergedPoster: BaseItemDto = existingPoster ?
            {
                ...existingPoster,
                ...item,
                ImageTags: existingPoster.ImageTags || item.ImageTags ?
                    { ...existingPoster.ImageTags, ...item.ImageTags } :
                    undefined
            } :
            item;
        posterItemsById.set(item.Id, mergedPoster);
        if (
            Array.isArray(mergedPoster.MediaSources)
            && mergedPoster.MediaSources.length > 0
            && Array.isArray(mergedPoster.MediaStreams)
        ) {
            itemsById.set(item.Id, mergedPoster);
        }
    }
}

export function getCachedPlaybackItem(
    userId: string | null | undefined,
    itemId: string | null | undefined
): BaseItemDto | null {
    if (!userId || !itemId || cachedUserId !== userId) return null;
    return itemsById.get(itemId) || null;
}

export function getCachedPosterItem(
    userId: string | null | undefined,
    itemId: string | null | undefined
): BaseItemDto | null {
    if (!userId || !itemId || cachedUserId !== userId) return null;
    return posterItemsById.get(itemId) || null;
}

export function updateCachedUserData(
    userId: string | null | undefined,
    itemId: string | null | undefined,
    userData: BaseItemDto['UserData']
): void {
    if (!userId || !itemId || !userData || cachedUserId !== userId) return;
    const posterItem = posterItemsById.get(itemId);
    if (posterItem) {
        posterItemsById.set(itemId, { ...posterItem, UserData: userData });
    }
    const playbackItem = itemsById.get(itemId);
    if (playbackItem) {
        itemsById.set(itemId, { ...playbackItem, UserData: userData });
    }
}
