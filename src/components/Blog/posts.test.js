/**
 * The two designed articles are transcriptions, not writing. Every word a
 * reader sees has to come from the Figma frame — an invented sentence in an
 * article about verifiable citations is exactly the failure the articles
 * describe.
 *
 * So: render both and assert every line of text appears in the design. The
 * Literature Review article and the GLKB Cite guide have no frame — they were
 * written for the site — so only the checks that do not need one apply to them.
 */
import fs from 'fs';
import path from 'path';

import { IMAGES, posts } from './posts';
import renderArticle from './__fixtures__/renderArticle';

const DIVIDER = '#####';
const DESIGNED = ['glkb-knowledge-graph', 'investigate-auditable-research'];

/** Every element that holds a line of the article's own text. */
const TEXT_NODES = [
    'h1', 'h2', 'h3', 'h4', 'p', 'li', 'td', 'th', 'figcaption',
    '.blog-meta span', '.blog-hero-cta', '.blog-toc-link',
    '.blog-sample-label', '.blog-sample-note', '.blog-sample-footer',
].join(',');

/** Punctuation Figma and the source spell differently, plus whitespace. */
const normalize = (value) => value
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/→/g, '->')
    .replace(/·/g, '.')
    .replace(/≥/g, '>=')
    .replace(/ /g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const designText = () => {
    const raw = fs.readFileSync(
        path.join(__dirname, '__fixtures__', 'design-text.txt'),
        'utf8',
    );
    const [first, second] = raw.split(DIVIDER);
    return {
        'glkb-knowledge-graph': normalize(first),
        'investigate-auditable-research': normalize(second),
    };
};

describe('blog post content', () => {
    const design = designText();

    posts.forEach((post) => {
        it(`${post.slug} uses its first body figure as the cover`, () => {
            const container = renderArticle(post.slug);
            const firstFigure = container.querySelector('.blog-content figure img');
            expect(firstFigure).not.toBeNull();
            expect(post.thumb).toBeTruthy();
            expect(post.thumb).toBe(firstFigure.getAttribute('src'));
        });

        it(`${post.slug} names only figures posts.js imports`, () => {
            // An unknown name falls through to <img src="name.svg">, which 404s.
            const names = post.segments
                .flatMap((segment) => [...(segment.content || '').matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)])
                .map((match) => match[1]);
            expect(names.length).toBeGreaterThan(0);
            expect(names.filter((name) => !IMAGES[name])).toEqual([]);
        });
    });

    posts.filter((post) => DESIGNED.includes(post.slug)).forEach((post) => {
        it(`${post.slug} says only what the design says`, () => {
            const haystack = design[post.slug];
            expect(haystack).toBeTruthy();

            const container = renderArticle(post.slug);
            const scope = [
                ...container.querySelectorAll('.blog-content'),
                ...container.querySelectorAll('.blog-toc'),
            ];
            expect(scope.length).toBe(2);

            const lines = scope
                .flatMap((root) => [...root.querySelectorAll(TEXT_NODES)])
                .map((node) => node.textContent)
                .filter((text) => text && text.trim().length > 3);

            expect(lines.length).toBeGreaterThan(60);
            expect(lines.filter((line) => !haystack.includes(normalize(line)))).toEqual([]);
        });
    });

    it('covers both designed posts', () => {
        expect(posts.map((post) => post.slug).sort()).toEqual([
            'glkb-cite',
            ...DESIGNED,
            'literature-review',
        ]);
    });
});

// Prod report 2026-12-15: og:image was the post's first figure, an SVG, which link previews do
// not show. Each post's share card is a PNG in public/og (scripts/blog-og-images.cjs).
it('gives every post a PNG share card that exists', () => {
    posts.forEach((post) => {
        expect(post.ogImage).toBe(`/og/blog-${post.slug}.png`);
        expect(fs.existsSync(path.join(__dirname, '../../../public', post.ogImage))).toBe(true);
    });
});
