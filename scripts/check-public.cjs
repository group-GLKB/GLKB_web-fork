const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../build');
const xml = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]);
assert.equal(new Set(urls).size, urls.length);
assert.ok(urls.length >= 5);
const titles = new Set();
const redirects = JSON.parse(fs.readFileSync(path.join(root, 'amplify-redirects.json')));
const blogUrls = urls.filter(url => new URL(url).pathname.startsWith('/blog/'));
assert.ok(blogUrls.length > 0, 'sitemap must include blog articles');
// The API docs follow src/config/features.js API_DOCS_ON_PRODUCTION. On: every page is prerendered,
// indexed (checked with the other sitemap URLs below) and in the sitemap; /api-docs/overview is
// only a noindex stub that sends readers to /api-docs. Off: none of them is built or listed.
// Read from the sources, which are ES modules this CommonJS script cannot require.
const sourceOf = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const docsOn = /export const API_DOCS_ON_PRODUCTION = true;/.test(sourceOf('src/config/features.js'));
const docSlugs = [...sourceOf('src/config/publicSeo.js').match(/export const DOC_SLUGS = \[([\s\S]*?)\];/)[1].matchAll(/'([a-z0-9-]+)'/g)].map(match => match[1]);
assert.ok(docSlugs.includes('overview') && docSlugs.length > 10, 'DOC_SLUGS parsed');
const docPaths = docSlugs.map(slug => (slug === 'overview' ? '/api-docs' : `/api-docs/${slug}`));
const docsRoot = path.join(root, 'api-docs');
const sitemapDocs = urls.map(url => new URL(url).pathname).filter(pathname => pathname.startsWith('/api-docs'));
if (docsOn) {
    assert.deepEqual([...sitemapDocs].sort(), [...docPaths].sort(), 'the sitemap lists every API docs page, and nothing else under /api-docs');
    const alias = fs.readFileSync(path.join(docsRoot, 'overview', 'index.html'), 'utf8');
    assert.match(alias, /name="robots" content="noindex, follow"/, 'the /api-docs/overview stub is noindex');
    assert.match(alias, /url=\/api-docs"/, 'the /api-docs/overview stub sends readers to /api-docs');
    assert.equal(redirects.find(rule => rule.source === '/api-docs/overview')?.target, '/api-docs');
    assert.equal(redirects.find(rule => rule.source === '/api-docs/overview/')?.target, '/api-docs');
    for (const pathname of docPaths) {
        assert.equal(redirects.find(rule => rule.source === pathname)?.target, `${pathname}/index.html`, `rewrite for ${pathname}`);
        assert.equal(redirects.find(rule => rule.source === `${pathname}/`)?.target, pathname, `trailing-slash redirect for ${pathname}`);
    }
} else {
    assert.deepEqual(sitemapDocs, [], 'API docs must not appear in the sitemap while they are off');
    assert.ok(!fs.existsSync(docsRoot), 'API docs must not be prerendered while they are off');
    assert.ok(!redirects.some(rule => rule.source.startsWith('/api-docs')), 'no /api-docs rules while they are off');
}
const home = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
for (const url of urls) {
    const pathname = new URL(url).pathname;
    assert.ok(!/^\/(chat|search|account|library|history|api-page|literature-review)(\/|$)/.test(pathname));
    const html = fs.readFileSync(path.join(root, pathname === '/' ? 'index.html' : `${pathname.slice(1)}/index.html`), 'utf8');
    assert.equal((html.match(/rel="canonical"/g) || []).length, 1, pathname);
    assert.ok(html.includes(`href="${url}"`), `canonical ${pathname}`);
    assert.match(html, /name="robots" content="index, follow"/);
    assert.equal((html.match(/name="description"/g) || []).length, 1);
    const title = html.match(/<title[^>]*>(.*?)<\/title>/)?.[1];
    assert.ok(title && !titles.has(title), `unique title ${pathname}`);
    titles.add(title);
    assert.match(html, /<h1\b|<h2\b/);
    assert.match(html, /<a\b[^>]*href=/);
    assert.ok(!html.includes('You need to enable JavaScript to run this app.'));
    const schemas = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/g)];
    assert.equal(schemas.length, 1);
    const schema = JSON.parse(schemas[0][1]);
    assert.equal(schema.url, url);
    if (blogUrls.includes(url)) {
        assert.match(html, /<article class="blog-article">[\s\S]+<\/article>/);
        assert.equal(schema['@type'], 'BlogPosting');
        assert.ok(schema.headline, `article headline ${pathname}`);
        assert.ok(home.includes(`href="${pathname}"`), `home must link to article ${pathname}`);
        const siblings = blogUrls.filter(other => other !== url);
        if (siblings.length) assert.ok(siblings.some(sibling => html.includes(`href="${new URL(sibling).pathname}"`)), `article must link to another article ${pathname}`);
        assert.ok(!html.includes('<meta http-equiv="refresh"'), `article must not redirect ${pathname}`);
        assert.equal(redirects.find(rule => rule.source === pathname)?.target, `${pathname}/index.html`);
    }
    for (const [, src] of html.matchAll(/(?:src|href)="(\/static\/[^"?#]+)[^"]*"/g)) {
        assert.ok(fs.existsSync(path.join(root, decodeURIComponent(src))), `missing asset ${src}`);
    }
}
const faqData = require('../src/components/AboutPage/faqData.json');
const escapeHtml = text => text.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' }[character]));
for (const item of faqData) {
    assert.ok(home.includes(escapeHtml(item.question)), `prerendered FAQ question: ${item.id}`);
    assert.ok(home.includes(escapeHtml(item.answer)), `prerendered FAQ answer: ${item.id}`);
}
assert.ok(home.includes('/blog/glkb-knowledge-graph'));
assert.match(fs.readFileSync(path.join(root, 'app.html'), 'utf8'), /noindex, nofollow/);
assert.equal(redirects.at(-1).target, '/app.html');
assert.equal(redirects.find(rule => rule.source === '/about').status, '301');
// IndexNow key file (scripts/indexnow.cjs): shipped as a static file, outside the app fallback rule.
const { KEY, keyFile } = require('./indexnow.cjs');
assert.equal(fs.readFileSync(path.join(root, keyFile), 'utf8').trim(), KEY, `IndexNow key file ${keyFile}`);
assert.ok(!/^[^.]+$/.test(`/${keyFile}`), 'IndexNow key file must not match the /app.html fallback');
assert.ok(!urls.some(url => url.endsWith(keyFile)), 'IndexNow key file must not be in the sitemap');
// llms.txt (llmstxt.org): one line per sitemap page, so AI assistants can find them.
const llms = fs.readFileSync(path.join(root, 'llms.txt'), 'utf8');
assert.match(llms, /^# GLKB\n\n> /, 'llms.txt starts with the site name and a summary');
for (const url of urls) assert.ok(llms.includes(`](${url})`), `llms.txt lists ${url}`);
assert.ok(!/^[^.]+$/.test('/llms.txt'), 'llms.txt must not match the /app.html fallback');
if (docsOn) {
    assert.match(llms, /\n## API docs\n/, 'llms.txt has an API docs section');
    assert.ok(home.includes('href="/api-docs"'), 'the home page links to the API docs');
    for (const pathname of docPaths) {
        const html = fs.readFileSync(path.join(root, `${pathname.slice(1)}/index.html`), 'utf8');
        const schema = JSON.parse(html.match(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/)[1]);
        assert.equal(schema['@type'], 'TechArticle', `docs JSON-LD type ${pathname}`);
        assert.ok(schema.headline && schema.publisher, `docs JSON-LD headline and publisher ${pathname}`);
    }
}
console.log(`Validated ${urls.length} public pages: content, links, unique metadata, canonical, JSON-LD, assets, sitemap and routing.`);
