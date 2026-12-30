import Alert from '@mui/material/Alert/Alert';
import AlertTitle from '@mui/material/AlertTitle/AlertTitle';
import Box from '@mui/material/Box/Box';
import Paper from '@mui/material/Paper/Paper';
import Typography from '@mui/material/Typography/Typography';
import React, { type FC } from 'react';

export interface ErrorAlertProps {
    error: Error
}

const ErrorAlert: FC<ErrorAlertProps> = ({ error }) => {
    return (
        <Alert severity='error'>
            <AlertTitle>
                {error.name}
            </AlertTitle>

            <Typography>
                {error.message}
            </Typography>

            {error.stack && (
                <Paper
                    variant='outlined'
                    sx={{
                        marginTop: 1,
                        backgroundColor: 'transparent'
                    }}
                >
                    <Box
                        component='pre'
                        sx={{
                            overflow: 'auto',
                            margin: 2,
                            maxHeight: '25rem' // 20 lines
                        }}
                    >
                        {error.stack}
                    </Box>
                </Paper>
            )}
        </Alert>
    );
};

export default ErrorAlert;
