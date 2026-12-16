# Ask
### Send a question, get back one cited answer as JSON.

## Request

```
POST {{API_BASE_URL}}/api-key-agent/ask
Authorization: Bearer <your key>
Content-Type: application/json
```

```json
{
  "question": "What is the role of TP53 in apoptosis?",
  "max_articles": 10
}
```

| Field | Type | Required | What it does |
| --- | --- | --- | --- |
| `question` | string | yes | Your question, in plain language. |
| `max_articles` | integer | no | The most papers to return in `references`, 1 to 30. Default 30. |
| `model` | string | no | Which model writes the answer. Leave it out for the default. See [Models](/api-docs/models). |
| `filters` | list of strings | no | `["review"]` to search only review articles, `["non_review"]` to leave reviews out. Leave it out to search everything. |

Each call stands on its own. GLKB does not remember earlier calls, so include everything the question needs.

## Response

```json
{
  "answer": "TP53 promotes apoptosis mainly by switching on genes such as PUMA and NOXA [12345678](https://pubmed.ncbi.nlm.nih.gov/12345678)[[c1]] ...\n\n## Citations\n[[c1]]: \"...\"",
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

| Field | What it holds |
| --- | --- |
| `answer` | The answer, in Markdown. Each claim is followed by a link to the PubMed paper it rests on and a marker such as `[[c1]]`. The `## Citations` section at the end gives the sentence from the paper behind each marker. Cut the text at `## Citations` if you only want the answer. |
| `references` | The cited papers, in the order the answer first cites them. `evidence` holds the passage GLKB read; `context_type` says where it came from (`title`, `abstract` or full text). A paper GLKB cannot look up has only its PMID as its title. |
| `usage` | What the call cost and your balance after it. See [Billing and limits](/api-docs/billing-and-limits#the-usage-object). |

## Time and cost

Most answers take 20 to 60 seconds and cost a few cents. Set your HTTP client's timeout to several minutes (the examples use 600 seconds), so a slow answer is not cut off.

## Example

```bash
curl -s -X POST "{{API_BASE_URL}}/api-key-agent/ask" \
  -H "Authorization: Bearer $GLKB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"question": "Which genes are most often mutated in pancreatic cancer?", "max_articles": 8}'
```

```python
import os
import requests

response = requests.post(
    "{{API_BASE_URL}}/api-key-agent/ask",
    headers={"Authorization": f"Bearer {os.environ['GLKB_API_KEY']}"},
    json={"question": "Which genes are most often mutated in pancreatic cancer?", "max_articles": 8},
    timeout=600,
)
response.raise_for_status()
result = response.json()
print(result["answer"].split("\n## Citations")[0])
```

## Errors

| Status | Why |
| --- | --- |
| `401`, `403` | The key is missing, wrong, disabled or deleted. |
| `402` | Your balance is used up, or this key reached its monthly spend limit. |
| `422` | The body is not valid, for example `max_articles` out of range. |
| `429` | This key already has 10 calls running. |
| `502`, `504` | GLKB could not finish the answer. Nothing is charged; try again. |

The full list is on [Errors](/api-docs/errors).
