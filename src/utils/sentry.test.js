/**
 * Browser errors are reported again (prod report 2026-12-15: the Sentry loader was dropped from
 * index.html in April, so nothing was).
 */
import { captureException, initSentry } from './sentry';

afterEach(() => { delete window.Sentry; });

it('loads the bundle and starts it with the DSN, once', () => {
    expect(initSentry('')).toBe(false);
    expect(initSentry('https://k@example.ingest.sentry.io/1')).toBe(true);
    expect(initSentry('https://k@example.ingest.sentry.io/1')).toBe(false);
    const script = document.head.querySelector('script[src*="sentry-cdn"]');
    expect(script).not.toBeNull();
    window.Sentry = { init: jest.fn() };
    script.onload();
    expect(window.Sentry.init).toHaveBeenCalledWith(expect.objectContaining({ dsn: 'https://k@example.ingest.sentry.io/1' }));
});

it('reports through the bundle once it is there, and is a no-op before', () => {
    expect(() => captureException(new Error('x'))).not.toThrow();
    window.Sentry = { captureException: jest.fn() };
    const error = new Error('y');
    captureException(error, { tags: { type: 'api' } });
    expect(window.Sentry.captureException).toHaveBeenCalledWith(error, { tags: { type: 'api' } });
});
