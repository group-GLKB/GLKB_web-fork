/*
 * The API documentation's pages, in the order the sidebar lists them.
 *
 * Rewritten on 2026-12-16 against the API the backend actually serves (glkb-backend
 * app/api/v1/api_key_agent.py), and again the same day when that API was rebuilt around one
 * agent with five effort levels: /api-key-agent/ask and /stream take `effort` (low, medium,
 * high, extra, max), /run collects an extra / max report, /cite and /side-chat are unchanged,
 * and /investigate* is gone. Every slug must also be in config/publicSeo.js DOC_SLUGS, or the
 * build stops.
 */
import annotatingExperimentalResultsMd
  from './docs/annotating-experimental-results.md';
import askMd from './docs/ask.md';
import authenticationMd from './docs/authentication.md';
import billingAndLimitsMd from './docs/billing-and-limits.md';
import choosingAnEndpointMd from './docs/choosing-an-endpoint.md';
import citeMd from './docs/cite.md';
import collectingResultsMd from './docs/collecting-results.md';
import drugTargetInvestigationMd from './docs/drug-target-investigation.md';
import effortLevelsMd from './docs/effort-levels.md';
import errorsMd from './docs/errors.md';
import geneListPrioritizationMd from './docs/gene-list-prioritization.md';
import howGlkbWorksMd from './docs/how-glkb-works.md';
import knowledgeGraphSearchMd from './docs/knowledge-graph-search.md';
import mcpConnectorMd from './docs/mcp-connector.md';
import modelsMd from './docs/models.md';
import promptTemplatesMd from './docs/prompt-templates.md';
import quickstartMd from './docs/quickstart.md';
import runningManyQuestionsMd from './docs/running-many-questions.md';
import sideChatMd from './docs/side-chat.md';
import streamMd from './docs/stream.md';
import variantAndGwasInterpretationMd
  from './docs/variant-and-gwas-interpretation.md';

export const DOCS_CATEGORIES = [
    {
        id: 'get-started',
        label: 'Get Started',
        pages: [
            {
                slug: 'overview',
                title: 'Overview',
                layout: 'overview-landing',
                description: 'Cited answers from the biomedical literature, over HTTP.',
            },
            {
                slug: 'quickstart',
                title: 'Quickstart',
                markdown: quickstartMd,
                description: 'Create a key and make your first call.',
            },
            {
                slug: 'authentication',
                title: 'Authentication and keys',
                markdown: authenticationMd,
                description: 'How to send your key, and how to keep it safe.',
            },
            {
                slug: 'billing-and-limits',
                title: 'Billing and limits',
                markdown: billingAndLimitsMd,
                description: 'What a call costs, when you are charged, and how many calls can run at once.',
            },
        ],
    },
    {
        id: 'guides',
        label: 'Guides',
        pages: [
            {
                slug: 'how-glkb-works',
                title: 'How GLKB answers',
                markdown: howGlkbWorksMd,
                description: 'Where answers come from, and how they cite their sources.',
            },
            {
                slug: 'choosing-an-endpoint',
                title: 'Choosing an endpoint',
                markdown: choosingAnEndpointMd,
                description: 'Ask, Stream, Cite or Side chat, and which effort level: what fits your job.',
            },
            {
                slug: 'running-many-questions',
                title: 'Running many questions',
                markdown: runningManyQuestionsMd,
                description: 'Ask about hundreds of genes or drugs, within the limits.',
            },
            {
                slug: 'prompt-templates',
                title: 'Prompt templates',
                markdown: promptTemplatesMd,
                description: 'Write questions that come back in a shape your code can parse.',
            },
            {
                slug: 'mcp-connector',
                title: 'Use GLKB in Claude or ChatGPT',
                markdown: mcpConnectorMd,
                description: 'Connect GLKB to an AI assistant through MCP.',
            },
        ],
    },
    {
        id: 'use-cases',
        label: 'Use Cases',
        pages: [
            {
                slug: 'gene-list-prioritization',
                title: 'Gene List Prioritization',
                markdown: geneListPrioritizationMd,
                description: 'Score candidate genes against the literature.',
            },
            {
                slug: 'annotating-experimental-results',
                title: 'Annotating Experimental Results',
                markdown: annotatingExperimentalResultsMd,
                description: 'Put a literature note next to every gene in a results table.',
            },
            {
                slug: 'drug-target-investigation',
                title: 'Drug Target Investigation',
                markdown: drugTargetInvestigationMd,
                description: 'Build a cited dossier for each candidate target.',
            },
            {
                slug: 'variant-and-gwas-interpretation',
                title: 'Variant & GWAS Interpretation',
                markdown: variantAndGwasInterpretationMd,
                description: 'Read the literature behind fine-mapped loci and variants.',
            },
            {
                slug: 'use-case-gallery',
                title: 'Use Case Gallery',
                layout: 'use-case-gallery',
                description: 'Question templates for common research workflows.',
            },
        ],
    },
    {
        id: 'api-reference',
        label: 'API Reference',
        pages: [
            {
                slug: 'effort-levels',
                title: 'Effort levels',
                markdown: effortLevelsMd,
                description: 'Low, Medium, High, Extra, Max: what each level does, how long it takes and what it costs.',
            },
            {
                slug: 'ask',
                title: 'Ask',
                markdown: askMd,
                description: 'POST /api-key-agent/ask: a cited answer or report as one JSON response.',
            },
            {
                slug: 'stream',
                title: 'Stream',
                markdown: streamMd,
                description: 'POST /api-key-agent/stream: the same, with progress while GLKB works.',
            },
            {
                slug: 'collecting-results',
                title: 'Collecting results',
                markdown: collectingResultsMd,
                description: 'GET /api-key-agent/run: collect an Extra report by its run ID or conversation.',
            },
            {
                slug: 'cite',
                title: 'Cite',
                markdown: citeMd,
                description: 'POST /api-key-agent/cite: the papers a sentence should cite.',
            },
            {
                slug: 'side-chat',
                title: 'Side chat',
                markdown: sideChatMd,
                description: 'POST /api-key-agent/side-chat: a quick question about an earlier answer.',
            },
            {
                slug: 'models',
                title: 'Models',
                markdown: modelsMd,
                description: 'GET /new-llm-agent/models: the models you can name.',
            },
            {
                slug: 'knowledge-graph-search',
                title: 'Knowledge graph search',
                markdown: knowledgeGraphSearchMd,
                description: 'GET /search/*: look up entities, papers and relationships directly.',
            },
            {
                slug: 'errors',
                title: 'Errors',
                markdown: errorsMd,
                description: 'Every status code the API returns, and what to do about it.',
            },
        ],
    },
];

export const flattenDocsPages = (categories) => categories.flatMap((category) =>
    category.pages.map((page) => ({
        ...page,
        categoryId: category.id,
        categoryLabel: category.label,
    }))
);
