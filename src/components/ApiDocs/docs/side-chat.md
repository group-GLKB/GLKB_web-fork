# Side chat
### A quick question about an answer or report you already have.

## What it is for

Side chat answers small questions about earlier answers: "Which of these papers are human studies?", "Explain this sentence for a student", "What does RFX6 do?". It makes one model call and searches nothing new, so it answers in seconds and costs a fraction of a cent. If a question needs new literature, it says so; ask it with [Ask](/api-docs/ask) instead. Nothing is saved: the side question does not become part of the conversation.

## Request

```
POST {{API_BASE_URL}}/api-key-agent/side-chat
Authorization: Bearer <your key>
Content-Type: application/json
```

Tell it what to read in one of two ways:

- **A conversation of this key.** Send the `session_id` of a conversation you had with [Ask](/api-docs/ask) or [Stream](/api-docs/stream), at any level. Side chat reads its questions and answers.
- **Answers you hold.** Send them in `turns`.

You cannot send both. You can also send neither, and ask about a `quote` alone.

| Field | Type | Required | What it does |
| --- | --- | --- | --- |
| `question` | string | yes | Your question, up to 4,000 characters. |
| `session_id` | string | no | A conversation this key had with Ask or Stream. |
| `turns` | list | no | Earlier exchanges, oldest first, up to 60: `{"question", "answer", "references": [{"pmid", "title", "journal", "year"}], "investigate": false}`. Set `investigate` to `true` for a report from Extra. |
| `quote` | string | no | A passage the question is about, up to 8,000 characters. |
| `thread` | list | no | The side conversation so far, so you can ask a second side question: `{"role": "user" or "assistant", "content"}`, up to 40. |
| `model` | string | no | A model from [Models](/api-docs/models). Default: the default model. |

Side chat has no levels: `effort` is refused with `422`, like any other field it does not take.

## Examples

About a conversation you had with Ask (here, the one from the [follow-up example](/api-docs/ask#follow-up-questions)):

```bash
curl -s -X POST "{{API_BASE_URL}}/api-key-agent/side-chat" \
  -H "Authorization: Bearer $GLKB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"session_id": "tp53-apoptosis-01", "question": "Which of the cited papers are reviews?"}'
```

About an answer you hold:

```python
import os
import requests

response = requests.post(
    "{{API_BASE_URL}}/api-key-agent/side-chat",
    headers={"Authorization": f"Bearer {os.environ['GLKB_API_KEY']}"},
    json={
        "question": "Explain this in one sentence for a first-year student.",
        "turns": [{
            "question": "What is RFX6?",
            "answer": "RFX6 is a transcription factor that pancreatic islet cells need to develop and to make insulin [20148032].",
            "references": [{"pmid": "20148032", "title": "Rfx6 directs islet formation and insulin production in mice and humans"}],
        }],
    },
    timeout=150,
)
response.raise_for_status()
side = response.json()
print(side["answer"])
print("Charged:", side["usage"]["charged_usd"], "USD")
```

## Response

```json
{
  "answer": "RFX6 is a protein that helps control genes needed for the development of pancreatic cells that make insulin, a hormone that regulates blood sugar.",
  "session_id": null,
  "transcript": {"included": 1, "omitted": 0, "in_progress": false},
  "usage": {"prompt_tokens": 506, "completion_tokens": 31, "total_tokens": 537, "charged_usd": 0.000661, "balance_usd": 24.87, "currency": "USD"}
}
```

| Field | What it holds |
| --- | --- |
| `answer` | The answer, in Markdown. It cites only papers that are in the conversation; any other PMID is removed. |
| `session_id` | The conversation you sent, or `null`. |
| `transcript` | How many earlier exchanges it read (`included`), how many it left out because the conversation was too long (`omitted`; the oldest go first), and whether a run still in progress was included (`in_progress`). |
| `usage` | What the call cost. |

## Errors

| Status | Why |
| --- | --- |
| `404` `session_not_found` | This key has no conversation with that `session_id`. Conversations belong to the key that had them; another key, even on the same account, cannot read them. Not charged. |
| `409` `session_busy` | The conversation's last call has not finished yet. Ask again when it has. |
| `422` | Both `session_id` and `turns`, an empty question, or a field Side chat does not take. |
| `402`, `429` | Your balance or spend limit, or too many calls running at once. |
| `502`, `504` | GLKB could not answer. Not charged. |

The full list is on [Errors](/api-docs/errors).
