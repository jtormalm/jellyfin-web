import React, { type FC, memo, useEffect, useMemo, useState } from 'react';
import { useSearchItems } from '../api/useSearchItems';
import globalize from 'lib/globalize';
import Loading from 'components/loading/LoadingComponent';
import SearchResultsRow from './SearchResultsRow';
import { CardShape } from 'components/cardbuilder/utils/shape';
import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import { Section } from '../types';
import { Link } from 'react-router-dom';
import { isLowPerf } from 'utils/lowPerf';
import { runInSteps } from 'utils/scheduling';

/** The number of rows to show right away on slow devices. The others start below the screen. */
const FIRST_ROWS_LOW_PERF = 2;

interface SearchResultsRowsProps {
    sections: Section[];
    children?: React.ReactNode;
}

/** The rows, followed by the children once all rows are there. */
const SearchResultsRows: FC<SearchResultsRowsProps> = ({ sections, children }) => {
    const [ visibleRows, setVisibleRows ] = useState(isLowPerf() ? FIRST_ROWS_LOW_PERF : Infinity);
    const isComplete = visibleRows >= sections.length;

    useEffect(() => {
        if (isComplete) return;

        // One row per step, starting over from the current row when the sections change
        let isCurrent = true;
        runInSteps([ () => setVisibleRows(visibleRows + 1) ], () => isCurrent);
        return () => {
            isCurrent = false;
        };
    }, [ isComplete, visibleRows ]);

    // The options have to stay the same object, or every render builds all cards again
    const rows = useMemo(() => sections.map(section => (
        <SearchResultsRow
            key={section.title}
            title={globalize.translate(section.title)}
            items={section.items}
            cardOptions={{
                shape: CardShape.AutoOverflow,
                scalable: true,
                showTitle: true,
                overlayText: false,
                centerText: true,
                allowBottomPadding: false,
                ...section.cardOptions
            }}
        />
    )), [ sections ]);

    return (
        <div className={'searchResults padded-top padded-bottom-page'}>
            {rows.slice(0, visibleRows)}
            {isComplete && children}
        </div>
    );
};

interface SearchResultsProps {
    parentId?: string;
    collectionType?: CollectionType;
    query?: string;
}

/*
 * React component to display search result rows for global search and library view search
 */
const SearchResults: FC<SearchResultsProps> = ({
    parentId,
    collectionType,
    query
}) => {
    const trimmedQuery = query?.trim() || '';
    const { data, isPending } = useSearchItems(parentId, collectionType, trimmedQuery);

    if (isPending) return <Loading />;

    const requestUrl = `https://mer.jellyfin.nu/search?query=${encodeURIComponent(trimmedQuery)}`;

    const renderRequestBanner = () => {
        if (!trimmedQuery) return null;

        return (
            <div className='searchRequestBanner'>
                <p className='searchRequestText'>
                    Can&apos;t find what you&apos;re looking for?
                </p>
                <a
                    className='searchRequestButton'
                    href={requestUrl}
                    target='_blank'
                    rel='noopener noreferrer'
                >
                    <span className='material-icons add' aria-hidden='true' />
                    <span>Request it</span>
                </a>
            </div>
        );
    };

    if (!data?.length) {
        return (
            <>
                <div className='noItemsMessage centerMessage'>
                    {globalize.translate('SearchResultsEmpty', query)}
                    {collectionType && (
                        <div>
                            <Link
                                className='emby-button'
                                to={`/search?query=${encodeURIComponent(query || '')}`}
                            >{globalize.translate('RetryWithGlobalSearch')}</Link>
                        </div>
                    )}
                </div>
                {renderRequestBanner()}
            </>
        );
    }

    return (
        <SearchResultsRows key={trimmedQuery} sections={data}>
            {renderRequestBanner()}
        </SearchResultsRows>
    );
};

export default memo(SearchResults);
