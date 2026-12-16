// Index only selected public content. API documentation remains accessible but is not indexed.
export const DOC_SLUGS = ['overview', 'quickstart', 'authentication', 'billing-and-limits',
    'how-glkb-works', 'choosing-an-endpoint', 'running-many-questions', 'prompt-templates',
    'mcp-connector', 'gene-list-prioritization', 'annotating-experimental-results',
    'drug-target-investigation', 'variant-and-gwas-interpretation', 'use-case-gallery',
    'effort-levels', 'ask', 'stream', 'collecting-results', 'cite', 'side-chat', 'models',
    'knowledge-graph-search', 'errors'];
export const BLOG_SLUGS = ['glkb-cite', 'glkb-knowledge-graph', 'investigate-auditable-research', 'literature-review'];
export const normalizeSeoPath = path => path.replace(/\/+$/, '') || '/';
export const canonicalPathFor = path => {
    const normalized = normalizeSeoPath(path);
    if (normalized === '/about' || normalized === '/blog') return '/';
    if (normalized === '/api-docs/overview') return '/api-docs';
    return normalized;
};
export const isIndexablePath = path => {
    const normalized = normalizeSeoPath(path);
    return ['/', '/privacy', '/terms', '/contact', '/cite'].includes(normalized)
        || BLOG_SLUGS.some(slug => normalized === `/blog/${slug}`);
};
export const canonicalUrlFor = path => `https://glkb.org${canonicalPathFor(path) === '/' ? '/' : canonicalPathFor(path)}`;
