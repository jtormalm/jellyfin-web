import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDebounceValue } from 'usehooks-ts';

/**
 * A hook for a text field that is stored in a URL search parameter. The URL only changes when the user stops typing,
 * because every change makes the router and everything that uses it render again.
 * @param param The search parameter name.
 * @param delay Time in milliseconds without changes before the value is stored.
 * @returns The current value, a function to change it, and the value that is in (or on its way to) the URL.
 */
const useDebouncedSearchParam = (
    param: string,
    delay: number
): [ string, Dispatch<SetStateAction<string>>, string ] => {
    const [ searchParams, setSearchParams ] = useSearchParams();
    const urlValue = searchParams.get(param) || '';
    const [ value, setValue ] = useState(urlValue);
    const [ debouncedValue ] = useDebounceValue(value, delay);
    // Our own updates that are not in the URL yet, oldest first
    const pendingValues = useRef<string[]>([]);
    const lastUrlValue = useRef(urlValue);

    useEffect(() => {
        if (urlValue === lastUrlValue.current) return;
        lastUrlValue.current = urlValue;

        // On slow devices our own updates can arrive late, when the user has already typed more
        const index = pendingValues.current.indexOf(urlValue);
        if (index >= 0) {
            pendingValues.current = pendingValues.current.slice(index + 1);
        } else {
            pendingValues.current = [];
            setValue(urlValue);
        }
    }, [ urlValue ]);

    const lastDebouncedValue = useRef(debouncedValue);

    useEffect(() => {
        if (debouncedValue === lastDebouncedValue.current) return;
        lastDebouncedValue.current = debouncedValue;

        const pending = pendingValues.current;
        const newestValue = pending.length ? pending[pending.length - 1] : lastUrlValue.current;
        if (debouncedValue === newestValue) return;

        pending.push(debouncedValue);
        setSearchParams(params => {
            if (debouncedValue) {
                params.set(param, debouncedValue);
            } else {
                params.delete(param);
            }
            return params;
        }, { replace: true });
    }, [ debouncedValue, param, setSearchParams ]);

    return [ value, setValue, debouncedValue ];
};

export default useDebouncedSearchParam;
