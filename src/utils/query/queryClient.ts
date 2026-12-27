import { QueryCache, QueryClient } from '@tanstack/react-query';
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';
import { get, set, del } from 'idb-keyval';

import { isLowPerf } from 'utils/lowPerf';
import { getTimeSinceInput } from 'utils/scheduling';

// TODO: Move this file to lib/query

/** HTTP status code for unauthorized requests. */
const HTTP_UNAUTHORIZED = 401;
/** Maximum garbage collection time. Set to 24 hours for persistence. */
const MAX_GC_TIME = 24 * 60 * 60 * 1000;
/** Maximum stale time. Set to 1 minute for query reuse. */
const MAX_STALENESS = 60 * 1000;
/** Maximum number of retries for failed queries. */
const MAX_RETRIES = 2;

// NOTE: queryClient needs to be defined before the QueryCache so that it can be used in the onError callback.
// eslint-disable-next-line prefer-const
export let queryClient: QueryClient;

/** Query cache for handling query errors and side effects. */
const queryCache = new QueryCache({
    onError: (error, { queryKey }) => {
        if (!queryClient) return;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const requestError = error as any;
        const status = requestError?.response?.status || requestError?.status || requestError?.statusCode;
        if (status === HTTP_UNAUTHORIZED) {
            try {
                // If a query fails due to authorization, cancel it and remove it from the cache to prevent showing
                // unauthorized data.
                void queryClient.cancelQueries({ queryKey });
                queryClient.setQueryData(queryKey, null);
            } catch (e) {
                console.warn('[QueryCache] failed to remove unauthorized data', e);
            }
        }
    }
});

queryClient = new QueryClient({
    queryCache,
    defaultOptions: {
        mutations: {
            networkMode: 'always' // network connection is not required if running on localhost
        },
        queries: {
            gcTime: MAX_GC_TIME,
            networkMode: 'always', // network connection is not required if running on localhost
            staleTime: MAX_STALENESS,
            retry: (failureCount, error) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const requestError = error as any;
                const status = requestError?.response?.status || requestError?.status || requestError?.statusCode;
                // Don't retry if unauthorized
                if (status === HTTP_UNAUTHORIZED) return false;
                return failureCount < MAX_RETRIES;
            }
        }
    }
});

const LOW_PERF_PERSIST_INTERVAL = 30 * 1000;
/** Saving blocks the page for a moment, so wait until the user has stopped pressing keys. */
const LOW_PERF_IDLE_TIME = 5 * 1000;

/** Create an IndexedDB persister for react-query-persist-client. Uses idb-keyval for simplicity. */
const createIDBPersister = (idbValidKey: IDBValidKey = 'query-cache') => {
    let pendingClient: PersistedClient | null = null;
    let persistTimer: ReturnType<typeof setTimeout> | null = null;
    let lastPersistTime = 0;

    const flush = () => {
        if (persistTimer) {
            clearTimeout(persistTimer);
            persistTimer = null;
        }
        const clientToSave = pendingClient;
        pendingClient = null;
        if (clientToSave) {
            lastPersistTime = Date.now();
            void set(idbValidKey, clientToSave);
        }
    };

    const scheduleIdleFlush = () => {
        const idleTime = getTimeSinceInput();
        if (idleTime < LOW_PERF_IDLE_TIME) {
            persistTimer = setTimeout(scheduleIdleFlush, LOW_PERF_IDLE_TIME - idleTime);
            return;
        }

        persistTimer = null;
        if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(() => flush(), { timeout: 5000 });
        } else {
            setTimeout(flush, 0);
        }
    };

    if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden' && pendingClient) {
                flush();
            }
        });
    }

    return {
        persistClient: async (client: PersistedClient) => {
            if (!isLowPerf()) {
                await set(idbValidKey, client);
                return;
            }
            pendingClient = client;
            if (!persistTimer) {
                const delay = Math.max(0, LOW_PERF_PERSIST_INTERVAL - (Date.now() - lastPersistTime));
                persistTimer = setTimeout(scheduleIdleFlush, delay);
            }
        },
        restoreClient: () => {
            return get<PersistedClient>(idbValidKey);
        },
        removeClient: async () => {
            pendingClient = null;
            if (persistTimer) {
                clearTimeout(persistTimer);
                persistTimer = null;
            }
            await del(idbValidKey);
        }
    } satisfies Persister;
};

export const persister = createIDBPersister('jellyfin-query-cache');
