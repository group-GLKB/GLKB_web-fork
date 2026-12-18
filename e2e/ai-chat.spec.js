import { test, expect } from '@playwright/test';

/* The reference panel auto-collapses when the split container drops below ~1048px
   (LLMAgent/index.jsx: MIN_SPLIT_WIDTH_WITH_REFERENCES). The default Desktop Chrome
   viewport (1280x720) lands right at that edge once the nav sidebar takes its share,
   which made the reference-panel checks below flaky. A wider viewport keeps it open. */
test.use({ viewport: { width: 1600, height: 900 } });

/* The backend caches by exact query text — a fixed question every hour would quietly start
   serving a cached answer instead of exercising a real run. A random tail the agent is told
   to ignore keeps each run's ask unique. */
const withCacheBuster = (text) => `${text} (ignore the trailing digits: ${Math.floor(Math.random() * 1000000)})`;

test('AI Chat returns a non-empty response', { timeout: 150000 }, async ({ page }) => {
  /* The "Anything off in this answer?" card (FeedbackNudge.jsx) floats over the end of the
     answer, some time after it finishes, and takes the clicks meant for the buttons under it.
     Close it whenever it gets in the way, as a reader would. */
  await page.addLocatorHandler(page.getByTestId('feedback-nudge'), async (nudge) => {
    await nudge.getByRole('button', { name: 'Not now' }).click();
  });

  await page.goto('/chat');

  // Type a question and submit (auth guard bypassed via storageState)
  const input = page.locator('.llm-searchbar textarea').first();
  await input.fill(withCacheBuster('What molecular pathways link IL6 signaling to inflammatory responses?'));
  await input.press('Enter');

  // Wait for navigation to /chat — each conversation now gets its own /chat/<id> URL, so a
  // bare "**/chat" match never lands once an id is assigned.
  await page.waitForURL(/\/chat\//);

  // Wait for AI response — the assistant's reply is the second .markdown-body
  const response = page.locator('.markdown-body').nth(1);
  await expect(response).toBeVisible({ timeout: 60000 });
  await expect(response).not.toBeEmpty();

  // Extract PubMed IDs from inline citation links in the AI response
  const citationLinks = response.locator('a[href*="pubmed.ncbi.nlm.nih.gov"]');
  await expect(citationLinks.first()).toBeVisible({ timeout: 30000 });
  const citationIds = await citationLinks.evaluateAll(els =>
    [...new Set(els.map(el => el.href.split('/').filter(Boolean).pop()))]
  );

  // Extract data-pubmed-id values from right-side reference list — it fills in as the
  // response streams, lagging the inline citations by a beat.
  const referenceCards = page.locator('.references-list [data-pubmed-id]');
  await expect(referenceCards.first()).toBeVisible({ timeout: 60000 });
  const referencePubmedIds = await referenceCards.evaluateAll(els =>
    els.map(el => el.getAttribute('data-pubmed-id'))
  );

  // Every citation PubMed ID must appear in the right panel
  for (const id of citationIds) {
    expect(referencePubmedIds, `PubMed ID ${id} from response not found in reference panel`).toContain(id);
  }

  // Every reference card must carry at least one supporting excerpt
  const totalCards = await page.locator('.references-list .reference-card').count();
  const cardsWithEvidence = await page.locator('.references-list .reference-card-quote').count();
  expect(cardsWithEvidence, `Only ${cardsWithEvidence}/${totalCards} reference cards have a supporting excerpt`).toBe(totalCards);

  // Hovering an inline citation highlights its matching card in the reference panel
  const firstCitationId = citationIds[0];
  await citationLinks.first().hover();
  await expect(page.locator(`.references-list [data-pubmed-id="${firstCitationId}"]`))
    .toHaveClass(/highlighted/, { timeout: 5000 });
  /* That hover leaves .ref-hover-card open near the first citation, and nothing short of a real
     mouseleave reliably closes it — scrolling, resizing and moving the mouse away were all tried
     here and none of them did, against the production build (the card's own 'resize'/'scroll'
     listeners notwithstanding). Rather than fight that, select the answer's LAST block instead of
     its first: the card sits near the citation this test just hovered, early in the answer, so
     the floating Reply button over a later passage lands well clear of it. */
  // Reply to a passage of the answer (SelectionReply.jsx / quoteReply.js): select text inside
  // the assistant's answer, the floating "Reply" toolbar shows, and pressing it lands the
  // passage as a chip on the composer — checked here rather than sent, so this reuses the
  // answer above instead of spending another real turn on the round-trip.
  await page.evaluate(() => {
    const body = document.querySelector('.message-card[data-message-role="assistant"] .markdown-body');
    const blocks = body.querySelectorAll('p, li, h1, h2, h3');
    const block = blocks[blocks.length - 1] || body;
    const range = document.createRange();
    range.selectNodeContents(block);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  const selectionToolbar = page.getByRole('toolbar', { name: 'Selection actions' });
  await expect(selectionToolbar).toBeVisible({ timeout: 5000 });
  await selectionToolbar.getByRole('button', { name: 'Reply' }).click();
  const quoteGroup = page.getByRole('group', { name: /^Replying to/ });
  await expect(quoteGroup).toBeVisible({ timeout: 5000 });
  await expect(quoteGroup.locator('.composer-quote-text')).toHaveCount(1);
  await quoteGroup.getByRole('button', { name: 'Remove quote' }).click();
  await expect(quoteGroup).toBeHidden();

  // Per-message actions: copy, regenerate (present only — see cost note below), download, feedback
  // Reads the clipboard directly rather than racing the confirmation toast, which auto-dismisses
  // in a few seconds and can be gone before this assertion gets a chance to poll for it.
  // These icon buttons hint via a styled tooltip now (HintIconButton), not a native title
  // attribute, so getByRole on their accessible name (same text) is what finds them.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy response' }).click();
  const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboardText.length).toBeGreaterThan(0);

  // Not actually clicked: it would spend a second real LLM turn on every hourly run.
  await expect(page.getByRole('button', { name: 'Regenerate response' })).toBeEnabled();

  const qaDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download this Q&A' }).click();
  expect((await qaDownload).suggestedFilename()).toBeTruthy();

  // Reads "Feedback", plus "+N credits" while a comment on this answer can still earn them.
  await page.getByRole('button', { name: /^Feedback/ }).click();
  await expect(page.getByText('Share your feedback')).toBeVisible({ timeout: 5000 });
  await page.getByRole('button', { name: 'Cancel' }).click(); // no fake rating gets submitted

  // Bookmarking this chat toggles the header icon, then undoes it — leaves no residue
  const chatHeader = page.locator('.llm-header');
  const wasBookmarked = await chatHeader.getByRole('button', { name: 'Remove bookmark' }).count() > 0;
  await chatHeader.getByRole('button', { name: wasBookmarked ? 'Remove bookmark' : 'Bookmark this chat' }).click();
  await expect(chatHeader.getByRole('button', { name: wasBookmarked ? 'Bookmark this chat' : 'Remove bookmark' })).toBeVisible({ timeout: 5000 });
  await chatHeader.getByRole('button', { name: wasBookmarked ? 'Bookmark this chat' : 'Remove bookmark' }).click();
  await expect(chatHeader.getByRole('button', { name: wasBookmarked ? 'Remove bookmark' : 'Bookmark this chat' })).toBeVisible({ timeout: 5000 });

  // A reference card can be bookmarked and cited
  const firstCard = page.locator('.references-list .reference-card').first();
  const cardActions = firstCard.locator('.reference-card-actions .reference-card-icon-btn');
  await cardActions.nth(0).click(); // bookmark toggle
  await cardActions.nth(0).click(); // undo, same reason as the chat bookmark above
  await cardActions.nth(1).click(); // cite
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 5000 });
  await page.keyboard.press('Escape');

  // Reference sort toggle (Citation/Year) can be switched — not checking the resulting order,
  // just that both options are actually selectable.
  const sortToggle = page.locator('.references-sort-toggle');
  const citationSort = sortToggle.getByRole('button', { name: 'Citation' });
  const yearSort = sortToggle.getByRole('button', { name: 'Year' });
  await citationSort.click();
  await expect(citationSort).toHaveClass(/Mui-selected/);
  await yearSort.click();
  await expect(yearSort).toHaveClass(/Mui-selected/);

  // Downloading all references produces a BibTeX file
  const exportDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export all references' }).first().click();
  expect((await exportDownload).suggestedFilename()).toMatch(/\.bib$/);
});
