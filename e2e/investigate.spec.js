import { test, expect } from '@playwright/test';
import { resolve } from 'path';

/**
 * Investigate mode is the same chat flow as ai-chat.spec.js underneath — same response,
 * same citation/reference checks would apply — with two differences: a run can take up to
 * ~15 minutes (see LLMAgent/index.jsx's reattach comment), and the agent may stop mid-run to
 * ask 1-4 clarifying questions before continuing. Whether that round appears at all is up to
 * the agent, not something this test controls, so it has to handle both "answer arrives
 * directly" and "a clarify round shows up first" without knowing in advance which happens.
 *
 * Kept separate from ai-chat.spec.js rather than folded in as another case there: a 15-minute
 * run every hour is a different cost/runtime profile than the rest of that file, and belongs
 * in its own file so it can be scheduled or skipped independently later if needed.
 */

const INVESTIGATE_TIMEOUT_MS = 20 * 60 * 1000;
// Shared by everything that happens after the answer's text lands: waiting for citations,
// for the backend's finalize step (no SLA — see the comment at its use below), and for the
// graph card. One pool, not a separate guess per step, so a slow step doesn't starve the ones
// after it of time the outer test.setTimeout never gave them to begin with.
const POST_ANSWER_BUDGET_MS = 7 * 60 * 1000;
// The app gives the backend 60s to build the answer graph (service/answerGraph.js) and only then
// asks for the basic one, so the card can rightly take well over a minute to appear.
const GRAPH_CARD_TIMEOUT_MS = 150 * 1000;
// Held back from the finalize waits for the graph-card checks that follow them.
const GRAPH_RESERVE_MS = 4 * 60 * 1000;

// The backend caches by exact query text — a fixed question every hour would quietly start
// serving a cached answer instead of exercising a real run.
const withCacheBuster = (text) => `${text} (ignore the trailing digits: ${Math.floor(Math.random() * 1000000)})`;

test.use({ viewport: { width: 1600, height: 900 } });

