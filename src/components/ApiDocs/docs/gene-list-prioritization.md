# Gene List Prioritization
### Score a list of candidate genes against the literature.

## When to use

You have a list of candidate genes, from a screen, a GWAS, a DEG analysis or a co-expression module, and you want to know which ones the literature already supports for a specific biological role.

## Example: scoring differentiation drivers

A lab scored candidate genes for their potential to push stem cells toward a pancreatic **beta cell** identity when overexpressed. Each gene gets a score from 1 to 10:

| Score | Meaning |
| --- | --- |
| 9-10 | Published evidence that overexpressing it drives beta-cell differentiation |
| 7-8 | Required for beta-cell identity, or a known partner of the core regulators |
| 5-6 | Expressed specifically in beta cells, or on a related pathway |
| 3-4 | Expressed in the tissue, or only indirectly linked |
| 1-2 | No relevant evidence found |

## The question

One gene per call. The anchors at the end keep the scores comparable across genes (see [Prompt templates](/api-docs/prompt-templates#calibration-anchors)).

```python
TEMPLATE = """Score the gene {item} as an overexpression target for driving stem cells
toward human pancreatic beta-cell identity, from 1 to 10.

Consider: a direct role in beta-cell differentiation or identity; membership in the core
beta-cell network (PDX1, NKX6-1, NKX2-2, NEUROD1, NEUROG3, MAFA); links to type 1 or type 2
diabetes, MODY or congenital hyperinsulinism; a role in insulin secretion or beta-cell
maturation; how specifically it is expressed in human beta cells.
For calibration: PDX1 = 10, NKX6-1 = 9, a gene with no islet literature = 1.

Answer with exactly these lines:
- **Score:** N/10
- **Evidence:** the strongest finding, in 1 or 2 sentences
- **Rationale:** what raised or lowered the score"""
```

## Code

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
    """The text after '- **name:**', with citation links shortened to [PMID]."""
    m = re.search(rf"\*\*{name}:\*\*\s*(.+)", answer)
    text = m.group(1).strip() if m else ""
    text = re.sub(r"\[(\d+)\]\([^)]*\)", r"[\1]", text)    # [PMID](url) -> [PMID]
    return re.sub(r"\[\[c\d+\]\]", "", text).strip()        # drop [[cN]] markers


def score(gene):
    result = ask(TEMPLATE.format(item=gene))
    answer = result["answer"].split("\n## Citations")[0]
    m = re.search(r"(\d+(?:\.\d+)?)\s*/\s*10", field(answer, "Score"))
    return {
        "gene": gene,
        "score": float(m.group(1)) if m else "",
        "evidence": field(answer, "Evidence"),
        "rationale": field(answer, "Rationale"),
        "pmids": ";".join(ref["pmid"] for ref in result["references"]),
        "charged_usd": result["usage"]["charged_usd"],
    }


genes = ["PDX1", "MAFA", "RYR2", "RSPH1"]   # your list

with ThreadPoolExecutor(max_workers=5) as pool, open("scores.csv", "w", newline="") as out:
    writer = csv.DictWriter(out, fieldnames=["gene", "score", "evidence", "rationale", "pmids", "charged_usd"])
    writer.writeheader()
    futures = {pool.submit(score, g): g for g in genes}
    for future in as_completed(futures):
        try:
            writer.writerow(future.result())
        except requests.HTTPError as error:
            print(futures[future], "failed:", error)
```

## What to expect

At the default level, `medium`, each gene takes 25 to 45 seconds and usually costs $0.03 to $0.08, so 1,000 genes cost about $60. Five at a time, that is a few hours of running. For a faster first pass, add `"effort": "low"` to the request body, or try the cheaper `gpt-6-luna` model (see [Effort levels](/api-docs/effort-levels) and [Models](/api-docs/models)). Try 10 genes whose scores you can judge yourself before running the whole list, and read the cited papers behind the top scores before acting on them.

[[[glkb-info]]]Fewer, longer calls
You can put several genes in one question ("Score each of these 10 genes ...") to make fewer calls. Each answer then shares its citations across the genes, and a gene with little literature can get a thin answer. Compare a sample with one-gene-per-call results before you rely on it.
[[[/glkb-info]]]
