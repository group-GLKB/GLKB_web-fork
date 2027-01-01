/**
 * Suggestions, from any page (2026-12-27): the dialog and its "saved" message, mounted once by the
 * app layout. The sidebar, Settings and the site footer open it (utils/suggestions.js).
 *
 * A suggestion belongs to an account (the team answers it, and useful ones earn credits), so a
 * signed-out reader is asked to sign in first.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Snackbar } from '@mui/material';
import { useLocation } from 'react-router-dom';

import { SUGGESTIONS_ENABLED } from '../../config/features';
import { trackGtagEvent } from '../../utils/gtag';
import { SUGGESTIONS_OPEN_EVENT, suggestionPage } from '../../utils/suggestions';
import { useAuth } from '../Auth/AuthContext';
import SuggestionDialog from './SuggestionDialog';

export const SUGGESTION_SIGN_IN_REASON = 'Sign in to send a suggestion. It’s free.';

export default function Suggestions() {
    const { isAuthenticated, openLoginModal } = useAuth();
    const { pathname } = useLocation();
    const [open, setOpen] = useState(false);
    const [saved, setSaved] = useState(false);
    const [savedText, setSavedText] = useState('');

    const onOpen = useRef(null);
    onOpen.current = () => {
        trackGtagEvent('suggestion_open', { signed_in: isAuthenticated });
        if (isAuthenticated) setOpen(true);
        else openLoginModal(SUGGESTION_SIGN_IN_REASON);
    };
    useEffect(() => {
        if (!SUGGESTIONS_ENABLED) return undefined;
        const handle = () => onOpen.current();
        window.addEventListener(SUGGESTIONS_OPEN_EVENT, handle);
        return () => window.removeEventListener(SUGGESTIONS_OPEN_EVENT, handle);
    }, []);

    const closeSaved = (_, reason) => { if (reason !== 'clickaway') setSaved(false); };

    return (
        <>
            <SuggestionDialog
                open={open}
                page={suggestionPage(pathname)}
                onClose={() => setOpen(false)}
                onSubmitted={({ text }) => { setOpen(false); setSavedText(text); setSaved(true); }}
            />
            <Snackbar
                open={saved}
                autoHideDuration={3000}
                onClose={closeSaved}
                anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
            >
                <Alert severity="success" variant="filled" onClose={closeSaved} sx={{ width: '100%' }}>
                    {savedText}
                </Alert>
            </Snackbar>
        </>
    );
}