test('Investigate mode reaches an answer, clicking through any clarifying questions', async ({ page }) => {
  test.setTimeout(INVESTIGATE_TIMEOUT_MS + POST_ANSWER_BUDGET_MS);

  await page.goto('/chat');

  /* Investigate is no longer a standalone on/off toggle (the 2026-11-05 effort-level redesign,
     service/effortLevels.js, folded it into Chat as the Extra/Max effort levels — there is no
     "Investigate" tab or title any more, only the "Model and effort" chip's Effort submenu).
     Extra runs the same deep-research pipeline Investigate always did. */
  await page.getByRole('button', { name: /^Model and effort:/ }).click();
  await page.getByRole('button', { name: /^Effort/ }).click();
  await page.getByRole('menuitemradio', { name: /^Extra\b/ }).click();
  await expect(page.getByRole('button', { name: /Model and effort: .+ · Extra$/ })).toBeVisible({ timeout: 5000 });

  /* Investigate's "+" takes documents only (INVESTIGATE_ATTACH in service/attachments.js,
     maxImages: 0) — attach one before asking so this same run also exercises that upload path,
     instead of spending a second 15-minute run just to check it. variant="square" means the
     button opens the file picker directly, so the hidden input can be filled with no menu to
     click through first. */
  await page.locator('[data-testid="attachment-file-input"]').setInputFiles(
    resolve(process.cwd(), 'e2e/fixtures/attach-sample.txt'),
  );
  const chip = page.getByTestId('attachment-chip');
  await expect(chip).toBeVisible({ timeout: 10000 });
  await expect(chip.getByText('attach-sample.txt')).toBeVisible();
  // 'ready' once uploaded; 'error' if the backend refused it — either way, not stuck uploading.
  await expect(chip).not.toHaveClass(/is-uploading/, { timeout: 15000 });
  await expect(chip).not.toHaveClass(/is-error/);

  const input = page.locator('.llm-searchbar textarea').first();
  await input.fill(withCacheBuster('Does p53 loss cause chemotherapy resistance across cancers, or does it not?'));
  await input.press('Enter');
  // Each conversation now gets its own /chat/<id> URL, so a bare "**/chat" match never lands.
  await page.waitForURL(/\/chat\//);
  // The question's own bubble carries the file forward (MessageAttachments, AttachmentChips/index.jsx).
  await expect(page.getByTestId('message-attachments')).toBeVisible({ timeout: 10000 });

  /* Poll for whichever shows up next — a clarify round or the final answer — rather than
     checking once for a clarify round and then settling in to wait for the answer. There is
     no fixed window for when (or how many times) a round might appear, so a single early
     check can miss one that lands later: this test would then sit waiting on an answer that
     is never coming because a round is parked on screen wanting a click. Polling for either
     signal on every loop catches a round whenever it actually appears. */
  const clarifyPanel = page.locator('.clarify-panel');
  const response = page.locator('.markdown-body').nth(1);
  const deadline = Date.now() + INVESTIGATE_TIMEOUT_MS;
  let answered = false;

  while (Date.now() < deadline) {
    if (await clarifyPanel.isVisible().catch(() => false)) {
      /* The submit button only gains the .clarify-submit class once an option is actually
         selected (ClarifyPanel.jsx: isAnswered(draft)) — otherwise it's .clarify-skip. A
         2026-09-14 run got stuck for the full 20 minutes clicking a .clarify-submit that
         never existed, because the option click above it hadn't reached the handler (the
         same click-lands-but-doesn't-register issue library.spec.js hit on the reference
         bookmark button — force: true and confirming the click actually landed fixed that
         one). Retry with force, and verify selection before trusting a submit click to it. */
      let optionSelected = false;
      for (let attempt = 0; attempt < 3 && !optionSelected; attempt += 1) {
        const firstOption = clarifyPanel.locator('[role="radio"], [role="checkbox"]').first();
        const target = (await firstOption.count()) > 0
          ? firstOption
          : clarifyPanel.getByLabel(/^Use my own answer$/);
        await target.click({ force: true });
        optionSelected = await clarifyPanel.locator('.clarify-submit').count() > 0;
      }
      expect(optionSelected, 'clarify option selection never registered after 3 attempts').toBeTruthy();
      await clarifyPanel.locator('.clarify-submit').click({ force: true, timeout: 10000 });
      /* Give the submit a beat to actually land before re-checking, instead of re-entering
         this branch instantly — a round can take a moment to actually close once submitted. */
      await clarifyPanel.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
      continue;
    }
    if (await response.isVisible().catch(() => false)) {
      const text = await response.innerText();
      if (text.trim().length > 0) {
        answered = true;
        break;
      }
    }
    await page.waitForTimeout(2000);
  }
  expect(answered, 'investigate run produced neither an answer nor a clarify round within the time budget').toBeTruthy();

  /* The answer's text can land well before the run is actually done — the backend still has
     to finalize references, citations and the graph query list (LLMAgent/index.jsx's 'answer'
     vs 'final' stream events), and that finalize step carries no SLA (a 2026-12-01 run was
     still "Polishing…" with the inline citation numbers not yet inserted a full 30s after the
     text appeared — a fixed add-on timeout here once took that at face value and failed). A
     fixed guess would be a second guess layered on top of the run's own budget; reusing what's
     left of POST_ANSWER_BUDGET_MS instead means a fast answer gets most of it to finalize, and a
     slow one gets whatever's left — minus a reserve for the graph-card checks still to come, so
     a slow finalize fails cleanly here instead of running the outer test.setTimeout dry. Same
     shape of check as ai-chat.spec.js otherwise — the response and its citations. Read fresh at
     each wait below (not snapshotted once) so the second wait does not re-spend time the first
     one already used. */
  const remainingForFinalize = () => Math.max(60000, deadline + POST_ANSWER_BUDGET_MS - Date.now() - GRAPH_RESERVE_MS);
  const citationLinks = response.locator('a[href*="pubmed.ncbi.nlm.nih.gov"]');
  await expect(citationLinks.first()).toBeVisible({ timeout: remainingForFinalize() });

  // The graph belongs to a completed Investigate answer, not to an ordinary answer.
  // Reuse this run rather than spending another research query just to check the card.
  await expect(page.getByRole('button', { name: 'Copy response', exact: true })).toBeVisible({ timeout: remainingForFinalize() });
  const card = page.locator('.ag-card');
  // Text-derived graphs are fetched only when their placeholder enters the viewport.
  const placeholder = response.locator(':scope > span[aria-hidden="true"]').first();
  if (await placeholder.count()) await placeholder.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await expect(card).toBeAttached({ timeout: GRAPH_CARD_TIMEOUT_MS });
  await card.scrollIntoViewIfNeeded();
  await expect(card).toBeVisible({ timeout: 60000 });
  /* Investigate draws the answer graph (AnswerGraphV2.jsx; on glkb.org since 2026-12-11), or the
     basic one (AnswerGraph/index.jsx) when that cannot be built, so match either's testid and
     copy. ZoomControls and LegendToggle below are shared by both, so those checks need no split. */
  const graphCanvas = card.locator('[data-testid="answer-graph-canvas"], [data-testid="answer-graph-v2-canvas"]');
  await expect(graphCanvas.locator('canvas').first()).toBeVisible();
  await expect(card.getByText('Entities', { exact: true })).toBeVisible();
  await expect(card.getByText('Relationships', { exact: true }).or(card.getByText('What the answer says', { exact: true }))).toBeVisible();

  // Zoom in / out / fit (ZoomControls.jsx) — a smoke check that each button is wired to the
  // graph and none of them throws or detaches the canvas, not a pixel-level zoom assertion.
  const zoomGroup = card.getByRole('group', { name: 'Zoom' });
  await expect(zoomGroup).toBeVisible();
  await zoomGroup.getByRole('button', { name: 'Zoom in' }).click();
  await zoomGroup.getByRole('button', { name: 'Zoom in' }).click();
  await zoomGroup.getByRole('button', { name: 'Zoom out' }).click();
  await zoomGroup.getByRole('button', { name: 'Fit to view' }).click();
  await expect(graphCanvas.locator('canvas').first()).toBeVisible();

  // Show/hide legend (LegendToggle.jsx) — starts open; toggling hides the legend and flips the
  // button's label and aria-expanded, then back.
  const legendToggle = card.getByRole('button', { name: /^(Hide legend|Show legend)$/ });
  const legend = card.locator('.ag-legend');
  await expect(legendToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(legend).toBeVisible();
  await legendToggle.click();
  await expect(legendToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(legend).toBeHidden();
  await legendToggle.click();
  await expect(legendToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(legend).toBeVisible();
});
