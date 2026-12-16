# Public HTML deployment

`npm ci` and `npm run build` now generate public HTML after CRA builds the application.
The postbuild step uses Node/esbuild and React server rendering, not a browser or production API.
Keep devDependencies installed in the build stage. Publish `build` as before. If the current
Amplify build command invokes `craco build` directly, change it to `npm run build` so postbuild runs.

Run `node scripts/check-public.cjs` after the build. This checks the actual shipped HTML,
metadata, schema, links, assets, sitemap and the private application fallback.

## Amplify action required

New public routes need their own rules before the SPA fallback. The Contact Us page uses
`/contact` → `/contact/index.html` (200 rewrite) and `/contact/` → `/contact` (301).
These are included in the generated `build/amplify-redirects.json`.

Repository files cannot change Amplify's saved **Rewrites and redirects** settings.
Dev and production share an Amplify app: its rewrite rules affect both branches. Deploy the
new route to both before adding these two Contact rules, ahead of the existing SPA fallback.
The generated `build/amplify-redirects.json` is the complete reference. Preserve existing API
proxies, domain/HTTPS redirects and unrelated rules rather than replacing the saved JSON.
On an app that still rewrites all routes to `/index.html`, replace that old SPA fallback with
the generated public-page rules and `/app.html` fallback after all branches have those files.

Before changing shared rules, check `/app.html` on each deployed branch: it must contain
the new app shell with `noindex, nofollow` and the current build's JS assets. HTTP 200 alone
is insufficient: the old SPA catch-all may serve the old home-page shell for that URL.

The order matters: legacy addresses get 301 redirects, each public route gets its own HTML,
and extensionless application routes fall back to `/app.html` (noindex). Requests for missing
static assets must remain errors, not receive home-page HTML. The root `/` serves `index.html`.
There are meta-refresh/link fallback files for legacy URLs, but these are not HTTP 301s;
the Amplify rules are required for proper HTTP redirects.

Verify actual hosting, not only the browser UI:

- `/` has product text, FAQs and article links without JS.
- `/blog/glkb-knowledge-graph` and `/api-docs/quickstart` return distinct bodies and metadata,
  both `index, follow`.
- `/about` returns HTTP 301 to `/`; `/blog` to `/#from-the-lab`.
- `/chat/<id>` still boots the application, with no public conversation HTML or index permission.
- `/sitemap.xml` contains canonical content URLs, not app dashboards or redirect aliases.
- API Docs (`/api-docs` and its 22 subpages) are public and indexed while
  `src/config/features.js` `API_DOCS_ON_PRODUCTION` is `true` (since 2026-12-16): each is
  prerendered with `index, follow`, a self canonical and TechArticle JSON-LD, and is in the
  sitemap and `llms.txt`. `/api-docs/overview` is a `noindex` stub and a 301 to `/api-docs`.
  Each docs page needs its two rules in Amplify (48 in all, in `build/amplify-redirects.json`);
  without them `/api-docs/<page>` falls through to `/app.html`, which is `noindex`.
- `/llms.txt` (llmstxt.org) lists the same pages as the sitemap, by section, for AI assistants
  and their crawlers. The build writes it; it needs no Amplify rule, because the `/app.html`
  fallback only matches paths without a dot.

Canonical URLs deliberately remain `https://glkb.org`, including on dev. Do not submit the
dev hostname to Search Console. Consider hosting-level noindex/access protection for the dev
domain; do not publish that restriction on glkb.org. No analytics or research queries are sent
by prerendering. Text claims and pricing policy were not changed in this technical SEO update.

## Search Console (after production deployment, not after dev push)

1. Submit/resubmit `https://glkb.org/sitemap.xml` in Sitemaps.
2. URL Inspection → Test live URL for `/` and both blog URLs.
   Check fetched HTML, index permission, declared canonical and rendered content.
3. Request indexing for those representative pages after the live checks pass.
4. Request indexing for `/api-docs` and `/api-docs/quickstart` after their live checks pass;
   the other docs pages are found through the sitemap and their links.
5. Review indexing/crawl reports later. Submission is not a guarantee of indexing/ranking.

No new Search Console property, robots permission or GPTBot permission is required: robots.txt
allows every crawler. CDN crawler restrictions still need separate log/access checks.

## IndexNow (Bing, Yandex, Naver, Seznam; not Google)

`public/bff4c60a48d6d0f79227c55eb1433d2c.txt` is the IndexNow key file. It ships with every build,
and `check-public.cjs` checks it. The key is public by design: engines fetch this file to confirm
the site sent the notice. The build never submits anything, and neither do dev or test.

After a production deploy is live, run from any checkout:

```bash
npm run indexnow                                         # dry run: checks the live key, prints the request
npm run indexnow -- --submit https://glkb.org/contact    # send only the pages that changed
npm run indexnow -- --submit                             # send every URL in the live sitemap
```

The script stops without sending if `https://glkb.org/<key>.txt` is not live, so it cannot run
before production has the key file. Send changed pages only; resending unchanged URLs on every
deploy can get submissions throttled. HTTP 200 means accepted, 202 means the key is still being
verified, 403 means the key file was not found, and 422 means a URL is not on glkb.org.
No Amplify rule is needed: the `/app.html` fallback only matches paths without a dot.
