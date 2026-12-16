# Drug Target Investigation
### A short, cited dossier for each candidate target.

## When to use

You have a list of candidate drug targets, lead compounds or approved drugs, and you want a first look at the evidence for each in a disease, before you read the pharmacology literature in depth.

## Example: dossiers for kinase targets in metabolic disease

A team has narrowed a kinase screen to a few dozen candidates for type 2 diabetes. For each one they want the mechanism, the human genetic evidence, known drugs that act on it, any clinical data, and possible safety problems.

## The question

```python
TEMPLATE = """Evaluate {item} as a therapeutic target for type 2 diabetes or obesity-related
metabolic disease.

Answer with exactly these lines:
- **Disease mechanism:** how it is linked to glucose control, insulin signaling or beta-cell function, in 2 sentences
- **Human genetics:** GWAS, rare-variant or Mendelian evidence, or "not found"
- **Known modulators:** drugs or compounds that inhibit or activate it, in any disease, or "none known"
- **Clinical stage:** the furthest trial phase of a drug acting on it, or "preclinical" or "none"
- **Liabilities:** essential roles in other tissues or known safety signals, in 1 sentence, or "none found"
- **Verdict:** pursue, deprioritize, or needs more data"""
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


def ask(question, max_articles=8):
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


FIELDS = ["Disease mechanism", "Human genetics", "Known modulators",
          "Clinical stage", "Liabilities", "Verdict"]


def dossier(target):
    result = ask(TEMPLATE.format(item=target))
    answer = result["answer"].split("\n## Citations")[0]
    row = {"target": target, **{name: field(answer, name) for name in FIELDS}}
    row["pmids"] = ";".join(ref["pmid"] for ref in result["references"])
    return row


targets = ["DYRK1A", "MAP4K4", "GRK5"]   # your list

with ThreadPoolExecutor(max_workers=5) as pool, open("target_dossiers.csv", "w", newline="") as out:
    writer = csv.DictWriter(out, fieldnames=["target", *FIELDS, "pmids"])
    writer.writeheader()
    futures = {pool.submit(dossier, t): t for t in targets}
    for future in as_completed(futures):
        try:
            writer.writerow(future.result())
        except requests.HTTPError as error:
            print(futures[future], "failed:", error)
```

## Going deeper on the best candidates

A one-paragraph dossier is a first pass. For the few targets that come out on top, ask for a research report with `"effort": "extra"`: "What is the evidence that inhibiting DYRK1A improves beta-cell mass in type 2 diabetes, and what are the safety concerns?" A report reads far more of the literature and says where studies disagree. It takes several minutes, so start it with [Stream](/api-docs/stream) and [collect it](/api-docs/collecting-results) if the connection drops. See [Effort levels](/api-docs/effort-levels).

[[[glkb-info]]]Beyond kinases
The same question works for receptors, epigenetic enzymes, secreted factors or any other kind of target. Change the disease context and the list.
[[[/glkb-info]]]
