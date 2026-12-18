/**
 * Browser error reporting (Sentry), loaded from Sentry's CDN when a DSN is configured.
 *
 * The loader was added to public/index.html in March 2026 (0c8f9c2) and dropped when the page's
 * head was rewritten for Google Tag Manager, so from April nothing was reported: `window.Sentry`
 * was always undefined and every browser error was lost (prod report 2026-12-15). It now lives
 * here, keyed on REACT_APP_SENTRY_DSN (set in .env.production; a build without it reports
 * nothing, which is what a developer's machine wants).
 *
 * The bundle registers the global error and unhandled-rejection handlers itself; the API's 5xx
 * (utils/axiosConfig.js) and what the ErrorBoundary contains are reported through
 * `captureException` below. Before the bundle has loaded, a call is a no-op.
 */
import { isProductionSite } from '../config/features';

const SENTRY_BUNDLE_URL = 'https://browser.sentry-cdn.com/10.42.0/bundle.min.js';

let started = false;

export const initSentry = (dsn = process.env.REACT_APP_SENTRY_DSN) => {
    if (started || !dsn || typeof document === 'undefined') return false;
    started = true;
    const script = document.createElement('script');
    script.src = SENTRY_BUNDLE_URL;
    script.crossOrigin = 'anonymous';
    script.async = true;
    script.onload = () => {
        try {
            window.Sentry?.init({
                dsn,
                environment: isProductionSite() ? 'production' : (window.location.hostname || 'unknown'),
            });
        } catch (error) { /* reporting must never break the page */ }
    };
    document.head.appendChild(script);
    return true;
};

export const captureException = (error, context) => {
    try {
        window.Sentry?.captureException?.(error, context);
    } catch (e) { /* reporting must never break the page */ }
};
