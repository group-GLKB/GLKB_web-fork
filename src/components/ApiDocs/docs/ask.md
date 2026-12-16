# Ask
### Send a question, get back one cited answer or report as JSON.

## Request

```
POST {{API_BASE_URL}}/api-key-agent/ask
Authorization: Bearer <your key>
Content-Type: application/json
```

```json
{
  "question": "What is the role of TP53 in apoptosis?",
  "effort": "medium",
  "max_articles": 10
}
```

| Field | Type | Required | What it does |
| --- | --- | --- | --- |
| `question` | string | yes | Your question, in plain language. At most 20,000 characters. |
| `effort` | string | no | How much work the answer gets: `low`, `medium` (default), `high` or `extra`. See [Effort levels](/api-docs/effort-levels). |
| `model` | string | no | Which model writes the answer. Leave it out for the default. See [Models](/api-docs/models). |
| `max_articles` | integer | no | Low, Medium, High: how many papers to retrieve, 1 to 30 (default 30). Extra: the most papers to list in `references`, 1 to 100 (default 20). |
| `session_id` | string | no | Your name for the conversation. Send it again to ask a follow-up. See [Follow-up questions](#follow-up-questions). |
| `filters` | list | no | Low, Medium, High only. `["review"]` searches only review articles, `["non_review"]` leaves them out. |
| `ranking_mode` | string | no | Low, Medium, High only. `"high_impact"` prefers high-impact papers, `"recent"` prefers new ones. Default `"default"`. |
| `force_full_research` | boolean | no | Extra only. `true` makes a follow-up run a full new report. |

Any other field is refused with `422`. The message names the fields Ask takes.

## Response

```json
{
  "status": "complete",
  "answer": "TP53 promotes apoptosis mainly by switching on genes such as PUMA and NOXA [12345678](https://pubmed.ncbi.nlm.nih.gov/12345678/)[[c1]] ...\n\n## Citations\n[[c1]]: \"...\"",
  "references": [
    {
      "pmid": "12345678",
      "title": "...",
      "url": "https://pubmed.ncbi.nlm.nih.gov/12345678/",
      "n_citation": 412,
      "date": 2019,
      "journal": "...",
      "authors": ["..."],
      "evidence": [{"quote": "...", "context_type": "abstract"}]
    }
  ],
  "citations": [],
  "direct_citations": [
    {"marker": "c1", "pmid": "12345678", "quote": "...", "verified": true, "context_type": "abstract", "offsets": [212]}
  ],
  "session_id": "9b2f0c4e1d7a4b6f8e3c2a1b0d9e8f7a",
  "run_id": null,
  "effort": "medium",
  "model": "gpt-6.1-terra",
  "route": null,
  "clarification": null,
  "usage": {
    "prompt_tokens": 114702,
    "completion_tokens": 1124,
    "total_tokens": 115826,
    "charged_usd": 0.024069,
    "balance_usd": 24.975931,
    "currency": "USD"
  }
}
```

| Field | What it holds |
| --- | --- |
| `status` | `complete`. |
| `answer` | The answer (Low, Medium, High) or report (Extra), in Markdown. See [Citations](#citations). |
| `references` | The cited papers, in the order they are first cited. Each has `pmid` and `title`, and, when known, `url`, `fulltext_url`, `n_citation`, `date` (the year, as a number), `journal`, `authors`, `abstract` and `evidence` (passages GLKB read, with `context_type`: `title`, `abstract`, `fulltext` or `answer`). |
| `citations` | For a report: one entry per citation, `{pmid, quote, section, uncertainty}`. `section` is the part of the paper the quote comes from, such as `Abstract` or `Results`; `uncertainty` is `low`, `medium` or `high`. Empty for an answer. |
| `direct_citations` | For an answer: one entry per `[[cN]]` marker, `{marker, pmid, quote, verified, context_type, offsets}`. Empty for a report. |
| `session_id` | The conversation's ID: yours, or one GLKB made for you. Send it again to follow up. |
| `run_id` | Extra: the run's ID, for [Collecting results](/api-docs/collecting-results). `null` at other levels. |
| `effort` | The level that answered. |
| `model` | The model that was asked to answer. |
| `route` | Extra follow-ups only: how GLKB answered it (see below). Otherwise `null`. |
| `clarification` | Not used. Always `null`. |
| `usage` | What the call cost and your balance after it. See [Billing and limits](/api-docs/billing-and-limits#the-usage-object). |

## Citations

**Low, Medium and High.** In an answer, each claim is followed by a link to its paper and a marker. The `## Citations` block at the end gives the quote behind each marker. Cut the text at `## Citations` if you only want the answer. The same quotes are in `direct_citations`.

```
TP53 switches on PUMA and NOXA [12345678](https://pubmed.ncbi.nlm.nih.gov/12345678/)[[c1]].

## Citations
[[c1]]: "p53 induces apoptosis through the transcriptional activation of PUMA and NOXA."
```

**Extra.** In a report, the quote is the link's title, and there is no `## Citations` block. The same quotes are in `citations`. (A follow-up at Extra that GLKB answers from the earlier reports comes back as an answer, in the first form.)

```
Metformin users had fewer colorectal cancers [39790228](https://pubmed.ncbi.nlm.nih.gov/39790228 "metformin users had lower incidence of ... colorectal (HR = 0.75, 95% CI 0.62-0.92)").
```

## Follow-up questions

Every answer belongs to a conversation, named by `session_id`. Send your own ID (letters, digits and `. _ : -`, up to 100 characters), or leave it out and use the one that comes back. To ask a follow-up, send the same `session_id` with the new question. GLKB then sees the earlier questions and answers.

```python
import os
import requests

BASE_URL = "{{API_BASE_URL}}"
HEADERS = {"Authorization": f"Bearer {os.environ['GLKB_API_KEY']}"}


def ask(body):
    response = requests.post(f"{BASE_URL}/api-key-agent/ask", headers=HEADERS, json=body, timeout=600)
    response.raise_for_status()
    return response.json()


first = ask({"question": "What is the role of TP53 in apoptosis?", "session_id": "tp53-apoptosis-01"})
print(first["answer"].split("\n## Citations")[0])

follow_up = ask({
    "question": "Which of these mechanisms are targeted by drugs in clinical trials?",
    "session_id": "tp53-apoptosis-01",
    "effort": "low",
})
print(follow_up["answer"].split("\n## Citations")[0])
```

Good to know:

- **Any level, any order.** A conversation can mix levels. A report at Extra can follow quick answers, and the other way round.
- **One question at a time.** While a call in a conversation is still running, a new call with the same `session_id` is refused with `409 session_busy`. Wait for it to finish. To run questions in parallel, give each its own `session_id`, or none.
- **Each key has its own conversations.** Another key, even on the same account, that sends the same `session_id` starts a separate conversation.
- **A follow-up at Extra may take a shortcut.** GLKB first checks what the earlier reports already cover, and `route` says what it did: `answer_from_prior` (answered from the earlier reports, in under a minute, as an answer rather than a report), `incremental` (searched only for what is new) or `full` (a full new report). You pay what the run cost. Send `"force_full_research": true` to always get a full report.

## Time and timeouts

Low, Medium and High usually answer in 10 seconds to 2 minutes; set your HTTP timeout to at least 5 minutes (the examples use 600 seconds). Extra takes 6 to 12 minutes, and Ask sends nothing until the report is ready, so set at least 30 minutes, or use [Stream](/api-docs/stream).

If you give up waiting, GLKB still finishes the call and charges what it cost. An Extra report can then be collected with [`GET /run?session_id=`](/api-docs/collecting-results). An answer at Low, Medium or High cannot be collected later, so do not cut those calls short.

## Example

```bash
curl -s -X POST "{{API_BASE_URL}}/api-key-agent/ask" \
  -H "Authorization: Bearer $GLKB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"question": "Which genes are most often mutated in pancreatic cancer?", "effort": "low", "max_articles": 8}'
```

```python
import os
import requests

response = requests.post(
    "{{API_BASE_URL}}/api-key-agent/ask",
    headers={"Authorization": f"Bearer {os.environ['GLKB_API_KEY']}"},
    json={
        "question": "How do SGLT2 inhibitors reduce heart failure hospitalizations?",
        "effort": "high",
        "max_articles": 10,
    },
    timeout=600,
)
response.raise_for_status()
result = response.json()
print(result["answer"].split("\n## Citations")[0])
print("Charged:", result["usage"]["charged_usd"], "USD")
```

## Errors

| Status | Why |
| --- | --- |
| `400` | `effort_unavailable` (Max is switched off) or `model_unavailable` (no such model for this level). |
| `401`, `403` | The key is missing, wrong, disabled or deleted. |
| `402` | Your balance is used up, set aside for calls still running, or this key reached its monthly spend limit. |
| `409` | `session_busy`: the conversation's last call has not finished. |
| `422` | The body is not valid, for example a question over 20,000 characters or `max_articles` out of range. |
| `429` | Too many calls running at once. |
| `502`, `503`, `504` | GLKB could not finish. Nothing is charged; try again. |

The full list, with each error's message, is on [Errors](/api-docs/errors).
