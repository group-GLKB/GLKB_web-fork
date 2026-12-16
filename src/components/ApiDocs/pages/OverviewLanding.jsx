import React, {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  PaidOutlined as PaidOutlinedIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
  ZoomOutMap as ZoomOutMapIcon,
} from '@mui/icons-material';

import dnaIcon from '../../../img/apidoc/dna.svg';
import relationIcon from '../../../img/apidoc/rel.svg';

const FormatImageBreakLeftSymbolIcon = ({ className, sx }) => (
    <span
        className={`material-symbols-outlined ${className || ''}`.trim()}
        style={{
            fontSize: sx?.fontSize ?? 20,
            color: sx?.color ?? 'inherit',
            lineHeight: 1,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
        }}
        aria-hidden="true"
    >
        format_image_break_left
    </span>
);

// What the API is for, in the reader's terms. Rewritten 2026-12-16 against the real API: the
// claims before ("1,500 genes in ~30 minutes", "consistent output every time", "never
// fabricated") described a batch endpoint that did not exist and promised what a language
// model cannot. Updated the same day for the rebuilt API: one agent, with an effort level per
// question, from a quick answer to a research report.
const WHY_GLKB_ITEMS = [
    {
        title: 'Cited answers',
        body: 'Each claim in an answer cites the PubMed paper it rests on, with the sentence from that paper that supports it.',
        icon: VerifiedUserOutlinedIcon,
    },
    {
        title: 'Built for lists',
        body: 'Ask about hundreds of genes, variants or drugs from your own code, up to 10 questions at a time per key.',
        icon: ZoomOutMapIcon,
    },
    {
        title: 'Your format',
        body: 'Ask for named fields, a table or a score in your question, and the answer comes back in that shape.',
        icon: FormatImageBreakLeftSymbolIcon,
    },
    {
        title: 'Pay per call',
        body: 'Each call costs what it took to run: a few cents for an answer, about $0.10 to $0.30 for a research report. A call that fails costs nothing.',
        icon: PaidOutlinedIcon,
    },
];

const WORKFLOW_ROWS = [
    {
        workflow: 'Gene Prioritization',
        input: 'Candidate genes from a screen or a GWAS',
        output: 'Literature score + evidence + PMIDs per gene',
    },
    {
        workflow: 'DEG Annotation',
        input: 'Differentially expressed genes from RNA-seq',
        output: 'Function, disease association, stress direction per gene',
    },
    {
        workflow: 'Drug Target Dossiers',
        input: 'Candidate drug targets',
        output: 'Mechanism, human genetics, known modulators, clinical stage',
    },
    {
        workflow: 'GWAS Locus Interpretation',
        input: 'Genes at fine-mapped GWAS loci',
        output: 'Functional evidence, model organism phenotype, priority tier',
    },
    {
        workflow: 'Variant Interpretation',
        input: 'Gene:variant strings from exome sequencing',
        output: 'Domain context, pathogenic variant literature, ClinVar context',
    },
    {
        workflow: 'Proteomics Annotation',
        input: 'Proteins from a mass-spec experiment',
        output: 'Known function, interaction partners, perturbation evidence',
    },
];

export const OVERVIEW_SEARCH_SECTIONS = [
    {
        anchorId: 'glkb-api',
        heading: 'GLKB API',
        text:
            'Ask GLKB a biomedical question from your own code and get back an answer that cites the PubMed papers it rests on. Choose how deep it goes: a cited answer in seconds, or a research report in minutes. Send one question, or one per gene, variant or drug in a list. GLKB draws on 41.2M+ papers and a knowledge graph of 3.71M+ biomedical terms.',
    },
    {
        anchorId: 'beyond-manual-review',
        heading: 'Beyond Manual Review',
        text:
            'Reading the literature on every gene in a long list by hand takes weeks. GLKB reads it for you and shows where each answer comes from, so you can check what matters.',
    },
    {
        anchorId: 'why-glkb',
        heading: 'Why GLKB',
        text: WHY_GLKB_ITEMS.map((item) => `${item.title}: ${item.body}`).join(' '),
    },
    {
        anchorId: 'what-you-can-build',
        heading: 'What You Can Build',
        text: WORKFLOW_ROWS
            .map((row) => `${row.workflow}. What you send: ${row.input}. What you get back: ${row.output}.`)
            .join(' '),
    },
    {
        anchorId: 'knowledge-base',
        heading: 'Knowledge Base',
        text:
            'GLKB is built from PubMed: 41.2M+ papers, 3.71M+ biomedical terms (genes, diseases, chemicals, variants and more) and 14.6M+ relationships between them, each linked to the papers that report it. Searches also reach PubMed directly, so recent papers are found too.',
    },
];

