import { describe, expect, it } from 'vitest';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';

import { cachePlaybackItems, getCachedPlaybackItem } from './playbackItemCache';

describe('playbackItemCache', () => {
    it('fills MediaStreams from the MediaSource matching item.Id', () => {
        const otherStreams = [{ Index: 0, Type: 'Video' as const }];
        const mainStreams = [{ Index: 1, Type: 'Audio' as const }];
        const item: BaseItemDto = {
            Id: 'movie-1',
            MediaSources: [
                { Id: 'other-version', MediaStreams: otherStreams },
                { Id: 'movie-1', MediaStreams: mainStreams }
            ]
        };

        cachePlaybackItems('user-1', [item]);

        const cached = getCachedPlaybackItem('user-1', 'movie-1');
        expect(cached).not.toBeNull();
        expect(cached?.MediaStreams).toEqual(mainStreams);
    });

    it('falls back to the first MediaSource when none matches item.Id', () => {
        const firstStreams = [{ Index: 0, Type: 'Video' as const }];
        const secondStreams = [{ Index: 1, Type: 'Audio' as const }];
        const item: BaseItemDto = {
            Id: 'movie-2',
            MediaSources: [
                { Id: 'version-a', MediaStreams: firstStreams },
                { Id: 'version-b', MediaStreams: secondStreams }
            ]
        };

        cachePlaybackItems('user-1', [item]);

        const cached = getCachedPlaybackItem('user-1', 'movie-2');
        expect(cached).not.toBeNull();
        expect(cached?.MediaStreams).toEqual(firstStreams);
    });

    it('leaves existing MediaStreams untouched', () => {
        const existingStreams = [{ Index: 5, Type: 'Subtitle' as const }];
        const sourceStreams = [{ Index: 0, Type: 'Video' as const }];
        const item: BaseItemDto = {
            Id: 'movie-3',
            MediaStreams: existingStreams,
            MediaSources: [
                { Id: 'movie-3', MediaStreams: sourceStreams }
            ]
        };

        cachePlaybackItems('user-1', [item]);

        const cached = getCachedPlaybackItem('user-1', 'movie-3');
        expect(cached).not.toBeNull();
        expect(cached?.MediaStreams).toEqual(existingStreams);
    });
});
