/**
 * The API docs' pages hold together: every page in the sidebar has its file, every link
 * between pages lands on a page (and a heading) that exists, nothing still documents an API
 * that is gone (the batch API that never existed; the separate Investigate endpoints, removed
 * on 2026-12-16 when the API became one agent with effort levels), nothing internal is shown,
 * and the examples' addresses are filled in for the deployment showing them
 * (docsPlaceholders.js).
 */
import fs from 'fs';
import path from 'path';

import { DOCS_CATEGORIES, flattenDocsPages } from './docsConfig';
import { fillDocsPlaceholders, PRODUCTION_API_ROOT, PRODUCTION_MCP_URL } from './docsPlaceholders';
import { DOC_SLUGS } from '../../config/publicSeo';

const DOCS_DIR = path.join(__dirname, 'docs');
const PAGES_DIR = path.join(__dirname, 'pages');
const pages = flattenDocsPages(DOCS_CATEGORIES);
const markdownPages = pages.filter((page) => !page.layout);
const sourceOf = (slug) => fs.readFileSync(path.join(DOCS_DIR, `${slug}.md`), 'utf8');
const jsxPages = fs.readdirSync(PAGES_DIR).filter((name) => name.endsWith('.jsx'))
    .map((name) => ({ name, source: fs.readFileSync(path.join(PAGES_DIR, name), 'utf8') }));
const configSource = fs.readFileSync(path.join(__dirname, 'docsConfig.js'), 'utf8');
// Everything a reader can see: the markdown pages, the two pages written in JSX, and the
// sidebar's titles and descriptions.
const everyText = () => [
    ...markdownPages.map((page) => ({ name: `${page.slug}.md`, source: sourceOf(page.slug) })),
    ...jsxPages,
    { name: 'docsConfig.js', source: pages.map((page) => `${page.title} ${page.description}`).join('\n') },
];
// The prose of a page: fenced code and `inline code` taken out.
const proseOf = (source) => source.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');

// The same slug rule as index.jsx's slugifyHeading, which gives each `## heading` its id.
const slugify = (text) => text.toLowerCase().trim().replace(/[`*_~]/g, '')
    .replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'section';
const headingIds = (source) => {
    let inFence = false;
    return source.split('\n').reduce((ids, line) => {
        if (/^```/.test(line.trim())) inFence = !inFence;
        const match = !inFence && /^##\s+(.+?)\s*$/.exec(line.trim());
        if (match) ids.add(slugify(match[1]));
        return ids;
    }, new Set());
};

test('every markdown page in the sidebar has its file, and no file is orphaned', () => {
    const files = fs.readdirSync(DOCS_DIR).filter((name) => name.endsWith('.md')).sort();
    expect(files).toEqual(markdownPages.map((page) => `${page.slug}.md`).sort());
    markdownPages.forEach((page) => expect(sourceOf(page.slug).length).toBeGreaterThan(200));
});

test('the SEO list names exactly the sidebar pages', () => {
    expect([...DOC_SLUGS].sort()).toEqual(pages.map((page) => page.slug).sort());
    expect(new Set(DOC_SLUGS).size).toBe(DOC_SLUGS.length);
});

test('the API reference is one agent with levels: Effort levels and Collecting results, no Investigate page', () => {
    const reference = DOCS_CATEGORIES.find((category) => category.id === 'api-reference');
    const slugs = reference.pages.map((page) => page.slug);
    expect(slugs).toEqual(expect.arrayContaining(['effort-levels', 'ask', 'stream', 'collecting-results', 'cite', 'side-chat', 'models', 'errors']));
    expect(slugs.indexOf('effort-levels')).toBe(0);
    expect(pages.map((page) => page.slug)).not.toContain('investigate');
    expect(DOC_SLUGS).not.toContain('investigate');
    const levels = sourceOf('effort-levels');
    ['low', 'medium', 'high', 'extra', 'max'].forEach((level) => expect(levels).toContain(`| \`${level}\` |`));
    expect(sourceOf('collecting-results')).toMatch(/GET \{\{API_BASE_URL\}\}\/api-key-agent\/run\/\{run_id\}/);
    expect(sourceOf('collecting-results')).toMatch(/GET \{\{API_BASE_URL\}\}\/api-key-agent\/run\?session_id=/);
});

