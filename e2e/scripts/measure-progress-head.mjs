/**
 * The progress panel's head (ChatProgress and InvestigateProgress share it): icon, stage title,
 * caret on the left, the clock on the right.
 *
 * On a phone (glkb.org, 2026-12-16) the nowrap title kept its full width, ran under the clock
 * ("Searching the literature and the knowledge graph" over "0:08") and squeezed the icon to
 * nothing. scoped.css now lets the title shrink and cut with an ellipsis. This reads the real
 * layout back in Chromium at a desktop width and three phone widths, with the longest stage
 * titles of both panels.
 *
 * Why a browser and not a jest test: jsdom has no layout engine. Standalone like
 * measure-references-panel.mjs: renders scoped.css from src, needs no dev server.
 *
 *   node e2e/scripts/measure-progress-head.mjs [--screenshot out.png]
 *
 * Exits non-zero on any failure. If Chromium is not where playwright expects it, point
 * CHROME_BIN at a chrome/chrome-headless-shell binary.
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const TOKENS = read('src/styles/tokens.css');
const CSS = read('src/components/LLMAgent/scoped.css');

const shotFlag = process.argv.indexOf('--screenshot');
const SHOT = shotFlag >= 0 ? process.argv[shotFlag + 1] : null;

// MUI's SvgIcon base rule, inlined: scoped.css only overrides it (measure-references-panel.mjs
// does the same for its MUI parts). MUI's own sheet sets flex-shrink: 0 on every icon.
const MUI = '.MuiSvgIcon-root{user-select:none;width:1em;height:1em;display:inline-block;fill:currentColor;flex-shrink:0;font-size:1.5rem}';
const icon = (cls) => `<svg class="MuiSvgIcon-root ${cls}" focusable="false" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/></svg>`;
// The head as ChatProgress.jsx renders it; InvestigateProgress.jsx adds a notify button on the right.
const head = (title, investigate) => `
<div class="ip-shell chat-progress" style="padding:0 16px">
  <div class="ip-head">
    <button type="button" class="ip-head-left">${icon('ip-head-icon chat-progress-icon')}
      <span class="ip-head-title">${title}</span>${icon('ip-head-caret')}</button>
    <div class="ip-head-right">
      <span class="ip-elapsed">${icon('')}12:08</span>
      ${investigate ? `<button type="button" class="ip-notify">${icon('')}Notify me</button>` : ''}
    </div>
  </div>
</div>`;

const CASES = [
    ['Searching the literature and the knowledge graph', false],
    ['Verifying every conclusion against its cited evidence', true],
];

const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {});
let fail = 0;
const check = (ok, label, have) => {
    if (!ok) fail += 1;
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(60)} ${have}`);
};

console.log('Progress panel head, measured in Chromium\n');
for (const width of [1440, 390, 360, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 400 } });
    await page.setContent(`<!doctype html><html><head><style>${TOKENS}${MUI}${CSS}</style></head>
<body style="margin:0;font-family:Geist,sans-serif">${CASES.map(([t, inv]) => head(t, inv)).join('')}</body></html>`);
    const got = await page.evaluate(() => [...document.querySelectorAll('.ip-head')].map((h) => {
        const r = (sel) => h.querySelector(sel).getBoundingClientRect();
        const title = h.querySelector('.ip-head-title');
        return {
            text: title.textContent,
            titleRight: r('.ip-head-title').right, caretRight: r('.ip-head-caret').right,
            clockLeft: r('.ip-head-right').left, clockRight: r('.ip-head-right').right, headRight: h.getBoundingClientRect().right,
            iconWidth: r('.ip-head-icon').width, caretWidth: r('.ip-head-caret').width,
            titleHeight: r('.ip-head-title').height, cut: title.scrollWidth > title.clientWidth,
        };
    }));
    got.forEach((g) => {
        const at = `${width}px, "${g.text.slice(0, 22)}…"`;
        check(g.titleRight <= g.clockLeft + 0.5 && g.caretRight <= g.clockLeft + 0.5, `title and caret end before the clock (${at})`,
            `title ${Math.round(g.titleRight)} caret ${Math.round(g.caretRight)} clock ${Math.round(g.clockLeft)}`);
        check(g.clockRight <= g.headRight + 0.5, `clock stays inside the head (${at})`, `${Math.round(g.clockRight)} <= ${Math.round(g.headRight)}`);
        check(g.iconWidth === 16 && g.caretWidth === 16, `icon and caret keep 16px (${at})`, `${g.iconWidth} / ${g.caretWidth}`);
        check(g.titleHeight <= 26, `title stays on one line (${at})`, `${Math.round(g.titleHeight)}px${g.cut ? ', cut with an ellipsis' : ''}`);
    });
    if (SHOT && width === 390) await page.screenshot({ path: SHOT });
    await page.close();
}
await browser.close();

console.log(`\n${fail === 0 ? 'ALL OK' : `${fail} FAILED`}`);
process.exit(fail === 0 ? 0 : 1);
