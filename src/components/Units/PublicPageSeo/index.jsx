import React from 'react';
import { Helmet } from 'react-helmet-async';
import { useLocation } from 'react-router-dom';
import { canonicalUrlFor } from '../../../config/publicSeo';

// No per-organization page yet (see GEO_FRONTEND_OPPORTUNITIES.md #3): author/publisher are
// inlined here rather than an `@id` reference, so the schema stays self-contained either way.
const GLKB_ORG = {
    '@type': 'Organization', name: 'GLKB', url: 'https://glkb.org',
    logo: { '@type': 'ImageObject', url: 'https://glkb.org/GLKB_logo_icon.png' },
};

// `techArticle` marks an API docs page (TechArticle), so search engines and AI assistants can tell
// documentation from marketing pages.
export default function PublicPageSeo({ title, description, article = false, techArticle = false, image = '/GLKB_logo_icon.png', faqs, datePublished }) {
    const { pathname } = useLocation();
    const url = canonicalUrlFor(pathname);
    const imageUrl = image.startsWith('/') ? `https://glkb.org${image}` : image;
    // A page with its own FAQ carries both types on one JSON-LD object (not a separate <script>,
    // not @graph) so check-public.cjs's "exactly one ld+json block, schema.url === url" checks
    // still hold for every public page, FAQ or not.
    const schema = {
        '@context': 'https://schema.org',
        '@type': faqs?.length ? ['WebPage', 'FAQPage'] : (article ? 'BlogPosting' : (techArticle ? 'TechArticle' : 'WebPage')),
        '@id': url, url, name: title, description,
        ...(article ? {
            headline: title.replace(/ \| GLKB$/, ''),
            image: imageUrl,
            author: GLKB_ORG,
            publisher: GLKB_ORG,
            // No separate last-edited tracking yet, so dateModified just repeats datePublished
            // rather than implying an edit history that isn't recorded anywhere.
            ...(datePublished ? { datePublished, dateModified: datePublished } : {}),
        } : {}),
        ...(techArticle && !article ? {
            headline: title.replace(/ \| API Docs \| GLKB$/, ''),
            image: imageUrl,
            author: GLKB_ORG,
            publisher: GLKB_ORG,
            inLanguage: 'en',
        } : {}),
        ...(faqs?.length ? {
            mainEntity: faqs.map(({ question, answer }) => ({
                '@type': 'Question', name: question,
                acceptedAnswer: { '@type': 'Answer', text: answer },
            })),
        } : {}),
        isPartOf: { '@type': 'WebSite', '@id': 'https://glkb.org/#website', url: 'https://glkb.org/', name: 'GLKB' },
    };
    return <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={url} />
        <meta property="og:type" content={article ? 'article' : 'website'} />
        <meta property="og:image" content={imageUrl} />
        <script type="application/ld+json">{JSON.stringify(schema).replace(/</g, '\\u003c')}</script>
    </Helmet>;
}
