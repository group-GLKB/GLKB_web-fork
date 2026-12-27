/**
 * Deployment switches.
 *
 * This file is intentionally the ONLY thing that differs between `master` and
 * `production` — every other file should merge clean between the two branches.
 * If you need a deployment-specific difference, add a flag here rather than
 * editing a component on one branch only.
 *
 *   master     — all true (everything on, current behaviour)
 *   production — all false (API docs, Investigate and Literature Review not open to users yet)
 *
 * A NEW flag has no line on `production` yet, so a merge brings master's value in silently. A flag
 * that must stay off in production until launch has to be off there by construction (see
 * LITERATURE_REVIEW_ENABLED), not by trusting whoever merges to remember it.
 */

/**
 * Whether Investigate (deep research) is offered.
 *
 * When false the Investigate toggle is not rendered on the home search box, so
 * no request can carry `investigateEnabled` and every question goes through
 * ordinary chat.
 */
export const INVESTIGATE_ENABLED = true;

/**
 * Whether Literature Review is offered. On everywhere, glkb.org included, since 2026-10-14.
 *
 * On: the home search box's Investigate chip becomes a two-tool dropdown (Investigate /
 * Literature Review), the `/literature-review` page exists, and History opens Literature Review
 * conversations there. Off: the chip is plain Investigate as before, the route redirects home,
 * and no request to `/api/v1/literature-review` can be made from the UI. The feature is a
 * separate pipeline end to end (backend `/literature-review`, glkb-agent `literature_review/`),
 * so turning it off here touches nothing chat or Investigate depend on.
 *
 * `production` has no line for this flag, so an ordinary master -> production merge brings this
 * file's line in WITHOUT a conflict (checked with `git merge-tree` on 2026-09-30): whatever master
 * says here is what glkb.org gets with the next release.
 *
 * THE SWITCH is the `LITERATURE_REVIEW_ENABLED` line near the end of this file — one value, nothing
 * else to change:
 *   false                 off everywhere (2026-10-09; also 10-03 to 10-06)
 *   !isProductionSite()   on for dev.glkb.org and localhost, off on glkb.org (internal testing,
 *                         2026-10-10 to 10-14, for the redesigned review pages)
 *   true                  on everywhere (launch; current since 2026-10-14)
 * Off hides the entry points only; the page, the client and the pipeline stay in the codebase.
 */

export const PRODUCTION_HOSTS = ['glkb.org', 'www.glkb.org'];

// `glkb.org.` (the fully qualified form, with its trailing dot) is the same site: a browser
// serves it and keeps the dot in `location.hostname`, which made glkb.org. a dev site
// (prod report 2026-12-15). The trailing dots are dropped before comparing.
export const isProductionSite = (hostname = (typeof window !== 'undefined' ? window.location.hostname : '')) => (
    PRODUCTION_HOSTS.includes(String(hostname || '').toLowerCase().replace(/\.+$/, ''))
);

/**
 * Whether the API documentation is reachable.
 *
 * Gates BOTH the entry points (the "API Docs" button on the API dashboard, the
 * footer link, the line on Contact) and the `/api-docs` routes themselves. They have
 * to move together: with the routes redirected to `/` but a link showing, the link
 * just bounces the user to the home page.
 *
 *   false                 off everywhere (2026-11-04 to 12-16, owner: take the API
 *                         Docs button down for now; the pages documented an API that
 *                         did not exist)
 *   on dev, test only     dev.glkb.org, test.glkb.org and localhost, off on glkb.org
 *                         (2026-12-16 morning: rewritten against the real
 *                         /api-key-agent API, for review before glkb.org)
 *   true                  on everywhere, glkb.org included, and indexed: prerendered, in
 *                         the sitemap and llms.txt, "index, follow" (current since
 *                         2026-12-16 afternoon, owner: so search engines and AI assistants
 *                         can find how to use the GLKB API)
 *
 * API_DOCS_ON_PRODUCTION puts them on glkb.org. It also decides whether the build
 * prerenders them (scripts/render-public.jsx), which runs in node with no hostname to
 * ask, so the static pages exist only once glkb.org shows them; with it off, dev and test
 * have the app render them. Whether they are indexed is config/publicSeo.js
 * isIndexablePath, which follows this flag. Defined after isProductionSite, which it calls
 * when the module loads.
 */
export const API_DOCS_ON_PRODUCTION = true;
export const apiDocsShownOn = (hostname) => API_DOCS_ON_PRODUCTION || !isProductionSite(hostname);
export const SHOW_API_DOCS = apiDocsShownOn();

/**
 * Where a signed-in reader ADDS FUNDS: the U-M Innovation Partnerships store page for GLKB web
 * access (a separate U-M site, with its own account).
 *
 * A payment there adds DOLLARS to the account's balance (`POST /api/v1/payment/elucid/webhook`,
 * glkb-backend `app/services/elucid_service.py`), matched to a GLKB account by the EMAIL used at
 * checkout. Dollars become web credits only on the Account page's "Buy more" (POST
 * /balance/exchange, $0.10 a credit). The Account page asks before sending the reader there
 * ("Leaving GLKB", Figma 244:4476).
 *
 * Empty hides Add funds and every "Buy credits" entry. On everywhere since 2026-12-10 (owner's
 * decision); before that it was off on glkb.org (`isProductionSite() ? '' : STORE_URL`) until the
 * production backend had the exchange (POST /balance/exchange). Set it to '' to take it down.
 */
export const STORE_URL = 'https://available-inventions.umich.edu/product/genomic-literature-knowledge-base---web-access';
export const ADD_FUNDS_URL = STORE_URL;

