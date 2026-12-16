# Variant & GWAS Interpretation
### Read the literature behind the genes at your GWAS loci or variants.

## When to use

You have genes from GWAS loci, fine-mapping, or exome or genome sequencing, and you want to know which ones the literature already links to the disease, so you can choose what to test first.

## Example: genes at type 2 diabetes loci

A type 2 diabetes GWAS gives a set of fine-mapped loci. For each candidate gene, the question is whether published work supports a way it could affect beta cells or glucose control.

## The question

```python
TEMPLATE = """Evaluate {item} as a candidate causal gene at a type 2 diabetes GWAS locus.

Answer with exactly these lines:
- **Functional evidence:** published work linking it to beta cells, insulin secretion, insulin resistance or glucose control, in 1 or 2 sentences, or "none found"
- **Genetic evidence beyond GWAS:** rare coding variants, eQTL colocalisation or Mendelian phenotypes, or "none found"
- **Model organism phenotype:** a relevant knockout or knockdown phenotype, or "none found"
- **Islet expression:** yes, no or unknown
- **Priority:** high, medium or low"""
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


FIELDS = ["Functional evidence", "Genetic evidence beyond GWAS", "Model organism phenotype",
          "Islet expression", "Priority"]


def interpret(gene):
    result = ask(TEMPLATE.format(item=gene))
    answer = result["answer"].split("\n## Citations")[0]
    row = {"gene": gene, **{name: field(answer, name) for name in FIELDS}}
    row["pmids"] = ";".join(ref["pmid"] for ref in result["references"])
    return row


locus_genes = ["TCF7L2", "KCNJ11", "SLC30A8", "CDKAL1"]   # your list

rows = []
with ThreadPoolExecutor(max_workers=5) as pool:
    futures = {pool.submit(interpret, g): g for g in locus_genes}
    for future in as_completed(futures):
        try:
            rows.append(future.result())
        except requests.HTTPError as error:
            print(futures[future], "failed:", error)

order = {"high": 0, "medium": 1, "low": 2}
rows.sort(key=lambda row: order.get(row["Priority"].lower().split()[0] if row["Priority"] else "", 3))
with open("locus_genes.csv", "w", newline="") as out:
    writer = csv.DictWriter(out, fieldnames=["gene", *FIELDS, "pmids"])
    writer.writeheader()
    writer.writerows(rows)
```

## What to expect

Well-known loci such as TCF7L2 and KCNJ11 come back with strong functional and genetic evidence. A gene with little published biology comes back "none found" in most lines, which helps you decide where an experiment would add the most.

[[[glkb-info]]]Variants instead of genes
Put variants in the list instead, written as `GENE:p.Arg123Trp` or as an rsID, and ask about the protein domain, other disease-causing variants at the same position, and ClinVar classifications. The rest of the code stays the same.
[[[/glkb-info]]]
