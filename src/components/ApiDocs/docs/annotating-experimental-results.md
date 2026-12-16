# Annotating Experimental Results
### Put a short literature note next to every gene in your results table.

## When to use

You have a list of hits from an experiment (differentially expressed genes, proteomics hits, genes near ATAC-seq peaks, members of a co-expression module) and you want to know what each one means biologically before you decide which to follow up.

## Example: annotating differentially expressed genes

An RNA-seq experiment on human beta cells under metabolic stress (high glucose plus palmitate) gives a list of differentially expressed genes. For each gene we want its known role in beta cells, any link to diabetes, and whether its change fits a stress response.

## The question

```python
TEMPLATE = """The gene {item} is differentially expressed in human pancreatic beta cells
under glucolipotoxic stress (high glucose plus high palmitate).

Answer with exactly these lines:
- **Function:** its known role in beta cells or islets, in 1 sentence
- **Diabetes link:** yes or no, with the evidence in 1 sentence
- **Stress direction:** consistent with stress, inconsistent, or unknown
- **Perturbation evidence:** a study that changed this gene and saw an effect on beta cells, in 1 sentence, or 'none found'"""
```

## Code

The `ask` and `field` helpers are the same as on [Gene List Prioritization](/api-docs/gene-list-prioritization#code), repeated here so the script runs on its own.

```python
import csv
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

import requests

BASE_URL = "{{API_BASE_URL}}"
session = requests.Session()
session.headers["Authorization"] = f"Bearer {os.environ['GLKB_API_KEY']}"


def ask(question, max_articles=5):
    for attempt in range(4):
        r = session.post(f"{BASE_URL}/api-key-agent/ask",
                         json={"question": question, "max_articles": max_articles}, timeout=600)
        busy = r.status_code == 429 or r.status_code >= 500 or (
            r.status_code == 402 and r.json()["detail"].get("reserved_by_running_calls"))
        if busy:                                  # wait for running calls, then try again
            time.sleep(5 * 2 ** attempt)
            continue
        r.raise_for_status()
        return r.json()
    r.raise_for_status()


def field(answer, name):
    m = re.search(rf"\*\*{name}:\*\*\s*(.+)", answer)
    text = m.group(1).strip() if m else ""
    text = re.sub(r"\[(\d+)\]\([^)]*\)", r"[\1]", text)
    return re.sub(r"\[\[c\d+\]\]", "", text).strip()


FIELDS = ["Function", "Diabetes link", "Stress direction", "Perturbation evidence"]


def annotate(gene):
    result = ask(TEMPLATE.format(item=gene))
    answer = result["answer"].split("\n## Citations")[0]
    row = {"gene": gene, **{name: field(answer, name) for name in FIELDS}}
    row["pmids"] = ";".join(ref["pmid"] for ref in result["references"])
    return row


degs = ["TXNIP", "DDIT3", "ATF3", "SLC2A2"]   # your list

with ThreadPoolExecutor(max_workers=5) as pool, open("deg_annotations.csv", "w", newline="") as out:
    writer = csv.DictWriter(out, fieldnames=["gene", *FIELDS, "pmids"])
    writer.writeheader()
    futures = {pool.submit(annotate, g): g for g in degs}
    for future in as_completed(futures):
        try:
            writer.writerow(future.result())
        except requests.HTTPError as error:
            print(futures[future], "failed:", error)
```

## What to expect

A table with one row per gene, its four notes and the PMIDs behind them. Well-studied stress genes such as TXNIP and DDIT3 get detailed notes; a gene with little literature gets "none found", which is useful in itself: it tells you where the open questions are.

[[[glkb-info]]]Sort first, then go deep
For a long list, run a short first question on every gene ("Is {item} known to have any role in pancreatic islets? Answer yes or no, with one sentence.") at `"effort": "low"`, and if you like with the cheaper `gpt-6-luna` model. Then run the full annotation only on the genes with a "yes".
[[[/glkb-info]]]
