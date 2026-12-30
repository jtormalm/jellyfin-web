import { ItemFields } from '@jellyfin/sdk/lib/generated-client/models/item-fields';
import { HOME_IMAGE_TYPES, HOME_PREVIEW_FIELDS } from 'utils/homeFields';
import { isLowPerf } from 'utils/lowPerf';

const CARD_FIELDS = [
    ItemFields.PrimaryImageAspectRatio,
    ItemFields.CanDelete,
    ItemFields.MediaSourceCount
];

/** The fields for the cards and for the details page. */
export const ALL_FIELDS = [ ...CARD_FIELDS, ...HOME_PREVIEW_FIELDS ];

export const QUERY_OPTIONS = {
    limit: 20,
    // The fields for the details page make the response several times as slow, so slow devices load them afterwards
    fields: isLowPerf() ? CARD_FIELDS : ALL_FIELDS,
    enableImageTypes: HOME_IMAGE_TYPES,
    enableTotalRecordCount: false,
    imageTypeLimit: 1
};