const NAV_ITEMS = [
    { id: 'glkb-api', label: 'GLKB API' },
    { id: 'beyond-manual-review', label: 'Beyond Manual Review' },
    { id: 'why-glkb', label: 'Why GLKB' },
    { id: 'what-you-can-build', label: 'What You Can Build' },
    { id: 'knowledge-base', label: 'Knowledge Base' },
];

const resolveImageAssetUrl = (assetPath = '') => {
    if (!assetPath || typeof assetPath !== 'string') return assetPath;
    if (/^(https?:)?\/\//i.test(assetPath) || assetPath.startsWith('data:') || assetPath.startsWith('blob:') || assetPath.startsWith('/')) {
        return assetPath;
    }

    const normalizedAssetPath = assetPath.replace(/^\.\//, '').replace(/^\/+/, '');
    const publicUrl = process.env.PUBLIC_URL || '';
    const normalizedPublicBase = publicUrl === '.'
        ? ''
        : publicUrl.replace(/\/+$/, '').replace(/^\/+/, '');
    const basePath = normalizedPublicBase ? `/${normalizedPublicBase}` : '';

    return `${window.location.origin}${basePath}/${normalizedAssetPath}`;
};

const OverviewLanding = ({ navigate }) => {
    const [activeNavId, setActiveNavId] = useState(NAV_ITEMS[0]?.id || '');
    const [indexMenuOpen, setIndexMenuOpen] = useState(false);
    const overviewRootRef = useRef(null);
    const indexMenuTimersRef = useRef({ open: null, close: null });

    useEffect(() => {
        if (NAV_ITEMS.length === 0) return;
        setActiveNavId(NAV_ITEMS[0].id);
    }, []);

    useEffect(() => {
        const root = overviewRootRef.current;
        const scrollContainer = root?.closest('.api-docs-content-pane');
        if (!scrollContainer || NAV_ITEMS.length === 0) return undefined;

        const syncActiveItem = () => {
            const containerTop = scrollContainer.getBoundingClientRect().top;
            const threshold = 160;
            let currentId = NAV_ITEMS[0].id;

            NAV_ITEMS.forEach((item) => {
                const element = document.getElementById(item.id);
                if (!element) return;
                const top = element.getBoundingClientRect().top - containerTop;
                if (top <= threshold) {
                    currentId = item.id;
                }
            });

            setActiveNavId(currentId);
        };

        syncActiveItem();
        scrollContainer.addEventListener('scroll', syncActiveItem);
        return () => scrollContainer.removeEventListener('scroll', syncActiveItem);
    }, []);

    useEffect(() => () => {
        if (indexMenuTimersRef.current.open) clearTimeout(indexMenuTimersRef.current.open);
        if (indexMenuTimersRef.current.close) clearTimeout(indexMenuTimersRef.current.close);
    }, []);

    const openIndexMenuWithDelay = () => {
        if (indexMenuTimersRef.current.close) {
            clearTimeout(indexMenuTimersRef.current.close);
            indexMenuTimersRef.current.close = null;
        }
        if (indexMenuOpen) return;
        if (!indexMenuTimersRef.current.open) {
            indexMenuTimersRef.current.open = setTimeout(() => {
                setIndexMenuOpen(true);
                indexMenuTimersRef.current.open = null;
            }, 140);
        }
    };

    const closeIndexMenuWithDelay = () => {
        if (indexMenuTimersRef.current.open) {
            clearTimeout(indexMenuTimersRef.current.open);
            indexMenuTimersRef.current.open = null;
        }
        if (!indexMenuOpen) return;
        if (!indexMenuTimersRef.current.close) {
            indexMenuTimersRef.current.close = setTimeout(() => {
                setIndexMenuOpen(false);
                indexMenuTimersRef.current.close = null;
            }, 260);
        }
    };

    const activeNavIndex = Math.max(0, NAV_ITEMS.findIndex((item) => item.id === activeNavId));

    const handleNavClick = (targetId) => {
        const target = document.getElementById(targetId);
        if (!target) return;
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    return (
        <div ref={overviewRootRef} className="api-docs-overview-wrap">
            <div className="api-docs-markdown-wrap">
                <article className="api-docs-content api-docs-overview-content">
                <section id="glkb-api" className="api-docs-overview-hero">
                    <div className="api-docs-overview-hero-card">
                        <div className="api-docs-overview-copy">
                            <h1>GLKB API</h1>
                            <p>
                                Ask GLKB a biomedical question from your own code and get back an
                                answer that cites the PubMed papers it rests on. Choose how deep it
                                goes: a cited answer in seconds, or a research report in minutes.
                                Send one question, or one per gene, variant or drug in a list. GLKB
                                draws on 41.2M+ papers and a knowledge graph of 3.71M+ biomedical
                                terms.
                            </p>
                            <div className="api-docs-overview-actions">
                                <button
                                    type="button"
                                    className="api-docs-pill-btn primary"
                                    onClick={() => navigate('/api-docs/quickstart')}
                                >
                                    Get Started
                                </button>
                                <button
                                    type="button"
                                    className="api-docs-pill-btn muted"
                                    onClick={() => navigate('/api-page')}
                                >
                                    Get API Key
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="api-docs-overview-stats" aria-label="Knowledge graph stats">
                        <article className="api-docs-overview-stat-card">
                            <div className="api-docs-overview-stat-copy">
                                <p>3.71M+</p>
                                <h3>Biomedical Terms</h3>
                            </div>
                            <img src={resolveImageAssetUrl(dnaIcon)} alt="Biomedical terms" className="api-docs-overview-stat-icon" />
                        </article>

                        <article className="api-docs-overview-stat-card">
                            <div className="api-docs-overview-stat-copy">
                                <p>14.6M+</p>
                                <h3>Relationships</h3>
                            </div>
                            <img src={resolveImageAssetUrl(relationIcon)} alt="Relationships" className="api-docs-overview-stat-icon" />
                        </article>
                    </div>
                </section>

                <div id="beyond-manual-review" className="api-docs-overview-anchor" aria-hidden="true" />

                <section id="why-glkb" className="api-docs-overview-section">
                    <h2>Why GLKB</h2>
                    <div className="api-docs-overview-why-grid">
                        {WHY_GLKB_ITEMS.map((item) => {
                            const Icon = item.icon;
                            return (
                                <article key={item.title} className="api-docs-overview-why-item">
                                    <h3>
                                        <span>{item.title}</span>
                                        <Icon
                                            className="api-docs-overview-why-icon"
                                            sx={{ fontSize: 20, color: 'var(--color-brand-primary)' }}
                                        />
                                    </h3>
                                    <p>{item.body}</p>
                                </article>
                            );
                        })}
                    </div>
                </section>

                <section id="what-you-can-build" className="api-docs-overview-section">
                    <h2>What you can build</h2>
                    <div className="api-docs-overview-table">
                        <div className="api-docs-overview-table-row header">
                            <div>Workflow</div>
                            <div>What you send</div>
                            <div>What you get back</div>
                        </div>
                        {WORKFLOW_ROWS.map((row) => (
                            <div key={row.workflow} className="api-docs-overview-table-row">
                                <div>{row.workflow}</div>
                                <div>{row.input}</div>
                                <div>{row.output}</div>
                            </div>
                        ))}
                    </div>
                </section>

                <section id="knowledge-base" className="api-docs-overview-section">
                    <h2>Knowledge base</h2>
                    <p>
                        GLKB is built from PubMed: 41.2M+ papers, 3.71M+ biomedical terms (genes,
                        diseases, chemicals, variants and more) and 14.6M+ relationships between them,
                        each linked to the papers that report it. Searches also reach PubMed directly,
                        so recent papers are found too.
                    </p>
                </section>
                <div className="api-docs-overview-end-space" aria-hidden="true" />
                </article>
            </div>

            <aside className="api-docs-index-rail" aria-label="Overview navigator">
                <div
                    className="api-docs-index-hover-wrap"
                    onMouseEnter={openIndexMenuWithDelay}
                    onMouseLeave={closeIndexMenuWithDelay}
                >
                    <nav className={`api-docs-index-menu${indexMenuOpen ? ' visible' : ''}`}>
                        {NAV_ITEMS.map((item) => {
                            const isActive = item.id === activeNavId;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    className={`api-docs-index-menu-item${isActive ? ' active' : ''}`}
                                    title={item.label}
                                    aria-label={item.label}
                                    onClick={() => handleNavClick(item.id)}
                                >
                                    <span className="api-docs-index-menu-item-label">{item.label}</span>
                                </button>
                            );
                        })}
                    </nav>

                    <button
                        type="button"
                        className="api-docs-index-compact"
                        aria-label={`Section ${activeNavIndex + 1} of ${NAV_ITEMS.length}`}
                    >
                        <div className="api-docs-index-compact-bars" aria-hidden="true">
                            {NAV_ITEMS.map((item, idx) => (
                                <span
                                    key={item.id}
                                    className={`api-docs-index-compact-bar${idx === activeNavIndex ? ' active' : ''}`}
                                />
                            ))}
                        </div>
                    </button>
                </div>
            </aside>
        </div>
    );
};

export default OverviewLanding;
