import { type ColorSystemOptions, createTheme, type SupportedColorScheme, type Theme } from '@mui/material/styles';
import { useSyncExternalStore } from 'react';

import { EventType } from 'constants/eventType';
import Events, { type Event } from 'utils/events';
import { isLowPerf } from 'utils/lowPerf';

import { DEFAULT_THEME_OPTIONS } from './_base/theme';
import getAppletv from './appletv';
import getBlueradiance from './blueradiance';
import dark from './dark';
import light from './light';
import getPurplehaze from './purplehaze';
import getWmc from './wmc';

const DEFAULT_SCHEME = 'dark';

const COLOR_SCHEMES: Record<string, () => ColorSystemOptions> = {
    appletv: getAppletv,
    blueradiance: getBlueradiance,
    dark: () => dark,
    light: () => light,
    purplehaze: getPurplehaze,
    wmc: getWmc
};

/** Creates the default theme containing the requested color scheme variants. */
export const createAppTheme = (schemes: string[]): Theme => createTheme({
    cssVariables: {
        cssVarPrefix: 'jf',
        colorSchemeSelector: '[data-theme="%s"]',
        disableCssColorScheme: true
    },
    defaultColorScheme: DEFAULT_SCHEME,
    ...DEFAULT_THEME_OPTIONS,
    colorSchemes: Object.fromEntries(
        schemes.map(name => [ name, COLOR_SCHEMES[name]() ])
    ) as Record<SupportedColorScheme, ColorSystemOptions>
});

// Every color scheme makes the app start slower on old TVs, so add the others there when they are first used
let schemes = isLowPerf() ? [ DEFAULT_SCHEME ] : Object.keys(COLOR_SCHEMES);
let appTheme = createAppTheme(schemes);
const listeners = new Set<() => void>();

Events.on(document, EventType.THEME_CHANGE, (_e: Event, id: string) => {
    if (schemes.includes(id) || !COLOR_SCHEMES[id]) return;

    schemes = [ ...schemes, id ];
    appTheme = createAppTheme(schemes);
    listeners.forEach(listener => {
        listener();
    });
});

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

const getAppTheme = () => appTheme;

/** The MUI theme of the app. It changes when a color scheme is added. */
export const useAppTheme = () => useSyncExternalStore(subscribe, getAppTheme);