/**
 * Where the chat's "Buy credits" entries (the out-of-credits notice and dialog) go: the Account
 * page, opened on its Buy more dialog — credits are bought there, with the balance. A new tab, so
 * the conversation stays where it was. Empty (no store configured) hides those entries.
 */
export const ACCOUNT_BUY_CREDITS_PATH = '/account?buy=credits';
export const CREDITS_PURCHASE_URL = ADD_FUNDS_URL ? ACCOUNT_BUY_CREDITS_PATH : '';

export const LITERATURE_REVIEW_ENABLED = true;

/**
 * Whether a literature review stops at its outline for the reader to approve before anything is
 * written (OutlineStep: rename, reorder, resize or leave out sections, then "Approve & start writing").
 *
 *   false                 off everywhere (2026-10-13 to 10-27: "确认大纲留在之后做"); the review runs
 *                         straight through, Scope says "Start writing", nothing looks for an outline
 *   !isProductionSite()   on for dev.glkb.org and localhost, off on glkb.org (current since
 *                         2026-10-27, the outline page's first version)
 *   true                  on everywhere
 *
 * On needs glkb-agent and glkb-backend with section lengths in the approval (2026-10-27) deployed
 * first. Defined after isProductionSite, which it calls when the module loads.
 */
export const LR_OUTLINE_APPROVAL_ENABLED = !isProductionSite();

/**
 * Whether an answer at High, Extra or Max draws the ANSWER graph — what the answer says, built
 * after it by the backend (`POST /api/v1/new-llm-agent/answer-graph`; components/AnswerGraph/
 * AnswerGraphV2.jsx) — instead of the basic co-occurrence graph.
 *
 *   !isProductionSite()   on for dev.glkb.org and localhost, off on glkb.org (2026-11-05 to 12-11:
 *                         the effort levels were dev-only until the owner said otherwise)
 *   true                  on everywhere (current since 2026-12-11, owner)
 *
 * Safe on a backend that does not have the endpoint yet: its 404 is remembered for the page load
 * and every answer draws the basic graph, as before. Off, nothing asks for it at all.
 */
export const ANSWER_GRAPH_V2_ENABLED = true;

/**
 * Whether the chat offers the SIDE CHAT (2026-11-20): a quick question about the conversation on
 * screen, answered in a panel beside it and never saved (components/LLMAgent/SideChatPanel.jsx,
 * service/sideChat.js; backend `POST /api/v1/new-llm-agent/side-chat`). Entry points: the "Side
 * chat" button at the top right of a chat, ⌘; / Ctrl+;, and "Ask in side chat" over a selection
 * in an answer.
 *
 *   !isProductionSite()   on for dev.glkb.org and localhost, off on glkb.org (current since
 *                         2026-11-20, like the other new features)
 *   true                  on everywhere
 *
 * On also needs the backend to offer it: `GET /credits/pricing` `side_chat.enabled` (the policy's
 * switch); a backend without the block offers nothing, so nothing is shown.
 */
export const SIDE_CHAT_ENABLED = !isProductionSite();

/**
 * Whether GLKB can be CONNECTED to an outside app (2026-11-20): the sign-in an MCP client such as
 * Claude or ChatGPT asks for before it runs paid Investigate reports with the reader's account.
 *
 *   /oauth/authorize   the consent page the backend's `/oauth/authorize` sends the browser to
 *                      (components/OAuthConsent; service/oauthConnect.js). Off, it sends the
 *                      reader home.
 *   Account page       "Connected apps", with Disconnect (components/AccountPage/ConnectedApps.jsx)
 *
 *   !isProductionSite()   on for dev.glkb.org and localhost, off on glkb.org (2026-11-20 to
 *                         2026-12-17, like the other new features)
 *   true                  on everywhere (current since 2026-12-17, owner, after the prod report
 *                         of 2026-12-15 found MCP sign-in could not work on glkb.org)
 *
 * On also needs glkb-backend's `/api/v1/oauth` (backend `/oauth/authorize` is what sends a reader
 * here at all), with the production backend's FRONTEND_BASE_URL, OAUTH_ISSUER and MCP_PUBLIC_URL
 * naming the public addresses. Connected apps hides itself when its list cannot be read.
 */
export const OAUTH_CONNECT_ENABLED = true;

/**
 * Whether "Suggestions" is offered: in the sidebar, Settings and the site footer, so on every page
 * (components/Suggestions, service/Suggestions.js; backend `POST /api/v1/suggestions`). It was in
 * the chat's header, about that conversation, from 2026-12-10 to 12-27.
 *
 *   !isProductionSite()   on for dev.glkb.org and localhost, off on glkb.org (2026-12-10 to
 *                         2026-12-17: the production backend had no `/suggestions` yet)
 *   true                  on everywhere (current since 2026-12-17: the production backend has
 *                         had POST /api/v1/suggestions since the 2026-12-11 release, afbc858)
 */
export const SUGGESTIONS_ENABLED = true;

/**
 * Whether the search page offers "Open new Graph Viewer" and `/graph-viewer` exists
 * (components/GraphViewer, service/GraphViewer.js).
 *
 * The viewer reads a separate lab service, and the address it fell back to
 * (jieliulab3 `/gkb0708/api/graph`) answers 404 — the whole `/gkb0708/` path is gone — so every
 * query failed (prod report 2026-12-15). It is on only when a build names a live service in
 * REACT_APP_GRAPH_VIEWER_API_URL; off, the button is hidden and the route goes home.
 */
export const GRAPH_VIEWER_ENABLED = Boolean((process.env.REACT_APP_GRAPH_VIEWER_API_URL || '').trim());
