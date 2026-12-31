/**
 * The marketing shell — the navigation bar, the closing call to action and the
 * post card, from Figma 604:7226.
 *
 * About and the blog articles are one site: the articles are listed on About
 * under "From the Lab", and both ends of every page are these components.
 */
import './scoped.css';

import React from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { CITE_PAGE_PATH } from '../../config/citeApp';
import { ABOUT_PATH, CHAT_HOME_PATH } from '../../config/entryRoutes';
import { SHOW_API_DOCS, SUGGESTIONS_ENABLED } from '../../config/features';
import citeAppIcon from '../../img/cite/app-icon.png';
import { openSuggestions } from '../../utils/suggestions';

// The app's own mark and wordmark, not the About-only lockup that used to sit here:
// this is one site, and the logo above the marketing pages is the logo above the app.
import siteMark from '../../img/GLKB_logo_icon.png';
import siteWordmark from '../../img/navbar/logo.png';

/** Where the article list lives now that About owns it. */
export const BLOG_LIST_PATH = '/#from-the-lab';
export const DEMO_VIDEO_ID = '63b3-MuTUCA';
export const DEMO_VIDEO_URL = `https://www.youtube.com/watch?v=${DEMO_VIDEO_ID}`;

const DATASET_URL = 'https://available-inventions.umich.edu/product/genomic-literature-knowledge-base';

/**
 * `onGetStarted` is passed in rather than reached for: the shell has no business
 * knowing about auth, and pulling AuthContext in here drags axios into the test
 * graph of every page that renders a nav.
 */
export const SiteNav = ({ active, onGetStarted }) => {
    const navigate = useNavigate();

    return (
        <header className="site-nav">
            <Link
                to={ABOUT_PATH}
                className="site-nav-logo"
                aria-label="GLKB"
            >
                <img className="site-logo-mark" src={siteMark} alt="" />
                <img className="site-logo-wordmark" src={siteWordmark} alt="GLKB" />
            </Link>
            <nav className="site-nav-actions" aria-label="Site">
                {active === 'home' ? null : (
                    <Link to={ABOUT_PATH} className="site-nav-link site-nav-link--home">
                        Home
                    </Link>
                )}
                {/* Our Blog is hidden from the bar. The articles are a section of About
                    rather than a page of their own, so the link pointed at an anchor on
                    the page the reader was most likely already on. They are still reached
                    from "From the Lab", and BLOG_LIST_PATH still routes. */}
                {/* GLKB Cite's standing place in the bar, with the app's own icon. The news
                    strip that announced it can be closed; this cannot. */}
                <Link
                    to={CITE_PAGE_PATH}
                    className={`site-nav-link site-nav-link--cite${active === 'cite' ? ' is-active' : ''}`}
                    aria-current={active === 'cite' ? 'page' : undefined}
                >
                    <img className="site-nav-cite-icon" src={citeAppIcon} alt="" />
                    {/* One flex item for the words, so the icon's gap is not also put before "for Mac". */}
                    <span>GLKB Cite<span className="site-nav-link-more"> for Mac</span></span>
                </Link>
                <a
                    href={DATASET_URL} target="_blank" rel="noopener noreferrer"
                    className="site-nav-link"
                >
                    License the Dataset
                </a>
                <button
                    type="button"
                    className="site-nav-cta"
                    onClick={onGetStarted || (() => navigate(CHAT_HOME_PATH))}
                >
                    Try GLKB
                </button>
            </nav>
        </header>
    );
};

/** `onViewDemo` lets a page play the demo in place; without it the button opens YouTube. */
export const SiteFooter = ({ withCta = true, onViewDemo }) => {
    const navigate = useNavigate();

    return (
        <>
            {withCta && (
            <section className="site-cta">
                <p className="site-cta-eyebrow">Get Started</p>
                <h2 className="site-cta-title">Start your literature review in minutes.</h2>
                <div className="site-cta-actions">
                    <button type="button" className="site-button" onClick={() => navigate(CHAT_HOME_PATH)}>
                        Try GLKB
                    </button>
                    <button type="button" className="site-button site-button--ghost" onClick={onViewDemo || (() => window.open(DEMO_VIDEO_URL, '_blank', 'noopener,noreferrer'))}>
                        View Demo
                    </button>
                </div>
            </section>
            )}
            <footer className="site-footer">
                <span className="site-footer-logo">
                    <img className="site-logo-mark" src={siteMark} alt="" />
                    <img className="site-logo-wordmark" src={siteWordmark} alt="GLKB" />
                </span>
                <div className="site-footer-row">
                    <div className="site-footer-links">
                        <Link to={CHAT_HOME_PATH}>Chat</Link>
                        <Link to={CITE_PAGE_PATH}>GLKB Cite for Mac</Link>
                        {SHOW_API_DOCS && <Link to="/api-docs">API Docs</Link>}
                        <Link to="/terms">Terms of Use</Link>
                        <Link to="/privacy">Privacy Policy</Link>
                        {/* No refund policy page exists yet: until one does, refunds go through Contact Us. */}
                        <Link to="/contact">Refund &amp; Cancellation</Link>
                        <Link to="/contact">Contact Us</Link>
                        {SUGGESTIONS_ENABLED && (
                            <button type="button" onClick={openSuggestions}>Suggestions</button>
                        )}
                    </div>
                    <span className="site-footer-copyright">© 2026 Liu Lab</span>
                </div>
            </footer>
        </>
    );
};

/**
 * Figma 604:7276 — a 17px-padded card: muted thumbnail, date, one-line title
 * and an excerpt clamped to two lines.
 */
export const PostCard = ({ post }) => (
    <Link to={`/blog/${post.slug}`} className="site-card">
        <span className="site-card-thumb">
            {post.thumb ? <img src={post.thumb} alt="" /> : null}
        </span>
        <span className="site-card-date">{post.date}</span>
        <span className="site-card-title" title={post.cardTitle || post.title}>
            {post.cardTitle || post.title}
        </span>
        <span className="site-card-excerpt">{post.lede}</span>
    </Link>
);

export default SiteNav;
