# Side chat
### A quick question about an answer or report you already have.

## What it is for

Side chat answers small questions about earlier answers: "Which of these papers are human studies?", "Explain this sentence for a student", "What does RFX6 do?". It makes one model call and searches nothing new, so it answers in seconds and costs a cent or two. If a question needs new literature, it says so; ask it with [Ask](/api-docs/ask) or [Investigate](/api-docs/investigate) instead. Nothing is saved.

## Request

```
POST {{API_BASE_URL}}/api-key-agent/side-chat
Authorization: Bearer <your key>
Content-Type: application/json
```

Tell it what to read in one of two ways:

- **An Investigate session of this key.** Send the `session_id` you used for [Investigate](/api-docs/investigate). Side chat reads the reports in that session, including one still being written.
- **Answers you hold.** Ask and Stream keep no session, so send their questions and answers back in `turns`.

You cannot send both. You can also send neither, and ask about a `quote` alone.

| Field | Type | Required | What it does |
| --- | --- | --- | --- |
| `question` | string | yes | Your question, up to 4,000 characters. |
| `session_id` | string | no | An Investigate session this key ran. |
| `turns` | list | no | Earlier exchanges, oldest first, up to 60: `{"question", "answer", "references": [{"pmid", "title", "journal", "year"}], "investigate": false}`. |
| `quote` | string | no | A passage the question is about, up to 8,000 characters. |
| `thread` | list | no | The side conversation so far, so you can ask a second side question: `{"role": "user" or "assistant", "content"}`, up to 40. |
| `model` | string | no | A chat model from [Models](/api-docs/models). Default: the chat default. |

Any other field is refused with `422`.

## Examples

About an Investigate session:

```bash
curl -s -X POST "{{API_BASE_URL}}/api-key-agent/side-chat" \
  -H "Authorization: Bearer $GLKB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"session_id": "crc-metformin-01", "question": "Which of the cited papers are randomized trials?"}'
```

About an answer you got from Ask:

```python
import os
import requests

HEADERS = {"Authorization": f"Bearer {os.environ['GLKB_API_KEY']}"}
BASE_URL = "{{API_BASE_URL}}"

first = requests.post(f"{BASE_URL}/api-key-agent/ask", headers=HEADERS,
                      json={"question": "What is RFX6?", "max_articles": 5}, timeout=600).json()

side = requests.post(f"{BASE_URL}/api-key-agent/side-chat", headers=HEADERS, json={
    "question": "Explain this in one sentence for a first-year student.",
    "turns": [{
        "question": "What is RFX6?",
        "answer": first["answer"],
        "references": [{"pmid": r["pmid"], "title": r["title"]} for r in first["references"]],
    }],
}, timeout=150).json()

print(side["answer"])
```

## Response

```json
{
  "answer": "RFX6 is a gene that helps the pancreas build its insulin-making cells [31234567].",
  "session_id": null,
  "transcript": {"included": 1, "omitted": 0, "in_progress": false},
  "usage": {"charged_usd": 0.0012, "balance_usd": 24.87, "...": "..."}
}
```

| Field | What it holds |
| --- | --- |
| `answer` | The answer, in Markdown. It cites only papers that are in the conversation; any other PMID is removed. |
| `session_id` | The session you sent, or `null`. |
| `transcript` | How many earlier exchanges it read (`included`), how many it had to leave out because the conversation was too long (`omitted`), and whether a run was still going (`in_progress`). |
| `usage` | What the call cost. |

## Errors

| Status | Why |
| --- | --- |
| `404` `session_not_found` | This key has no Investigate session with that `session_id`. Sessions belong to the key that ran them; another key, even on the same account, cannot read them. Not charged. |
| `422` | Both `session_id` and `turns`, an empty question, or a field Side chat does not take. |
| `402`, `429` | Balance, spend limit, or 10 calls already running on this key. |
| `502`, `504` | GLKB could not answer. Not charged. |

The full list is on [Errors](/api-docs/errors).
