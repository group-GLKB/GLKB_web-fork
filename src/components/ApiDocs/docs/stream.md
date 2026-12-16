# Stream
### The same answer or report as Ask, with progress while GLKB works.

## Request

```
POST {{API_BASE_URL}}/api-key-agent/stream
Authorization: Bearer <your key>
Content-Type: application/json
```

The body is the same as [Ask](/api-docs/ask#request): `question`, and optionally `effort`, `model`, `max_articles`, `session_id`, `filters`, `ranking_mode` and `force_full_research`. Stream works at every level, and it is the best way to run Extra (see [Effort levels](/api-docs/effort-levels)).

## How the stream looks

The response is a [Server-Sent Events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events) stream. Each message is one line that starts with `data: `, then a JSON object, then a blank line:

```
data: {"step": "Started", "session_id": "tp53-apoptosis-02"}

data: {"step": "Searching for relevant articles", "type": "progress", "phase": "searching", "label": "Searching PubMed", "percent": 25, "detail": {"percent": 25}}

data: {"step": "Delta", "block": 4, "delta": "TP53 promotes apoptosis mainly by "}

data: {"step": "Complete", "done": true, "response": "TP53 promotes ...", "references": [...], "usage": {...}}
```

A line that starts with `:` (`: keepalive`) arrives about every 15 seconds when nothing else does. It only keeps the connection open; ignore it.

A browser's built-in `EventSource` cannot send a POST or an `Authorization` header, so read the stream with `fetch`, `requests` or a similar client. Call it from your server, not from a browser (see [Authentication](/api-docs/authentication)).

## Messages at every level

| Message | How to spot it | What it holds | What to do |
| --- | --- | --- | --- |
| Started | `step` is `Started` | `session_id`. At Extra, also `run_id`. | Keep both. At Extra you need them to [collect the report](/api-docs/collecting-results) if the connection drops. |
| Progress | `type` is `progress` | `phase`, a readable `label`, a rough `percent`, and `detail` with counts (and, at Extra, the papers being read). | Show the label, if you like. |
| Delta | `step` is `Delta` | `block` and `delta`, a new piece of text. | Build a preview (see below). |
| Complete | `step` is `Complete` | The result: `response`, `references`, `citations`, `direct_citations`, `session_id`, `effort`, `model`, `route`, `usage` and `execution_time` (seconds). The same fields as [Ask](/api-docs/ask#response), with `response` in place of `answer`. It also has `run_id`: at Extra, the same ID `Started` gave you; at Low, Medium and High, `null`. | This is the result. You are charged now. |
| Error | `step` is `Error` | `error`, a sentence that says what happened, and `billing` (`charged_usd` is `0`). | Nothing is charged. Try again later. |

`phase` is one of `queued` (waiting for a free slot when GLKB is busy), `planning`, `searching`, `screening`, `reading`, `analyzing`, `writing`, `verifying`, `finalizing` and `summary` (the last message of a report, with the totals).

## Messages at Low, Medium and High

| Message | How to spot it | What it holds |
| --- | --- | --- |
| Thinking | `type` is `thinking` | `delta`: a short note on what GLKB is doing. Not part of the answer; never add it to the answer. |
| Answer | `type` is `answer` | `response`: the finished answer text, sent just before `Complete`. |

**Building the text from `Delta`s.** While GLKB searches, it sometimes writes a sentence about what it will do next. That text also arrives in `Delta`s, with a lower `block` number. When `block` goes up, drop what you have and start again: only the highest `block` is the answer.

## Messages at Extra

| Message | How to spot it | What it holds |
| --- | --- | --- |
| Question rewritten | `type` is `question_rewritten` | On a follow-up: the question as you sent it (`original`) and as GLKB understood it with the conversation in mind (`question`). |
| Follow-up route | `type` is `followup_route` | On a follow-up: `route`, how GLKB will answer it (see [Follow-up questions](/api-docs/ask#follow-up-questions)), and a short `reason`. |

At Extra, each `Delta` is one finished section of the report, in order. Treat them as a preview: the final report in `Complete` can have more.

## How a stream ends

A good stream ends with `Complete`. If it ends with `Error`, or the connection closes before `Complete`, the call failed and you are not charged.

## Example

The same code works at every level. Change `effort` to try another one.

```python
import json
import os
import requests

response = requests.post(
    "{{API_BASE_URL}}/api-key-agent/stream",
    headers={"Authorization": f"Bearer {os.environ['GLKB_API_KEY']}"},
    json={"question": "What is the role of TP53 in apoptosis?", "effort": "medium", "max_articles": 5},
    stream=True,
    timeout=600,
)
response.raise_for_status()

block, text, result = None, "", None
for line in response.iter_lines(decode_unicode=True):
    if not line or not line.startswith("data: "):
        continue                          # blank lines and ": keepalive"
    frame = json.loads(line[len("data: "):])
    step = frame.get("step")
    if step == "Started":
        print("session_id:", frame["session_id"], "run_id:", frame.get("run_id"))
    elif frame.get("type") == "progress":
        print(f"[{frame.get('percent') or 0:>3}%] {frame.get('label')}")
    elif step == "Delta":
        if frame["block"] != block:       # a new block replaces the old text
            block, text = frame["block"], ""
        text += frame["delta"]
    elif step == "Complete":
        result = frame
        break
    elif step == "Error":
        raise RuntimeError(frame["error"])

if result is None:
    raise RuntimeError("The stream ended without an answer; nothing was charged.")
print(result["response"].split("\n## Citations")[0])
print("Charged:", result["usage"]["charged_usd"], "USD")
```

## Closing the stream early

If you close the connection after `Started`, GLKB keeps working. It finishes the answer or report and charges what it really cost. If the run fails, nothing is charged.

- **At Extra** you can still get the report: [collect it](/api-docs/collecting-results) with the `run_id` or `session_id`.
- **At Low, Medium and High** the answer cannot be collected later. If you do not want it, it is better not to start the call.

Until the run finishes, it still counts as a call in progress, and a new question in the same conversation gets `409 session_busy`.

## Errors before the stream starts

A refused request gets an ordinary HTTP error, not a stream: `400` for a level or model that is not available, `401`/`403` for the key, `402` for the balance or spend limit, `409` when the conversation is busy, `422` for the body, `429` when too many calls are running. See [Errors](/api-docs/errors).
