import React, { type ChangeEvent, type FC, useCallback, useEffect, useRef } from 'react';
import AlphaPicker from 'components/alphaPicker/AlphaPickerComponent';
import Input from 'elements/emby-input/Input';
import globalize from 'lib/globalize';
import layoutManager from 'components/layoutManager';
import browser from 'scripts/browser';
import 'material-design-icons-iconfont';
import 'styles/flexstyles.scss';
import './searchfields.scss';

interface SearchFieldsProps {
    query: string,
    onSearch?: (query: string) => void
}

const SearchFields: FC<SearchFieldsProps> = ({
    onSearch = () => { /* no-op */ },
    query
}) => {
    const inputRef = useRef<HTMLInputElement>(null);

    const onAlphaPicked = useCallback((e: Event) => {
        const value = (e as CustomEvent).detail.value;
        const inputValue = inputRef.current?.value || '';

        if (value === 'backspace') {
            onSearch(inputValue.length ? inputValue.substring(0, inputValue.length - 1) : '');
        } else {
            onSearch(inputValue + value);
        }
    }, [onSearch]);

    const onChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
        onSearch(e.target.value);
    }, [ onSearch ]);

    useEffect(() => {
        if (!layoutManager.tv) return;

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key !== 'ArrowDown' && e.key !== 'Down' && e.keyCode !== 40) return;

            const active = document.activeElement as HTMLElement | null;
            if (!active) return;

            const page = inputRef.current?.closest('.page');
            if (!page) return;

            const alphaPicker = page.querySelector('.alphaPicker');
            const isFromInput = active === inputRef.current && !alphaPicker;
            let isFromBottomOfAlphaPicker = false;
            if (alphaPicker && alphaPicker.contains(active)) {
                const activeRect = active.getBoundingClientRect();
                const buttons = alphaPicker.querySelectorAll<HTMLElement>('button');
                isFromBottomOfAlphaPicker = !Array.from(buttons).some(
                    btn => btn.getBoundingClientRect().top > activeRect.bottom - 2
                );
            }
            if (!isFromInput && !isFromBottomOfAlphaPicker) return;

            const firstResult = page.querySelector<HTMLElement>('.searchResults .card[tabindex], .searchResults .card');
            if (firstResult && firstResult.offsetParent !== null) {
                e.preventDefault();
                e.stopPropagation();
                firstResult.focus();
            }
        };

        window.addEventListener('keydown', onKeyDown, true);
        return () => {
            window.removeEventListener('keydown', onKeyDown, true);
        };
    }, []);

    return (
        <div className='padded-left padded-right searchFields'>
            <div className='searchFieldsInner flex align-items-center justify-content-center'>
                <span className='searchfields-icon material-icons search' aria-hidden='true' />
                <div
                    className='inputContainer flex-grow'
                    style={{ marginBottom: 0 }}
                >
                    <Input
                        ref={inputRef}
                        id='searchTextInput'
                        className='searchfields-txtSearch'
                        type='text'
                        data-keyboard='true'
                        placeholder={globalize.translate('Search')}
                        autoComplete='off'
                        // eslint-disable-next-line jsx-a11y/no-autofocus
                        autoFocus
                        value={query}
                        onChange={onChange}
                    />
                </div>
            </div>
            {layoutManager.tv && !browser.tv
                && <AlphaPicker onAlphaPicked={onAlphaPicked} />
            }
        </div>
    );
};

export default SearchFields;
