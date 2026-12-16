# Quickstart
### Create a key and get your first cited answer.

## Before you start

You need three things:

- **A GLKB account.** Sign in on the GLKB site.
- **Money in your API balance.** API calls are paid from your account's dollar balance, at what each call costs GLKB to run. A typical answer costs a few cents. See [Billing and limits](/api-docs/billing-and-limits).
- **curl, or Python 3 with `requests`** (`pip install requests`).

## 1. Create a key

Open the [API page](/api-page) and choose **Create key**. Copy the key when it is shown: GLKB shows a key in full only once.

Keep it in an environment variable rather than in your code:

```bash
export GLKB_API_KEY="glkb_dev_..."
```

[[[glkb-info]]]Keep keys on the server
Anyone who has your key can spend your balance. Never put it in browser code, a mobile app or a public repository. If a key leaks, disable or delete it on the API page.
[[[/glkb-info]]]

## 2. Ask a question

Every request goes to `{{API_BASE_URL}}` and carries the key in the `Authorization` header.

```bash
curl -s -X POST "{{API_BASE_URL}}/api-key-agent/ask" \
  -H "Authorization: Bearer $GLKB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"question": "What is the role of TP53 in apoptosis?", "max_articles": 5}'
```

The same call in Python:

```python
import os
import requests

BASE_URL = "{{API_BASE_URL}}"
API_KEY = os.environ["GLKB_API_KEY"]

response = requests.post(
    f"{BASE_URL}/api-key-agent/ask",
    headers={"Authorization": f"Bearer {API_KEY}"},
    json={"question": "What is the role of TP53 in apoptosis?", "max_articles": 5},
    timeout=600,
)
response.raise_for_status()
result = response.json()

print(result["answer"])
for ref in result["references"]:
    print(ref["pmid"], ref["title"])
print("Charged:", result["usage"]["charged_usd"], "USD")
```

An answer usually takes 20 to 60 seconds. GLKB searches its knowledge graph and PubMed, reads the papers it finds and writes an answer that cites them.

## 3. Read the response

```json
{
  "answer": "TP53 promotes apoptosis by ... [12345678](https://pubmed.ncbi.nlm.nih.gov/12345678)[[c1]] ...\n\n## Citations\n[[c1]]: \"...\"",
  "references": [
    {
      "pmid": "12345678",
      "title": "...",
      "url": "https://pubmed.ncbi.nlm.nih.gov/12345678/",
      "n_citation": 412,
      "date": "2019",
      "journal": "...",
      "authors": ["..."],
      "evidence": [{"quote": "...", "context_type": "abstract"}]
    }
  ],
  "usage": {
    "prompt_tokens": 18450,
    "completion_tokens": 1210,
    "total_tokens": 19660,
    "charged_usd": 0.048213,
    "balance_usd": 24.951787,
    "currency": "USD"
  }
}
```

- **`answer`** is Markdown. Each claim cites the paper it rests on as a PubMed link, followed by a marker such as `[[c1]]`. The `## Citations` block at the end gives, for each marker, the sentence from the paper that supports the claim. To show only the answer, cut the text at `## Citations`.
- **`references`** lists the cited papers in the order they first appear, at most `max_articles` of them.
- **`usage`** says what this call cost (`charged_usd`) and what is left in your balance (`balance_usd`).

## Next steps

- [Choosing an endpoint](/api-docs/choosing-an-endpoint): stream the answer as it is written, or run a deep-research report.
- [Running many questions](/api-docs/running-many-questions): ask about a list of genes or drugs.
- [Errors](/api-docs/errors): what each status code means.
