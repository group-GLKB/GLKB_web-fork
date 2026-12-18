/**
 * `production` has no line for the Literature Review flag, so a master -> production merge brings
 * master's line in without a conflict: what master says is what glkb.org gets.
 */
import { API_DOCS_ON_PRODUCTION, apiDocsShownOn, isProductionSite, LITERATURE_REVIEW_ENABLED, PRODUCTION_HOSTS, SHOW_API_DOCS } from './features';

describe('isProductionSite', () => {
    it('is the public site, however it is spelt', () => {
        expect(PRODUCTION_HOSTS).toEqual(['glkb.org', 'www.glkb.org']);
        ['glkb.org', 'www.glkb.org', 'GLKB.org', 'glkb.org.', 'www.glkb.org.'].forEach((h) => expect(isProductionSite(h)).toBe(true));
    });

    it('is nothing else: dev, local, previews', () => {
        ['dev.glkb.org', 'localhost', '127.0.0.1', 'glkb.org.evil.example', ''].forEach(
            (h) => expect(isProductionSite(h)).toBe(false),
        );
    });
});

// Launched on glkb.org 2026-10-14. Before that: on for dev and localhost only from 10-10 (the
// redesigned review pages), hidden 10-03 to 10-06 and 10-09 to 10-10.
it('Literature Review is on everywhere, the public site included', () => {
    expect(LITERATURE_REVIEW_ENABLED).toBe(true);
});

describe('API docs (rewritten against the real API, 2026-12-16)', () => {
    it('are shown everywhere, glkb.org included, since the afternoon of 2026-12-16', () => {
        ['dev.glkb.org', 'test.glkb.org', 'localhost', 'glkb.org', 'www.glkb.org'].forEach((h) => expect(apiDocsShownOn(h)).toBe(true));
        expect(API_DOCS_ON_PRODUCTION).toBe(true);
    });
    it('are shown in the test environment, which runs on localhost', () => {
        expect(SHOW_API_DOCS).toBe(true);
    });
});


describe('GRAPH_VIEWER_ENABLED', () => {
    const load = (url) => {
        jest.resetModules();
        const saved = process.env.REACT_APP_GRAPH_VIEWER_API_URL;
        if (url === undefined) delete process.env.REACT_APP_GRAPH_VIEWER_API_URL;
        else process.env.REACT_APP_GRAPH_VIEWER_API_URL = url;
        // eslint-disable-next-line global-require
        const { GRAPH_VIEWER_ENABLED } = require('./features');
        if (saved === undefined) delete process.env.REACT_APP_GRAPH_VIEWER_API_URL;
        else process.env.REACT_APP_GRAPH_VIEWER_API_URL = saved;
        return GRAPH_VIEWER_ENABLED;
    };

    // Prod report 2026-12-15: the fallback service answers 404, so every query failed.
    it('is off unless a build names a live service', () => {
        expect(load(undefined)).toBe(false);
        expect(load('  ')).toBe(false);
        expect(load('https://viewer.example/api/graph')).toBe(true);
    });
});