test('every link between pages lands on a page and a heading that exist', () => {
    const slugs = new Set(pages.map((page) => page.slug));
    const broken = [];
    const checkLink = (from, slug, anchor) => {
        if (!slugs.has(slug)) broken.push(`${from} -> ${slug}`);
        else if (anchor) {
            const target = pages.find((p) => p.slug === slug);
            if (target.layout || !headingIds(sourceOf(slug)).has(anchor)) broken.push(`${from} -> ${slug}#${anchor}`);
        }
    };
    markdownPages.forEach((page) => {
        const source = sourceOf(page.slug);
        [...source.matchAll(/\]\(\/api-docs\/([a-z0-9-]+)(?:#([a-z0-9-]+))?\)/g)]
            .forEach(([, slug, anchor]) => checkLink(page.slug, slug, anchor));
        // Links within the page: `[text](#anchor)`.
        [...source.matchAll(/\]\(#([a-z0-9-]+)\)/g)]
            .forEach(([, anchor]) => checkLink(page.slug, page.slug, anchor));
        // Every link to a docs page is written as /api-docs/<slug>, nothing else.
        expect(proseOf(source)).not.toMatch(/\](?!\(\/api-docs\/|\(\/api-page\)|\(#|\(https:\/\/)\([^)]*\)/);
    });
    jsxPages.forEach(({ name, source }) => {
        [...source.matchAll(/['"`]\/api-docs\/([a-z0-9-]+)(?:#([a-z0-9-]+))?['"`]/g)]
            .forEach(([, slug, anchor]) => checkLink(name, slug, anchor));
    });
    expect(broken).toEqual([]);
});

test('nothing documents the removed Investigate endpoints or page, or the batch API that never existed', () => {
    everyText().forEach(({ name, source }) => {
        const problems = [
            /\/api-key-agent\/investigate/, // the old endpoints
            /\/api-docs\/investigate(?![a-z0-9-])/, // the removed page
            /investigate\/(stream|run)/,
            /\/investigate\b/,
            /api\.glkb\.dev|\/apps\/glkb\/users|prompt_template|DEV: confirm/, // the batch API
            /kg_query_list|"Request timeout"|`Processing`/, // old fields, errors and frames
        ].filter((pattern) => pattern.test(source)).map(String);
        expect({ name, problems }).toEqual({ name, problems: [] });
    });
});

test('a hang-up is no longer sold for a flat $0.05', () => {
    const stream = sourceOf('stream');
    expect(stream).not.toMatch(/\$0\.05/);
    expect(stream).toMatch(/charges what it really cost/);
    expect(sourceOf('billing-and-limits')).toMatch(/Closing the connection after `Started`.*charges what it really cost/);
});

test('every API address is a placeholder, filled per deployment, and no internal host or name shows', () => {
    const ALLOWED_HOSTS = new Set(['pubmed.ncbi.nlm.nih.gov', 'developer.mozilla.org', 'modelcontextprotocol.io']);
    everyText().forEach(({ name, source }) => {
        const hosts = [...source.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map(([, host]) => host.toLowerCase());
        expect({ name, hosts: hosts.filter((host) => !ALLOWED_HOSTS.has(host)) }).toEqual({ name, hosts: [] });
        expect(source).not.toMatch(/glkb\.org\/|dcmb\.med\.umich\.edu|jieliulab|localhost|127\.0\.0\.1|0\.0\.0\.0|:(5000|5090|8000|8010)\b/);
        // Internal names: the agent's parts, the services' code, the database's tables.
        expect({ name, internal: source.match(/harness|glkb-agent|glkb-backend|my_agent|credit_charges|api_usage_records|api_public|[a-z_]+\.py\b|reorg-api/gi) })
            .toEqual({ name, internal: null });
    });
    markdownPages.forEach((page) => {
        const source = sourceOf(page.slug);
        // "pipeline" is internal jargon; it may appear only as a field name in code.
        expect({ page: page.slug, jargon: proseOf(source).match(/\bpipelines?\b/gi) }).toEqual({ page: page.slug, jargon: null });
        // Only the two known placeholders.
        expect(source.match(/\{\{(?!API_BASE_URL\}\}|MCP_URL\}\})[^}]*\}\}/g)).toBeNull();
        // Every call to the API goes to the placeholder.
        source.split('\n').filter((line) => /\/api-key-agent\/|\/new-llm-agent\//.test(line) && /https?:|curl |requests\.|GET |POST /.test(line))
            .forEach((line) => {
                if (/https?:\/\//.test(line) || /^\s*(GET|POST) \//.test(line)) expect(line).toMatch(/\{\{API_BASE_URL\}\}/);
            });
    });
    const filled = fillDocsPlaceholders('{{API_BASE_URL}}/api-key-agent/ask {{MCP_URL}}', 'https://jieliulab3.dcmb.med.umich.edu/reorg-api/');
    expect(filled).toBe('https://jieliulab3.dcmb.med.umich.edu/reorg-api/api/v1/api-key-agent/ask https://jieliulab3.dcmb.med.umich.edu/reorg-api/mcp');
    expect(fillDocsPlaceholders('{{API_BASE_URL}} {{MCP_URL}}', PRODUCTION_API_ROOT))
        .toBe(`${PRODUCTION_API_ROOT}/api/v1 ${PRODUCTION_MCP_URL}`);
    expect(fillDocsPlaceholders('{{API_BASE_URL}}', '')).toBe(`${PRODUCTION_API_ROOT}/api/v1`);
    // Every page fills completely: no placeholder is left for the reader.
    markdownPages.forEach((page) => {
        expect(fillDocsPlaceholders(sourceOf(page.slug), 'https://example.test/reorg-api')).not.toMatch(/\{\{[A-Z_]+\}\}/);
    });
});

test('every info box is closed, and none is nested', () => {
    markdownPages.forEach((page) => {
        let open = false;
        sourceOf(page.slug).split('\n').forEach((line) => {
            if (line.trim().startsWith('[[[glkb-info]]]')) {
                expect({ page: page.slug, nested: open }).toEqual({ page: page.slug, nested: false });
                open = true;
            } else if (line.trim().startsWith('[[[/glkb-info]]]')) {
                expect({ page: page.slug, closedTwice: !open }).toEqual({ page: page.slug, closedTwice: false });
                open = false;
            }
        });
        expect({ page: page.slug, unclosed: open }).toEqual({ page: page.slug, unclosed: false });
    });
});

test('every code fence is closed', () => {
    markdownPages.forEach((page) => {
        const fences = sourceOf(page.slug).split('\n').filter((line) => /^```/.test(line.trim())).length;
        expect({ page: page.slug, fences: fences % 2 }).toEqual({ page: page.slug, fences: 0 });
    });
});

test('the sidebar has no description or title left over from the old API', () => {
    expect(configSource).not.toMatch(/investigateMd|docs\/investigate\.md/);
    pages.forEach((page) => expect(`${page.title} ${page.description}`).not.toMatch(/Investigate/));
});
