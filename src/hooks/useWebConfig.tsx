import React, { type FC, type PropsWithChildren, createContext, useContext } from 'react';

import type { WebConfig } from '../types/webConfig';
import defaultConfig from '../config.json';

export const WebConfigContext = createContext<WebConfig>(defaultConfig);
export const useWebConfig = () => useContext(WebConfigContext);

export const WebConfigProvider: FC<PropsWithChildren<unknown>> = ({ children }) => (
    <WebConfigContext.Provider value={defaultConfig}>
        {children}
    </WebConfigContext.Provider>
);
