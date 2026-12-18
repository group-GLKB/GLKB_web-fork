import './scoped.css';

import React, { useEffect, useRef, useState } from 'react';

import { useLocation, useNavigate } from 'react-router-dom';

import CloseIcon from '@mui/icons-material/Close';

import { fetchUsage } from '../../service/credits';
import {
    checkReferralCode,
    clearReferralCode,
    referralCodeFromSearch,
    searchWithoutReferral,
    storeReferralCode,
} from '../../service/referrals';
import { trackGtagEvent } from '../../utils/gtag';
import { useAuth } from '../Auth/AuthContext';

const WELCOME_MS = 6000;

const credits = (n) => (Number.isFinite(n) ? `${n.toLocaleString('en-US')} ` : '');

/**
 * The invite link's two moments, mounted once by the app layout so they hold on any page:
 *
 *   arriving   `?ref=CODE` on any address, signed out: keep the code for sign-in, check it (which
 *              plants the guest cookie the backend needs), and if it is good offer the sign-up
 *              bonus. Signed in, the link is ignored: an existing account cannot use a code.
 *   signed up  the sign-in that paid the bonus (AuthContext `referralWelcome`) says so, once.
 *
 * The banner never names the inviter — the check does not say whose code it is.
 */
const ReferralNotices = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const {
        isAuthenticated,
        loading,
        openLoginModal,
        isLoginModalOpen,
        referralWelcome,
        dismissReferralWelcome,
    } = useAuth();
    const [offer, setOffer] = useState(null); // { inviteeCredits }
    const handled = useRef('');

    useEffect(() => {
        if (loading) return;
        const code = referralCodeFromSearch(location.search);
        if (!code || isAuthenticated || handled.current === code) return;
        handled.current = code;

        storeReferralCode(code);
        // The address is shared and bookmarked; the code is kept, so it can go.
        navigate(
            { pathname: location.pathname, search: searchWithoutReferral(location.search), hash: location.hash },
            { replace: true, state: location.state },
        );
        checkReferralCode(code).then((result) => {
            if (!result) return; // unreachable: keep the code, the sign-in will judge it
            trackGtagEvent('referral_landing', { valid: result.valid });
            if (result.valid) {
                setOffer({ inviteeCredits: result.inviteeCredits });
            } else {
                clearReferralCode();
            }
        });
    }, [loading, isAuthenticated, location, navigate]);

    useEffect(() => {
        if (isAuthenticated) setOffer(null);
    }, [isAuthenticated]);

    useEffect(() => {
        if (!referralWelcome) return undefined;
        // The bonus is in the balance now; tell whoever shows it.
        fetchUsage({ isAuthenticated: true });
        const timeoutId = window.setTimeout(dismissReferralWelcome, WELCOME_MS);
        return () => window.clearTimeout(timeoutId);
    }, [referralWelcome, dismissReferralWelcome]);

    return (
        <>
            {/* Not over the sign-in itself: the overlay, or the code page it hands on to. */}
            {offer && !isAuthenticated && !isLoginModalOpen && !location.pathname.startsWith('/verify-code') ? (
                <div className="referral-banner" role="region" aria-label="Invitation">
                    <p className="referral-banner-text">
                        A friend invited you to GLKB. Sign up and get
                        {' '}<strong>{credits(offer.inviteeCredits)}bonus credits</strong> with your first question.
                    </p>
                    <div className="referral-banner-actions">
                        <button
                            type="button"
                            className="referral-banner-cta"
                            onClick={() => {
                                trackGtagEvent('referral_banner_signup_click');
                                openLoginModal();
                            }}
                        >
                            Sign up
                        </button>
                        <button
                            type="button"
                            className="referral-banner-close"
                            aria-label="Dismiss"
                            onClick={() => setOffer(null)}
                        >
                            <CloseIcon fontSize="small" />
                        </button>
                    </div>
                </div>
            ) : null}
            {referralWelcome ? (
                <div className="referral-welcome" role="status">
                    {referralWelcome.pending
                        ? <>Welcome to GLKB! You&apos;ll get {credits(referralWelcome.credits)}bonus credits once your first question is answered.</>
                        : <>Welcome to GLKB! You got {credits(referralWelcome.credits)}bonus credits.</>}
                </div>
            ) : null}
        </>
    );
};

export default ReferralNotices;
