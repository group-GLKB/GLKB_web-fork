/**
 * `production` has no line for the Literature Review flag, so a master -> production merge brings
 * master's line in without a conflict: what master says is what glkb.org gets.
 */
import { apiDocsShownOn, isProductionSite, LITERATURE_REVIEW_ENABLED, PRODUCTION_HOSTS, SHOW_API_DOCS } from './features';

describe('isProductionSite', () => {
    it('is the public site, however it is spelt', () => {
        expect(PRODUCTION_HOSTS).toEqual(['glkb.org', 'www.glkb.org']);
        ['glkb.org', 'www.glkb.org', 'GLKB.org'].forEach((h) => expect(isProductionSite(h)).toBe(true));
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
    it('are shown on dev, test and localhost, and stay off glkb.org until it is switched on', () => {
        ['dev.glkb.org', 'test.glkb.org', 'localhost'].forEach((h) => expect(apiDocsShownOn(h)).toBe(true));
        ['glkb.org', 'www.glkb.org'].forEach((h) => expect(apiDocsShownOn(h)).toBe(false));
    });
    it('are shown in the test environment, which runs on localhost', () => {
        expect(SHOW_API_DOCS).toBe(true);
    });
});

