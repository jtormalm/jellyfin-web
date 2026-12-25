import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';

let cachedUserId: string | null = null;
const itemsById = new Map<string, BaseItemDto>();
const posterItemsById = new Map<string, BaseItemDto>();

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
        if (!item?.Id) continue;
        posterItemsById.set(item.Id, item);
        if (
            Array.isArray(item.MediaSources)
            && item.MediaSources.length > 0
            && Array.isArray(item.MediaStreams)
        ) {
            itemsById.set(item.Id, item);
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
