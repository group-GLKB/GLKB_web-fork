import './index.css';
import './utils/axiosConfig'; // Import axios interceptor configuration
import { initSentry } from './utils/sentry';

import React, { Suspense, useEffect, useState } from 'react';

import { createRoot } from 'react-dom/client';
import {
  Helmet,
  HelmetProvider,
} from 'react-helmet-async';
import {
  BrowserRouter as Router,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';

// import SignupPage from './components/Auth/SignupPage';
// import ProtectedRoute from './components/Auth/ProtectedRoute';
import { AuthProvider, useAuth } from './components/Auth/AuthContext';
import HomePage from './components/HomePage';
import AppLayout from './components/Layout';
import ErrorBoundary from './components/Units/ErrorBoundary';
import {
  CHAT_HOME_PATH,
  CHAT_NEW_PATH,
  hasSeenAbout,
  shouldEnterChat,
} from './config/entryRoutes';
import { GRAPH_VIEWER_ENABLED, LITERATURE_REVIEW_ENABLED, OAUTH_CONNECT_ENABLED, SHOW_API_DOCS } from './config/features';
import { canonicalUrlFor, isIndexablePath, normalizeSeoPath } from './config/publicSeo';

/* Everything past the landing page and the chat is fetched when it is asked for.
 *
 * All of it used to be imported here, so one bundle carried every page and the libraries
 * behind them: the search page alone pulls cytoscape and six of its layout plugins, none of
 * which the chat touches. Pressing Enter on the home page cost ~600ms of blocked main thread
 * before a single frame of the answer, measured at 4x CPU throttle, and that is the moment the
 * reader notices most.
 *
 * HomePage and AppLayout stay eager — they ARE the first paint. So does LLMAgent, which
 * AppLayout mounts: deferring it would move its cost onto the click into chat, which is the
 * one place this is trying to make faster.
 */
const AboutPage = React.lazy(() => import('./components/AboutPage'));
const ContactPage = React.lazy(() => import('./components/ContactPage'));
const CitePage = React.lazy(() => import('./components/CitePage'));
const BlogPost = React.lazy(() => import('./components/Blog/BlogPost'));
const PrivacyPolicy = React.lazy(() => import('./components/PrivacyPolicy'));
const TermsOfService = React.lazy(() => import('./components/TermsOfService'));
const AccountPage = React.lazy(() => import('./components/AccountPage'));
// The team's review of readers' feedback; the backend lets only operators read it.
const FeedbackAdmin = React.lazy(() => import('./components/FeedbackAdmin'));
const ApiDocsPage = React.lazy(() => import('./components/ApiDocs'));
const ApiPage = React.lazy(() => import('./components/ApiPage'));
const LiteratureReview = React.lazy(() => import('./components/LiteratureReview'));
const LoginRedirect = React.lazy(() => import('./components/Auth/LoginRedirect'));
const VerifyCodePage = React.lazy(() => import('./components/Auth/VerifyCodePage'));
const DebugPage = React.lazy(() => import('./components/Debug'));
const History = React.lazy(() => import('./components/History'));
const Library = React.lazy(() => import('./components/Library'));
const MaintenancePage = React.lazy(() => import('./components/MaintenancePage'));
const ResultPage = React.lazy(() => import('./components/ResultPage'));
const GraphViewer = React.lazy(() => import('./components/GraphViewer'));
const AnswerGraphDemo = React.lazy(() => import('./components/AnswerGraph/Demo'));
const OAuthConsent = React.lazy(() => import('./components/OAuthConsent'));

const RESIZE_OBSERVER_NOISE = [
    'ResizeObserver loop limit exceeded',
    'ResizeObserver loop completed with undelivered notifications',
];

const isResizeObserverNoise = (message = '') => RESIZE_OBSERVER_NOISE.some((text) => message.includes(text));

if (typeof window !== 'undefined') {
    if (window.ResizeObserver) {
        const NativeResizeObserver = window.ResizeObserver;
        window.ResizeObserver = class ResizeObserver {
            constructor(callback) {
                this._observer = new NativeResizeObserver((entries, observer) => {
                    window.requestAnimationFrame(() => callback(entries, observer));
                });
            }

            observe(target, options) {
                this._observer.observe(target, options);
            }

            unobserve(target) {
                this._observer.unobserve(target);
            }

            disconnect() {
                this._observer.disconnect();
            }
        };
    }

    window.addEventListener('error', (event) => {
        if (isResizeObserverNoise(event?.message)) {
            event.stopImmediatePropagation();
            event.preventDefault();
        }
    }, true);

    window.onerror = (message) => {
        if (isResizeObserverNoise(String(message || ''))) {
            return true;
        }
        return false;
    };

    window.addEventListener('unhandledrejection', (event) => {
        const reasonMessage = String(event?.reason?.message || event?.reason || '');
        if (isResizeObserverNoise(reasonMessage)) {
            event.preventDefault();
        }
    }, true);
}

const initState = {
    searchType: ''
}

const MAINTENANCE_MODE = false;

function RouteSeoControl() {
    const location = useLocation();
    const pathname = normalizeSeoPath(location.pathname);
    const isIndexable = isIndexablePath(pathname);

    return (
        <Helmet>
            <meta
                name="robots"
                content={isIndexable ? 'index, follow' : 'noindex, nofollow'}
            />
            <link rel="canonical" href={canonicalUrlFor(pathname)} />
        </Helmet>
    );
}

/* `/` is About, the landing page. A signed-in reader who has seen it once and is ENTERING the
   site here goes straight on to the chat instead (config/entryRoutes.js). "Entering" is the
   router's first location: React Router keys it `default` when the page was loaded from outside
   rather than navigated to inside the app — so the sidebar's About still shows About.

   Whether About was seen is read once, when this mounts: About marks it on its own mount, and
   reading it on every render would send a reader who is looking at About on to the chat the
   next time anything re-rendered this. */
function RootRoute() {
    const location = useLocation();
    const { isAuthenticated, loading } = useAuth();
    const [seenAtEntry] = useState(hasSeenAbout);
    const isEntry = location.key === 'default';
    if (isEntry && seenAtEntry && !location.hash) {
        // Only this case depends on the session, so only it waits for the check.
        if (loading) return null;
        if (shouldEnterChat({ isAuthenticated, seenAbout: seenAtEntry, isEntry })) {
            return <Navigate to={`${CHAT_HOME_PATH}${location.search}`} state={location.state} replace />;
        }
    }
    return <AboutPage />;
}

/* About's old address. The hash rides along: /about#from-the-lab is linked from outside. */
function AboutRedirect() {
    const location = useLocation();
    return <Navigate to={`/${location.search}${location.hash}`} replace />;
}

// Create a wrapper component
function AppWithRoutes() {
    if (MAINTENANCE_MODE) {
        return (
            <HelmetProvider>
                <Suspense fallback={null}>
                <Routes>
                    <Route path="/about" element={<AboutPage />} />
                    <Route path="/debug" element={<DebugPage />} />
                    <Route path="*" element={<MaintenancePage />} />
                </Routes>
                </Suspense>
            </HelmetProvider>
        );
    }

    return (
        <HelmetProvider>
            <RouteSeoControl />
            {/* For the routes that sit OUTSIDE AppLayout. Anything inside it suspends against
                the boundary around that layout's Outlet, which keeps the Agent mounted. */}
            <Suspense fallback={null}>
            <Routes>
                <Route path="/debug" element={<DebugPage />} />
                {SHOW_API_DOCS ? (
                    <>
                        <Route path="/api-docs" element={<ApiDocsPage />} />
                        <Route path="/api-docs/:slug" element={<ApiDocsPage />} />
                    </>
                ) : (
                    <Route path="/api-docs/*" element={<Navigate to="/" replace />} />
                )}
                {/* An outside app (Claude, ChatGPT) asking to use the reader's account: glkb-backend's
                    /oauth/authorize sends the browser here. Standalone, like sign-in; behind
                    config/features.js OAUTH_CONNECT_ENABLED (on everywhere since 2026-12-17). */}
                <Route
                    path="/oauth/authorize"
                    element={OAUTH_CONNECT_ENABLED ? <OAuthConsent /> : <Navigate to="/" replace />}
                />
                <Route element={<AppLayout />}>
                    <Route path='/search' element={<ResultPage />} />
                    <Route path='/graph-viewer' element={GRAPH_VIEWER_ENABLED ? <GraphViewer /> : <Navigate to="/" replace />} />
                    <Route path='/demo/answer-graph' element={<AnswerGraphDemo />} />
                    <Route path="/" element={<RootRoute />} />
                    <Route path={CHAT_HOME_PATH} element={<HomePage />} />
                    <Route path="/about" element={<AboutRedirect />} />
                    <Route path="/contact" element={<ContactPage />} />
                    {/* GLKB Cite, the Mac app: what it is and the download (config/citeApp.js). */}
                    <Route path="/cite" element={<CitePage />} />
                    {/* The article list lives on About under "From the Lab". */}
                    <Route path="/blog" element={<Navigate to="/#from-the-lab" replace />} />
                    <Route path="/blog/:slug" element={<BlogPost />} />
                    <Route path="/privacy" element={<PrivacyPolicy />} />
                    <Route path="/terms" element={<TermsOfService />} />
                    <Route path="/api-page" element={<ApiPage />} />
                    {/* LLMAgent is mounted persistently by AppLayout; these routes only select it.
                        /chat/new is a conversation before the backend has given it an address. */}
                    <Route path={CHAT_NEW_PATH} element={null} />
                    {/* Each conversation has its own address, so a link opens it and a
                        reload keeps it. The id is the backend's `public_id` UUID. */}
                    <Route path="/chat/:publicId" element={null} />
                    {/* Literature Review: its own page and pipeline, behind a flag (config/features.js). */}
                    {LITERATURE_REVIEW_ENABLED ? (
                        <>
                            <Route path="/literature-review" element={<LiteratureReview />} />
                            <Route path="/literature-review/:publicId" element={<LiteratureReview />} />
                        </>
                    ) : (
                        <Route path="/literature-review/*" element={<Navigate to={CHAT_HOME_PATH} replace />} />
                    )}
                    <Route path="/history" element={<History />} />
                    <Route path="/library" element={<Library />} />
                    <Route path="/account" element={<AccountPage />} />
                    <Route path="/admin/feedback" element={<FeedbackAdmin />} />

                    {/* Authentication routes */}
                    <Route path="/login" element={<LoginRedirect />} />
                    <Route path="/verify-code" element={<VerifyCodePage />} />
                    {/* <Route path="/signup" element={<SignupPage />} /> */}
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
            </Routes>
            </Suspense>
        </HelmetProvider>
    );
}


/* The backstop. Message-level boundaries catch a broken card; anything that escapes them
   used to unmount the entire tree and leave a silent white page — transcript, sidebar and
   composer gone at once. Plain elements only: whatever crashed may be a UI library, and
   this screen must not depend on it. */
const rootFallback = (
    <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', minHeight: '60vh',
        fontFamily: 'system-ui, sans-serif', color: '#333', gap: '12px', padding: '24px',
    }}
    >
        <div style={{ fontSize: '18px', fontWeight: 600 }}>Something went wrong.</div>
        <div>The page hit an unexpected error. Reloading will pick up where the server is —
            answers being written are kept there and come back with the page.</div>
        <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
                padding: '8px 20px', fontSize: '14px', cursor: 'pointer',
                border: '1px solid #ccc', borderRadius: '6px', background: '#fff',
            }}
        >
            Reload
        </button>
    </div>
);

/* A prerendered public page keeps its root invisible while the app is about to send the visit
   elsewhere (scripts/prerender.cjs, `data-app-boot`): shown here, once the app has rendered — after
   its children's effects, so a redirect to the chat has already been taken. */
function ShowWhenRendered({ children }) {
    useEffect(() => {
        document.documentElement.removeAttribute('data-app-boot');
    }, []);
    return children;
}

initSentry();

const rootElement = document.getElementById('root');
rootElement.removeAttribute('data-public-html');
const root = createRoot(rootElement);
root.render(
    <ShowWhenRendered>
        <Router>
            <AuthProvider>
                <ErrorBoundary label="app root" fallback={rootFallback}>
                    <AppWithRoutes />
                </ErrorBoundary>
            </AuthProvider>
        </Router>
    </ShowWhenRendered>
);

