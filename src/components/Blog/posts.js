/**
 * The articles. Two are from Figma 707:2703 (GLKB) and 732:8445 (Investigate);
 * the Literature Review article and the GLKB Cite guide were written for the site,
 * with no frame. The newest comes first: About's hero links to posts[0].
 *
 * The prose lives in content/*.md — see markdown.js for the dialect. This file
 * only turns those files into post objects and resolves the image names the
 * markdown refers to, so the index page can read a post's metadata without
 * rendering the article.
 */
import glkb01 from '../../img/blog/glkb-01-layers.svg';
import glkb02 from '../../img/blog/glkb-02-funnel.svg';
import glkb03 from '../../img/blog/glkb-03-schema.svg';
import glkb04 from '../../img/blog/glkb-04-retrieval.svg';
import glkb05 from '../../img/blog/glkb-05-rfx6.svg';
import glkb06 from '../../img/blog/glkb-06-investigate.svg';
import fig01 from '../../img/blog/fig-01-pipeline.svg';
import fig02 from '../../img/blog/fig-02-architecture.svg';
import fig03 from '../../img/blog/fig-03-retrieval.svg';
import fig04 from '../../img/blog/fig-04-funnel.svg';
import fig05 from '../../img/blog/fig-05-claim-centric.svg';
import fig06 from '../../img/blog/fig-06-verification.svg';
import fig07 from '../../img/blog/fig-07-report-anatomy.svg';
import fig08 from '../../img/blog/fig-08-positioning.svg';
import fig09 from '../../img/blog/fig-09-search-mode.svg';
import lr01 from '../../img/blog/lr-01-pipeline.svg';
import lr02 from '../../img/blog/lr-02-unfair.svg';
import lr03 from '../../img/blog/lr-03-leaderboard.svg';
import lr04 from '../../img/blog/lr-04-comparisons.svg';
import lr05 from '../../img/blog/lr-05-claim-map.svg';
import cite01 from '../../img/blog/cite-01-overview.svg';
import cite02 from '../../img/blog/cite-02-install.svg';
import cite03 from '../../img/blog/cite-03-menubar.svg';
import cite04 from '../../img/blog/cite-04-setup.svg';
import cite05 from '../../img/blog/cite-05-accessibility.svg';
import cite06 from '../../img/blog/cite-06-results.svg';
import cite07 from '../../img/blog/cite-07-formats.svg';
import cite08 from '../../img/blog/cite-08-privacy.svg';

import citeArticle from './content/glkb-cite.md';
import glkbArticle from './content/glkb-knowledge-graph.md';
import investigateArticle from './content/investigate-auditable-research.md';
import literatureReviewArticle from './content/literature-review.md';
import { parseArticle } from './markdown';

/** Markdown names an image by file name; webpack knows it by URL. */
export const IMAGES = {
    'glkb-01-layers.svg': glkb01,
    'glkb-02-funnel.svg': glkb02,
    'glkb-03-schema.svg': glkb03,
    'glkb-04-retrieval.svg': glkb04,
    'glkb-05-rfx6.svg': glkb05,
    'glkb-06-investigate.svg': glkb06,
    'fig-01-pipeline.svg': fig01,
    'fig-02-architecture.svg': fig02,
    'fig-03-retrieval.svg': fig03,
    'fig-04-funnel.svg': fig04,
    'fig-05-claim-centric.svg': fig05,
    'fig-06-verification.svg': fig06,
    'fig-07-report-anatomy.svg': fig07,
    'fig-08-positioning.svg': fig08,
    'fig-09-search-mode.svg': fig09,
    'lr-01-pipeline.svg': lr01,
    'lr-02-unfair.svg': lr02,
    'lr-03-leaderboard.svg': lr03,
    'lr-04-comparisons.svg': lr04,
    'lr-05-claim-map.svg': lr05,
    'cite-01-overview.svg': cite01,
    'cite-02-install.svg': cite02,
    'cite-03-menubar.svg': cite03,
    'cite-04-setup.svg': cite04,
    'cite-05-accessibility.svg': cite05,
    'cite-06-results.svg': cite06,
    'cite-07-formats.svg': cite07,
    'cite-08-privacy.svg': cite08,
};

export const posts = [citeArticle, literatureReviewArticle, investigateArticle, glkbArticle].map((source) => {
    const post = parseArticle(source);
    // Reuse the first body figure for cards everywhere (About and Read next).
    const firstImage = source.match(/!\[[^\]]*\]\(([^)]+)\)/)?.[1];
    // The share card (og:image) is a PNG made from that figure by scripts/blog-og-images.cjs:
    // the figures are SVG, which link previews do not show (prod report 2026-12-15).
    return { ...post, thumb: IMAGES[firstImage], ogImage: `/og/blog-${post.slug}.png` };
});

export const getPost = (slug) => posts.find((post) => post.slug === slug) || null;

export default posts;
