# Running many questions
### Ask about a whole list of genes, variants or drugs, within the limits.

## The pattern

GLKB has no batch endpoint. To ask about a list, send one [Ask](/api-docs/ask) call per item from your own code, several at a time:

1. Write the question once, as a template with a slot for the item.
2. Pick the [effort level](/api-docs/effort-levels). `low` or `medium` suits most lists.
3. Send one call per item, keeping a few in progress at once.
4. Retry what was refused for being busy, and record what failed for another reason.
5. Save each answer with its references and cost as it arrives.

Three limits matter here (see [Billing and limits](/api-docs/billing-and-limits)):

- **10 calls in progress per key**, and 20 per account. Running 4 to 6 at a time leaves room for other work and is usually as fast in practice.
- **$0.25 of your balance is set aside for each call in progress.** Keep at least $0.25 per parallel call in your balance, or calls are refused with `402` until others finish.
- **One call at a time per conversation.** Leave `session_id` out, or give each item its own. Calls that share a `session_id` are refused with `409 session_busy` while another is running.

## A complete client

```python
import csv
import os
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

import requests

BASE_URL = "{{API_BASE_URL}}"
API_KEY = os.environ["GLKB_API_KEY"]
WORKERS = 5          # calls in progress at once; the limit per key is 10
EFFORT = "medium"    # or "low" for a faster first pass

TEMPLATE = (
    "In 2 sentences, what is the role of {item} in cancer? "
    "Cite up to 2 papers."
)
ITEMS = ["TP53", "KRAS", "BRCA1", "EGFR", "MYC"]

session = requests.Session()
session.headers["Authorization"] = f"Bearer {API_KEY}"


def worth_retrying(response):
    """Busy, or a GLKB-side failure: wait and try again. Anything else needs a fix first."""
    if response.status_code in (409, 429) or response.status_code >= 500:
        return True
    if response.status_code == 402:   # only if the money is set aside for calls still running
        return bool(response.json()["detail"].get("reserved_by_running_calls"))
    return False


def ask(question, max_articles=10, attempts=4):
    """One Ask call, retried when that can help."""
    for attempt in range(attempts):
        response = session.post(
            f"{BASE_URL}/api-key-agent/ask",
            json={"question": question, "effort": EFFORT, "max_articles": max_articles},
            timeout=600,
        )
        if worth_retrying(response):
            time.sleep(min(60, 5 * 2 ** attempt))
            continue
        response.raise_for_status()                  # 401, 402, 403, 422: fix the request first
        return response.json()
    response.raise_for_status()


def run(item):
    result = ask(TEMPLATE.format(item=item))
    answer = result["answer"].split("\n## Citations")[0].strip()
    pmids = [ref["pmid"] for ref in result["references"]]
    return item, answer, pmids, result["usage"]["charged_usd"]


with ThreadPoolExecutor(max_workers=WORKERS) as pool, \
        open("answers.csv", "w", newline="") as out:
    writer = csv.writer(out)
    writer.writerow(["item", "answer", "pmids", "charged_usd"])
    futures = {pool.submit(run, item): item for item in ITEMS}
    total = 0.0
    for future in as_completed(futures):
        try:
            item, answer, pmids, cost = future.result()
        except requests.HTTPError as error:
            print(f"{futures[future]}: failed ({error})")
            continue
        writer.writerow([item, answer, ";".join(pmids), cost])
        total += cost or 0
        print(f"{item}: done, ${cost:.4f}")
    print(f"Total: ${total:.2f}")
```

Nothing is charged for a call that fails, so a retry never pays twice.

## Estimating cost and time

Run the template on five or ten items first and look at `charged_usd`. At `medium` on the default model, a short answer like the ones above costs about $0.02 to $0.06, so 1,000 genes cost $20 to $60 and, five at a time, take a few hours. `low` is faster, and [GPT-6 Luna](/api-docs/models) is roughly ten times cheaper. Both are worth testing for short, structured questions.

[[[glkb-info]]]Stopping a run safely
If your balance runs out midway, calls start coming back `402 insufficient_balance`. The client above stops retrying those at once (unless the money is only set aside for calls still running). Rerun it on just the items that have no row in your output file.
[[[/glkb-info]]]

## Many reports

Extra reports work the same way, with two differences: your account can run **3** at a time, and each sets aside **$1.00** while it runs. Start them with [Stream](/api-docs/stream) and keep each `run_id`, then [collect the reports](/api-docs/collecting-results) as they finish.

## Packing items into one question

You can put several items in one question ("For each of these 10 genes: ..."). That makes fewer calls, but each answer is longer and the citations are shared across the items, so a weak item can be crowded out. Pack items only when the question is short and the answer is a table, and check a sample against one-item-per-call answers.
