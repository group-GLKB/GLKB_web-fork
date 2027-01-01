import './scoped.css';

import React, {
  Suspense,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react';

import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';

import { Add as AddIcon } from '@mui/icons-material';

import logoIcon from '../../img/GLKB_logo_icon.png';
import logoWordmark from '../../img/navbar/logo.png';
import { ReactComponent as SidebarLeftIcon } from '../../img/navbar/sidebar.left.svg';
import { ABOUT_PATH, CHAT_HOME_PATH, isConversationPath } from '../../config/entryRoutes';
import { isRunActive } from '../../service/activeRun';
import { trackGtagEvent } from '../../utils/gtag';
import LoginModal from '../Auth/LoginModal';
import ReferralNotices from '../Referral/ReferralNotices';
import Suggestions from '../Suggestions';
import PersistentAgentSurface from './PersistentAgentSurface';
import NavBarWhite from '../Units/NavBarWhite';

const SIDEBAR_OPEN_EVENT = 'glkb-open-sidebar';
const MOBILE_HEADER_NEW_CHAT_EVENT = 'glkb-mobile-header-new-chat';
const MOBILE_HEADER_VISIBILITY_EVENT = 'glkb-mobile-header-visibility';

const isPhoneViewport = () => window.matchMedia('(max-width: 767px)').matches;

const getPageTitleByPath = (pathname) => {
    if (pathname === '/') return 'GLKB: Genomic Literature Knowledge Base';
    if (pathname === CHAT_HOME_PATH || isConversationPath(pathname)) return 'AI Chat | GLKB';
    if (pathname.startsWith('/api-page')) return 'API | GLKB';
    if (pathname.startsWith('/account')) return 'Settings | GLKB';
    if (pathname.startsWith('/admin/feedback')) return 'Feedback review | GLKB';
    if (pathname.startsWith('/privacy')) return 'Privacy Policy | GLKB';
    if (pathname.startsWith('/terms')) return 'Terms of Service | GLKB';
    if (pathname.replace(/\/+$/, '') === '/contact') return 'Contact Us | GLKB';
    if (pathname.replace(/\/+$/, '') === '/cite') return 'GLKB Cite for Mac | GLKB';
    if (pathname.startsWith('/blog')) return 'Our Blog | GLKB';
    if (pathname.startsWith('/search')) return 'Search | GLKB';
    if (pathname.startsWith('/history')) return 'History | GLKB';
    if (pathname.startsWith('/library')) return 'Library | GLKB';
    if (pathname.startsWith('/login')) return 'Login | GLKB';
    if (pathname.startsWith('/verify-code')) return 'Verify Code | GLKB';
    return 'GLKB';
};

const AppLayout = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const [isPhoneDevice, setIsPhoneDevice] = useState(isPhoneViewport);
    const [isMobileHeaderHidden, setIsMobileHeaderHidden] = useState(false);
    // About is the landing page at `/` (/about only redirects there)
    const isAboutPage = location.pathname === '/' || location.pathname.startsWith('/about');
    const isBlogPage = location.pathname.startsWith('/blog');
    // Contact and the GLKB Cite download page: marketing pages with the site's own nav and footer.
    const isContactPage = ['/contact', '/cite'].includes(location.pathname.replace(/\/+$/, ''));
    // the legal notices stand on their own, as About and the blog do
    const isLegalPage = location.pathname.startsWith('/privacy')
        || location.pathname.startsWith('/terms');
    const isAccountPage = location.pathname.startsWith('/account');
    // a conversation, not the chat home at /chat — that one is an ordinary routed page
    const isChatPage = isConversationPath(location.pathname);
    // A Literature Review page has a phone header of its own (back, its step, its progress).
    const isLiteratureReviewPage = location.pathname.startsWith('/literature-review');
    // Desktop Settings has its own section rail, so a second permanent app rail
    // would duplicate it. On phones that section rail is intentionally hidden;
    // keep the app's temporary drawer mounted so the mobile header menu is live.
    const hideSidebar = isAboutPage || isBlogPage || isLegalPage || isContactPage
        || (isAccountPage && !isPhoneDevice);
    const showMobileHeader = isPhoneDevice && !isAboutPage && !isBlogPage && !isLegalPage && !isContactPage
        && !isLiteratureReviewPage && !isMobileHeaderHidden;

    useLayoutEffect(() => {
        document.title = getPageTitleByPath(location.pathname);
    }, [location.pathname]);

    /**
     * A conversation keeps running while the reader moves around the app, so
     * nothing warns on navigation any more. Closing the tab does end it, and
     * that can be done from any page — which is why this lives here rather than
     * in the chat, which is mounted on one route only.
     */
    useEffect(() => {
        const onBeforeUnload = (event) => {
            if (!isRunActive()) return undefined;
            event.preventDefault();
            event.returnValue = '';
            return '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, []);

    useEffect(() => {
        const evaluateIsPhone = () => {
            setIsPhoneDevice(isPhoneViewport());
        };

        evaluateIsPhone();
        window.addEventListener('resize', evaluateIsPhone);
        return () => {
            window.removeEventListener('resize', evaluateIsPhone);
        };
    }, []);

    useEffect(() => {
        const handleMobileHeaderVisibility = (event) => {
            setIsMobileHeaderHidden(Boolean(event?.detail?.hidden));
        };

        window.addEventListener(MOBILE_HEADER_VISIBILITY_EVENT, handleMobileHeaderVisibility);
        return () => {
            window.removeEventListener(MOBILE_HEADER_VISIBILITY_EVENT, handleMobileHeaderVisibility);
        };
    }, []);

    useEffect(() => {
        setIsMobileHeaderHidden(false);
    }, [location.pathname]);

    return (
        <>
            {showMobileHeader && (
                /* The phone design: the sidebar on the left, the logo in the middle, a new chat
                   on the right. */
                <header className="app-mobile-header">
                    <button
                        type="button"
                        className="app-mobile-header-context"
                        aria-label="Open sidebar"
                        onClick={() => {
                            trackGtagEvent('mobile_header_sidebar_open_click', { source: 'layout_header' });
                            window.dispatchEvent(new CustomEvent(SIDEBAR_OPEN_EVENT));
                        }}
                    >
                        <SidebarLeftIcon style={{ width: 22, height: 17 }} />
                    </button>
                    {/* The logo opens About, GLKB's own page. */}
                    <Link to={ABOUT_PATH} className="app-mobile-header-logo-link" aria-label="About GLKB" onClick={() => trackGtagEvent('nav_logo_click', { action: 'go_about', source: 'mobile_header' })}>
                        <img src={logoIcon} alt="" className="app-mobile-header-logo-icon" />
                        <img src={logoWordmark} alt="GLKB" className="app-mobile-header-logo-wordmark" />
                    </Link>
                    <button
                        type="button"
                        className="app-mobile-header-new-chat"
                        aria-label="New Chat"
                        onClick={() => {
                            trackGtagEvent('mobile_header_new_chat_click', { source: 'layout_header' });
                            if (isChatPage) {
                                window.dispatchEvent(new CustomEvent(MOBILE_HEADER_NEW_CHAT_EVENT));
                            } else if (location.pathname === CHAT_HOME_PATH) {
                                // Already a new chat: put the reader in its box.
                                document.querySelector('.llm-searchbar textarea')?.focus();
                            } else {
                                navigate(CHAT_HOME_PATH);
                            }
                        }}
                    >
                        <AddIcon sx={{ fontSize: 24 }} />
                    </button>
                </header>
            )}
            {!hideSidebar && (
                <NavBarWhite hideCompactRail={showMobileHeader || isMobileHeaderHidden || isLiteratureReviewPage} />
            )}
            <div className={`app-layout-content${showMobileHeader ? ' has-mobile-header' : ''}`}>
                {/*
                  The Agent owns live SSE/XHR callbacks and a large amount of in-flight state.
                  Mount it once with the app shell instead of once with the /chat route: route
                  changes now hide its view but cannot tear down the request or its state. This
                  covers ordinary chat and Investigate with the same lifecycle.
                */}
                <PersistentAgentSurface active={isChatPage}>
                    {/* The boundary sits HERE, around the routed page only, and not around the
                        whole router. A lazy page suspending inside a boundary that also
                        contained the Agent would hide the Agent's view along with it — the one
                        thing this layout exists to keep alive. `null` rather than a spinner:
                        these chunks come off the same origin and a flashed placeholder reads
                        worse than the half-beat it replaces. */}
                    <Suspense fallback={null}>
                        <Outlet />
                    </Suspense>
                </PersistentAgentSurface>
            </div>
            {/* Sign-in lives in an overlay so it can appear over any page. */}
            <LoginModal />
            {/* An invite link's banner and the welcome after it pays out, on any page. */}
            <ReferralNotices />
            {/* "Suggestions", opened from the sidebar, Settings or the site footer. */}
            <Suggestions />
        </>
    );
};

export default AppLayout;
