/**
 * The API docs' pages hold together: every page in the sidebar has its file, every link
 * between pages lands on a page (and a heading) that exists, nothing still documents the
 * batch API that never existed, and the examples' addresses are filled in for the
 * deployment showing them (docsPlaceholders.js).
 */
import fs from 'fs';
import path from 'path';

import { DOCS_CATEGORIES, flattenDocsPages } from './docsConfig';
import { fillDocsPlaceholders, PRODUCTION_API_ROOT, PRODUCTION_MCP_URL } from './docsPlaceholders';
import { DOC_SLUGS } from '../../config/publicSeo';

const DOCS_DIR = path.join(__dirname, 'docs');
const pages = flattenDocsPages(DOCS_CATEGORIES);
const markdownPages = pages.filter((page) => !page.layout);
const sourceOf = (slug) => fs.readFileSync(path.join(DOCS_DIR, `${slug}.md`), 'utf8');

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
});

test('the SEO list names exactly the sidebar pages', () => {
    expect([...DOC_SLUGS].sort()).toEqual(pages.map((page) => page.slug).sort());
});

test('every link between pages lands on a page and a heading that exist', () => {
    const slugs = new Set(pages.map((page) => page.slug));
    const broken = [];
    markdownPages.forEach((page) => {
        const links = [...sourceOf(page.slug).matchAll(/\]\(\/api-docs\/([a-z0-9-]+)(?:#([a-z0-9-]+))?\)/g)];
        links.forEach(([, slug, anchor]) => {
            if (!slugs.has(slug)) broken.push(`${page.slug} -> ${slug}`);
            else if (anchor) {
                const target = pages.find((p) => p.slug === slug);
                if (target.layout || !headingIds(sourceOf(slug)).has(anchor)) broken.push(`${page.slug} -> ${slug}#${anchor}`);
            }
        });
    });
    expect(broken).toEqual([]);
});

test('no page documents the batch API that never existed', () => {
    markdownPages.forEach((page) => {
        const source = sourceOf(page.slug);
        expect(source).not.toMatch(/api\.glkb\.dev|\/apps\/glkb\/users|prompt_template|DEV: confirm/);
    });
});

test('every API address in the pages is a placeholder, filled per deployment', () => {
    markdownPages.forEach((page) => {
        const source = sourceOf(page.slug);
        expect(source).not.toMatch(/https:\/\/[a-z0-9.-]*(glkb\.org|dcmb\.med\.umich\.edu)/);
    });
    const filled = fillDocsPlaceholders('{{API_BASE_URL}}/api-key-agent/ask {{MCP_URL}}', 'https://jieliulab3.dcmb.med.umich.edu/reorg-api/');
    expect(filled).toBe('https://jieliulab3.dcmb.med.umich.edu/reorg-api/api/v1/api-key-agent/ask https://jieliulab3.dcmb.med.umich.edu/reorg-api/mcp');
    expect(fillDocsPlaceholders('{{API_BASE_URL}} {{MCP_URL}}', PRODUCTION_API_ROOT))
        .toBe(`${PRODUCTION_API_ROOT}/api/v1 ${PRODUCTION_MCP_URL}`);
    expect(fillDocsPlaceholders('{{API_BASE_URL}}', '')).toBe(`${PRODUCTION_API_ROOT}/api/v1`);
});

test('every info box is closed', () => {
    markdownPages.forEach((page) => {
        const source = sourceOf(page.slug);
        expect((source.match(/\[\[\[glkb-info\]\]\]/g) || []).length)
            .toBe((source.match(/\[\[\[\/glkb-info\]\]\]/g) || []).length);
    });
});
