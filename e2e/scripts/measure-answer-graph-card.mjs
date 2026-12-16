/**
 * The answer graph's edge card, laid out as it sits in a chat answer: inside .markdown-body.
 *
 * On glkb.org (2026-12-16) every edge card's "Cited papers" overlapped: the answer sheet's
 * inline-citation rule (`.markdown-body a[href*="pubmed.ncbi.nlm.nih.gov"]`, a 16px-high chip)
 * caught the card's PubMed links, squeezed each title into 16px and spilled its lines over the
 * next title and the heading. AnswerGraph.css now out-ranks it. This reads the real layout back
 * in Chromium, at a desktop and a phone width, with the sheets in both load orders (the chunk
 * that carries AnswerGraph.css can land before or after the chat's).
 *
 * Why a browser and not a jest test: jsdom has no layout engine. Standalone like
 * measure-references-panel.mjs: renders the stylesheets from src, needs no dev server.
 *
 *   node e2e/scripts/measure-answer-graph-card.mjs [--screenshot out.png]
 *
 * Exits non-zero on any overlap. If Chromium is not where playwright expects it, point
 * CHROME_BIN at a chrome/chrome-headless-shell binary.
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const TOKENS = read('src/styles/tokens.css');
const CHAT = read('src/components/LLMAgent/github-markdown-light.css') + read('src/components/LLMAgent/scoped.css');
const GRAPH = read('src/components/AnswerGraph/AnswerGraph.css');

const shotFlag = process.argv.indexOf('--screenshot');
const SHOT = shotFlag >= 0 ? process.argv[shotFlag + 1] : null;

// The card as AnswerGraphV2.jsx's Detail renders it for an edge, with long titles that wrap.
const CARD = `
<div class="markdown-body"><div style="position:relative;width:WIDTHpx;height:640px">
  <div class="ag-detail ag-v2-detail" role="dialog">
    <button type="button" class="ag-detail-close">×</button>
    <div class="ag-detail-kicker">From the answer</div>
    <div class="ag-detail-title">TACSTD2 <span style="color:#1E8E5A">promotes</span> migration and invasion</div>
    <div class="ag-detail-meta">The answer suggests this rather than states it.</div>
    <blockquote class="ag-v2-sentence">TROP2 also acts directly on TNBC cells, regulating proliferation and apoptosis through a Ca2+-dependent endoplasmic-reticulum-stress signaling pathway and promoting migration and invasion through upregulation of EMT markers.</blockquote>
    <div class="ag-detail-kicker ag-v2-section">Cited papers</div>
    <ul class="ag-detail-list ag-v2-papers">
      <li><a href="https://pubmed.ncbi.nlm.nih.gov/31000017/">[17] TROP2 promotes the proliferation of triple-negative breast cancer cells via calcium ion-dependent ER stress signaling</a></li>
      <li><a href="https://pubmed.ncbi.nlm.nih.gov/31000014/">[14] TROP2 is highly expressed in triple-negative breast cancer CTCs and is a potential marker for epithelial mesenchymal CTCs.</a></li>
      <li><a href="https://pubmed.ncbi.nlm.nih.gov/39999999/">PMID 39999999</a></li>
    </ul>
    <div class="ag-detail-kicker ag-v2-section">In GLKB</div>
    <ul class="ag-detail-list"><li>Associated with (12 articles)</li></ul>
    <button type="button" class="ag-v2-show">Show in answer</button>
  </div>
</div>
<p>An inline citation <a href="https://pubmed.ncbi.nlm.nih.gov/31000017/">1</a> stays a chip.</p>
</div>`;

const html = (order, width) => {
    const sheets = order === 'graph-last' ? [CHAT, GRAPH] : [GRAPH, CHAT];
    return `<!doctype html><html><head><style>${TOKENS}</style>${sheets.map((s) => `<style>${s}</style>`).join('')}</head>
<body style="margin:0;font-family:Geist,sans-serif">${CARD.replace('WIDTH', String(width))}</body></html>`;
};

const measure = () => {
    const lines = (el) => {
        const rg = document.createRange();
        rg.selectNodeContents(el);
        const rs = [...rg.getClientRects()].filter((r) => r.width > 0);
        return { top: Math.min(...rs.map((r) => r.top)), bottom: Math.max(...rs.map((r) => r.bottom)),
            left: Math.min(...rs.map((r) => r.left)), right: Math.max(...rs.map((r) => r.right)) };
    };
    const card = document.querySelector('.ag-v2-detail');
    const cr = card.getBoundingClientRect();
    const blocks = [...card.querySelectorAll('.ag-detail-kicker, .ag-detail-title, .ag-detail-meta, .ag-v2-sentence, .ag-detail-list li, .ag-v2-show')]
        .map((el) => ({ name: el.className || el.tagName.toLowerCase(), ...lines(el) }));
    const overlaps = [];
    for (let i = 0; i + 1 < blocks.length; i += 1) {
        if (blocks[i].bottom > blocks[i + 1].top + 0.5) overlaps.push(`${blocks[i].name} over ${blocks[i + 1].name}`);
    }
    const outside = blocks.filter((b) => b.left < cr.left - 0.5 || b.right > cr.right + 0.5).map((b) => b.name);
    const link = getComputedStyle(card.querySelector('.ag-v2-papers a'));
    const chip = document.querySelector('p a[href*="pubmed.ncbi.nlm.nih.gov"]');
    return {
        overlaps, outside,
        linkDisplay: link.display, linkBackground: link.backgroundColor, linkFontSize: link.fontSize,
        chipDisplay: getComputedStyle(chip).display, chipHeight: Math.round(chip.getBoundingClientRect().height),
    };
};

const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {});
let fail = 0;
const check = (ok, label, have) => {
    if (!ok) fail += 1;
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(52)} ${have}`);
};

console.log('Answer graph edge card inside .markdown-body, measured in Chromium\n');
for (const [viewport, width] of [[{ width: 1440, height: 900 }, 900], [{ width: 390, height: 844 }, 366]]) {
    for (const order of ['graph-last', 'graph-first']) {
        const page = await browser.newPage({ viewport });
        await page.setContent(html(order, width));
        const got = await page.evaluate(measure);
        const at = `${viewport.width}px, ${order}`;
        check(got.overlaps.length === 0, `no block runs into the next (${at})`, got.overlaps.join('; ') || 'none');
        check(got.outside.length === 0, `text stays inside the card (${at})`, got.outside.join('; ') || 'none');
        check(got.linkDisplay === 'inline' && got.linkBackground === 'rgba(0, 0, 0, 0)',
            `paper links are plain links (${at})`, `${got.linkDisplay}, ${got.linkBackground}, ${got.linkFontSize}`);
        check(got.chipDisplay === 'inline-flex' && got.chipHeight === 16,
            `the answer's own citation is still a 16px chip (${at})`, `${got.chipDisplay}, ${got.chipHeight}px`);
        if (SHOT && viewport.width === 390 && order === 'graph-last') await page.screenshot({ path: SHOT, fullPage: true });
        await page.close();
    }
}
await browser.close();

console.log(`\n${fail === 0 ? 'ALL OK' : `${fail} FAILED`}`);
process.exit(fail === 0 ? 0 : 1);
