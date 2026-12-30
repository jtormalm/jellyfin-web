import Box from '@mui/material/Box/Box';
import classNames from 'classnames';
import React, { type FC, lazy, Suspense, useEffect } from 'react';
import { useRouteError } from 'react-router-dom';

import loading from 'components/loading/loading';
import Page from 'components/Page';

import type { ErrorAlertProps } from './ErrorAlert';

const PlainErrorAlert: FC<ErrorAlertProps> = ({ error }) => <pre>{error.stack || error.message}</pre>;

// Loaded when needed to keep it out of the startup. It might be missing if the error is a connection problem.
const ErrorAlert = lazy(() => import('./ErrorAlert').catch(() => ({ default: PlainErrorAlert })));

interface ErrorBoundaryParams {
    pageClasses?: string[]
}

const ErrorBoundary: FC<ErrorBoundaryParams> = ({
    pageClasses = [ 'libraryPage' ]
}) => {
    const error = useRouteError() as Error;

    useEffect(() => {
        loading.hide();
    }, []);

    return (
        <Page
            id='errorBoundary'
            className={classNames('mainAnimatedPage', pageClasses)}
        >
            <Box className='content-primary'>
                <Suspense fallback={null}>
                    <ErrorAlert error={error} />
                </Suspense>
            </Box>
        </Page>
    );
};

export default ErrorBoundary;
