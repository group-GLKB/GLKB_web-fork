import { API_DOCS_ON_PRODUCTION } from './features';

// Index only selected public content: the home page, Contact, Cite, Privacy, Terms, the blog
// articles and, while they are on glkb.org (config/features.js API_DOCS_ON_PRODUCTION), the API
// docs. /api-docs/overview is an alias of /api-docs and is never indexed itself.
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
        || BLOG_SLUGS.some(slug => normalized === `/blog/${slug}`)
        || (API_DOCS_ON_PRODUCTION && docPaths().includes(normalized));
};
// The address of every docs page: /api-docs for the overview, /api-docs/<slug> for the rest.
export const docPaths = () => DOC_SLUGS.map(slug => (slug === 'overview' ? '/api-docs' : `/api-docs/${slug}`));
export const canonicalUrlFor = path => `https://glkb.org${canonicalPathFor(path) === '/' ? '/' : canonicalPathFor(path)}`;
