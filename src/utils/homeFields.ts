import { ItemFields } from '@jellyfin/sdk/lib/generated-client/models/item-fields';
import { ImageType } from '@jellyfin/sdk/lib/generated-client/models/image-type';

export const HOME_PREVIEW_FIELDS: ItemFields[] = [
    ItemFields.MediaSources,
    ItemFields.MediaStreams,
    ItemFields.Trickplay,
    ItemFields.Chapters,
    ItemFields.Overview,
    ItemFields.Taglines,
    ItemFields.OriginalTitle,
    ItemFields.LocalTrailerCount,
    ItemFields.RemoteTrailers,
    ItemFields.Genres,
    ItemFields.Studios,
    ItemFields.Tags,
    ItemFields.AirTime,
    // The server needs ProviderIds loaded to build ExternalUrls
    ItemFields.ProviderIds,
    ItemFields.ExternalUrls
];

export const HOME_PREVIEW_FIELDS_CSV = HOME_PREVIEW_FIELDS.join(',');

export const HOME_IMAGE_TYPES: ImageType[] = [
    ImageType.Primary,
    ImageType.Backdrop,
    ImageType.Thumb,
    ImageType.Logo
];

export const HOME_IMAGE_TYPES_CSV = HOME_IMAGE_TYPES.join(',');

export const CONTINUE_WATCHING_FIELDS_CSV = [
    'PrimaryImageAspectRatio',
    'DateCreated',
    'Path',
    'MediaSourceCount',
    ...HOME_PREVIEW_FIELDS
].join(',');

export const SHARED_TRENDING_FIELDS = [
    'PrimaryImageAspectRatio',
    'BasicSyncInfo',
    'ProductionYear',
    'RunTimeTicks',
    'UserData',
    'OfficialRating',
    'CommunityRating',
    'SeriesName',
    'SeriesId',
    'ParentIndexNumber',
    'IndexNumber',
    'PlaybackPositionTicks',
    ...HOME_PREVIEW_FIELDS
].join(',');
