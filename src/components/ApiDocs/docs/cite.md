# Cite
### Send one sentence you wrote; get back the papers that support it.

## Request

```
POST {{API_BASE_URL}}/api-key-agent/cite
Authorization: Bearer <your key>
Content-Type: application/json
```

```json
{
  "text": "Loss of PTEN activates PI3K/AKT signaling and promotes tumor growth.",
  "max_references": 5
}
```

| Field | Type | Required | What it does |
| --- | --- | --- | --- |
| `text` | string | yes | One sentence, the way it would appear in a paper. At least 10 characters, at most 1,000. Remove existing citation markers first. |
| `max_references` | integer | no | The most papers to return, 1 to 25. Default 10. |

Cite does not take a `model`; any other field is refused with `422`.

## Response

```json
{
  "status": "ok",
  "query": "Loss of PTEN activates PI3K/AKT signaling and promotes tumor growth.",
  "references": [
    {
      "pmid": "12345678",
      "title": "...",
      "url": "https://pubmed.ncbi.nlm.nih.gov/12345678/",
      "n_citation": 1350,
      "date": "2008",
      "journal": "...",
      "authors": ["..."],
      "evidence": [{"quote": "...", "context_type": "abstract"}],
      "why": "Shows that PTEN loss increases AKT phosphorylation in tumors."
    }
  ],
  "diagnostics": {"agent_seconds": 21.4, "...": "..."},
  "usage": {"charged_usd": 0.0712, "balance_usd": 24.88, "...": "..."}
}
```

| Field | What it holds |
| --- | --- |
| `status` | `ok`, or `no_results` when GLKB found nothing that supports the sentence. |
| `references` | The supporting papers, best first. `why` says in one line why each one fits; `evidence` quotes the passage from its title or abstract. |
| `diagnostics` | Timing and counts, for troubleshooting. Do not build on them; they may change. |
| `usage` | What the call cost. See [Billing and limits](/api-docs/billing-and-limits#the-usage-object). |

`no_results` is still a successful search and is charged like `ok`.

## Example

```python
import os
import requests

response = requests.post(
    "{{API_BASE_URL}}/api-key-agent/cite",
    headers={"Authorization": f"Bearer {os.environ['GLKB_API_KEY']}"},
    json={"text": "Loss of PTEN activates PI3K/AKT signaling and promotes tumor growth.",
          "max_references": 5},
    timeout=120,
)
response.raise_for_status()
for ref in response.json()["references"]:
    print(ref["pmid"], ref["title"], "-", ref["why"])
```

## Tips

- **One claim per call.** A sentence with two claims gets papers for whichever is easier to find.
- **Keep the specifics.** Genes, cell types, species and outcomes are what the search matches on.
- **Check before you cite.** Read the `evidence` passage, and the paper, before you put a citation in your text.

## Errors

| Status | Why |
| --- | --- |
| `422` | `text` is too short or too long, or the body has a field Cite does not take. |
| `402`, `429` | Balance, spend limit, or 10 calls already running on this key. |
| `502`, `504` | The search could not finish (it has 60 seconds). Nothing is charged; try again. |

The full list is on [Errors](/api-docs/errors).
