import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';

let cachedUserId: string | null = null;
const itemsById = new Map<string, BaseItemDto>();

export function cachePlaybackItems(
    userId: string | null | undefined,
    items: BaseItemDto[] | null | undefined
): void {
    if (!userId || !items?.length) return;
    if (cachedUserId !== userId) {
        itemsById.clear();
        cachedUserId = userId;
    }
    for (const item of items) {
        if (
            item?.Id
            && Array.isArray(item.MediaSources)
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
