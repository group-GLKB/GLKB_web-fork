// Render each blog post's share card, public/og/blog-<slug>.png (1200x630): its title over its
// first figure. og:image must be a raster image (Facebook, LinkedIn, X and Slack do not show an
// SVG). Run after adding a post or changing its first figure:
//   node scripts/blog-og-images.cjs      (CHROMIUM_PATH=... to use a browser already installed)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
const content = path.join(root, 'src/components/Blog/content');
(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const file of fs.readdirSync(content).filter((f) => f.endsWith('.md'))) {
    const md = fs.readFileSync(path.join(content, file), 'utf8');
    const slug = md.match(/^slug:\s*(.+)$/m)[1].trim();
    const title = md.match(/^# (.+)$/m)[1].trim();
    const img = md.match(/!\[[^\]]*\]\(([^)]+)\)/)[1];
    const svg = fs.readFileSync(path.join(root, 'src/img/blog', img), 'utf8');
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    await page.setContent(`<!doctype html><html><body style="margin:0;width:1200px;height:630px;background:#fff;
      font-family:-apple-system,'Helvetica Neue',Arial,sans-serif;display:flex;flex-direction:column;box-sizing:border-box;padding:48px 64px 40px">
      <div style="font-size:15px;letter-spacing:.08em;color:#5b6b8c;font-weight:600">GLKB · FROM THE LAB</div>
      <div style="font-size:40px;line-height:1.15;font-weight:700;color:#111827;margin:10px 0 24px">${esc(title)}</div>
      <div style="flex:1;min-height:0;display:flex;align-items:center;justify-content:center">
        <img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" style="max-width:100%;max-height:100%">
      </div></body></html>`);
    await page.waitForTimeout(300);
    const out = path.join(root, 'public/og', `blog-${slug}.png`);
    await page.screenshot({ path: out });
    console.log(out, fs.statSync(out).size);
  }
  await browser.close();
})();
