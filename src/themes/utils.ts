import { type ColorSystemOptions, extendTheme } from '@mui/material/styles';
import merge from 'lodash-es/merge';

import { DEFAULT_COLOR_SCHEME } from './_base/theme';

let defaultMuiTheme: ReturnType<typeof extendTheme> | undefined;

/** The default built-in MUI theme. Building it is slow on old TVs, and only the custom color schemes need it. */
const getDefaultMuiTheme = () => {
    defaultMuiTheme ??= extendTheme({
        // @ts-expect-error The default theme does not include our custom color schemes
        colorSchemes: { dark: true, light: true }
    });
    return defaultMuiTheme;
};

/**
 * Default color schemes ('dark' or 'light') will automatically be merged with MUI's corresponding default color
 * scheme. For custom schemes, we need to merge these manually.
 */
export const buildCustomColorScheme = (options: ColorSystemOptions) =>
    merge<ColorSystemOptions, ColorSystemOptions | undefined, ColorSystemOptions, ColorSystemOptions>(
        {},
        options.palette?.mode === 'light' ? getDefaultMuiTheme().colorSchemes.light : getDefaultMuiTheme().colorSchemes.dark,
        DEFAULT_COLOR_SCHEME,
        options
    );
