import { ItemFields } from '@jellyfin/sdk/lib/generated-client/models/item-fields';
import { HOME_IMAGE_TYPES, HOME_PREVIEW_FIELDS } from 'utils/homeFields';

export const QUERY_OPTIONS = {
    limit: 20,
    fields: [
        ItemFields.PrimaryImageAspectRatio,
        ItemFields.CanDelete,
        ItemFields.MediaSourceCount,
        ...HOME_PREVIEW_FIELDS
    ],
    enableImageTypes: HOME_IMAGE_TYPES,
    enableTotalRecordCount: false,
    imageTypeLimit: 1
};
