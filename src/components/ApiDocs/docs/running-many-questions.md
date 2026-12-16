# Running many questions
### Ask about a whole list of genes, variants or drugs, within the limits.

## The pattern

GLKB has no batch endpoint. To ask about a list, send one [Ask](/api-docs/ask) call per item from your own code, several at a time:

1. Write the question once, as a template with a slot for the item.
2. Send one call per item, keeping at most a few in progress at once.
3. Retry what was refused for being busy, and record what failed for another reason.
4. Save each answer with its references and cost as it arrives.

A key may have **10** Ask calls in progress at once (see [Billing and limits](/api-docs/billing-and-limits)). Running 4 to 6 at a time leaves room for other work on the same key and is usually as fast in practice.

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

TEMPLATE = (
    "In 2 sentences, what is the role of {item} in cancer? "
    "Cite up to 2 papers."
)
ITEMS = ["TP53", "KRAS", "BRCA1", "EGFR", "MYC"]

session = requests.Session()
session.headers["Authorization"] = f"Bearer {API_KEY}"


def ask(question, max_articles=10, attempts=4):
    """One Ask call. Retries only what is worth retrying."""
    for attempt in range(attempts):
        response = session.post(
            f"{BASE_URL}/api-key-agent/ask",
            json={"question": question, "max_articles": max_articles},
            timeout=600,
        )
        if response.status_code == 429 or response.status_code >= 500:
            time.sleep(min(60, 5 * 2 ** attempt))   # busy or a GLKB-side failure: wait, try again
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

Run the template on five or ten items first and look at `charged_usd`. The default model's answers usually cost a few cents each, so 1,000 genes cost tens of dollars and, five at a time, take a few hours. [GPT-6 Luna](/api-docs/models) is roughly ten times cheaper, and is worth testing for short, structured questions.

[[[glkb-info]]]Stopping a run safely
If your balance runs out midway, calls start coming back `402 insufficient_balance`. The client above stops retrying those at once. Rerun it on just the items that have no row in your output file.
[[[/glkb-info]]]

## Packing items into one question

You can put several items in one question ("For each of these 10 genes: ..."). That makes fewer calls, but each answer is longer and the citations are shared across the items, so a weak item can be crowded out. Pack items only when the question is short and the answer is a table, and check a sample against one-item-per-call answers.
