import { isIndexablePath, canonicalUrlFor, docPaths, BLOG_SLUGS, DOC_SLUGS } from './publicSeo';

test('indexes named public pages, articles and every API docs page', () => {
    ['/', '/privacy', '/terms', '/contact', '/cite', ...BLOG_SLUGS.map(slug => `/blog/${slug}`),
        '/api-docs', '/api-docs/', ...DOC_SLUGS.filter(slug => slug !== 'overview').map(slug => `/api-docs/${slug}`)]
        .forEach(path => expect(isIndexablePath(path)).toBe(true));
    // App routes, unknown pages, and /api-docs/overview (an alias of /api-docs) are never indexed.
    ['/chat', '/chat/private-id', '/history', '/library', '/account', '/api-page', '/search', '/literature-review/private',
        '/blog/missing', '/api-docs/missing', '/api-docs/overview', '/api-docs/investigate', '/api-docs/batch-endpoint']
        .forEach(path => expect(isIndexablePath(path)).toBe(false));
});
test('lists one address per docs page, the overview at /api-docs', () => {
    expect(docPaths()).toHaveLength(DOC_SLUGS.length);
    expect(docPaths()).toContain('/api-docs');
    expect(docPaths()).not.toContain('/api-docs/overview');
    expect(new Set(docPaths()).size).toBe(DOC_SLUGS.length);
});
test('normalizes legacy aliases and trailing slashes to the canonical content', () => {
    expect(canonicalUrlFor('/about/')).toBe('https://glkb.org/');
    expect(canonicalUrlFor('/blog')).toBe('https://glkb.org/');
    expect(canonicalUrlFor('/api-docs/overview')).toBe('https://glkb.org/api-docs');
    expect(canonicalUrlFor('/api-docs/quickstart/')).toBe('https://glkb.org/api-docs/quickstart');
});
