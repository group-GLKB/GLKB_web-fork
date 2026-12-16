# Stream
### The same answer as Ask, sent piece by piece while it is written.

## Request

```
POST {{API_BASE_URL}}/api-key-agent/stream
Authorization: Bearer <your key>
Content-Type: application/json
```

The body is the same as [Ask](/api-docs/ask): `question`, and optionally `max_articles`, `model` and `filters`.

## How the stream looks

The response is a [Server-Sent Events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events) stream. Each message is one line that starts with `data: `, followed by a JSON object, and a blank line:

```
data: {"step": "Started", "run_id": "9f1c...", "session_id": "stream_3a7b..."}

data: {"step": "Understanding the question", "type": "progress", "phase": "planning", "label": "Understanding the question", "percent": 5}

data: {"step": "Delta", "block": 2, "delta": "TP53 promotes apoptosis mainly by "}

data: {"step": "Complete", "response": "TP53 promotes ...", "references": [...], "usage": {...}}
```

Lines that start with `:` (such as `: keepalive`) are sent every 15 seconds while GLKB is busy. They only keep the connection open; ignore them.

A browser's built-in `EventSource` cannot send a POST or an `Authorization` header, so read the stream with `fetch`, `requests` or a similar client. Call it from your server, not from a browser (see [Authentication](/api-docs/authentication)).

## Messages you will see

| `step` | What it means | What to do |
| --- | --- | --- |
| `Started` | GLKB has started on your question. | Keep `run_id` if you want to look the answer up later. |
| a progress label, with `"type": "progress"` | What GLKB is doing now: `phase` (`planning`, `searching`, `reading`, `writing`, `finalizing`), a readable `label` and a rough `percent`. | Show the label to the user, if you like. |
| `Waiting in queue` (`"type": "progress"`, phase `queued`) | GLKB is busy and your question is waiting for a free slot. | Wait. |
| `Thinking` | A short opening line shown while GLKB starts. It is not part of the answer. | Show it or ignore it. Never add it to the answer. |
| `Delta` | A new piece of text. `delta` holds the new characters only. | Append it to the text of the same `block` (see below). |
| `Answer` | The finished answer text (`response`), sent just before `Complete`. | Replace what you built from `Delta`s with it. |
| `Complete` | The final message: `response`, `references` and `usage`, like Ask's `answer`, `references` and `usage`. | This is the result. The call is charged now. |
| `Error` | GLKB could not answer. `error` says why. | Nothing is charged. Try again later. |
| `Processing` | Internal notes on the searches GLKB runs. | Ignore. The content may change at any time. |

**Building the text from `Delta`s.** While GLKB searches, it sometimes writes a sentence about what it is about to do. That text arrives in `Delta`s too, with a lower `block` number. When `block` goes up, drop what you have and start again: only the highest `block` is the answer.

**How a stream ends.** A good stream ends with `Complete`. If it ends with `Error`, or the connection closes without `Complete`, the call failed and you are not charged.

`Complete` also carries other fields (for example `direct_citations`, which places each citation in the text, and `kg_query_list`). They are used by the GLKB website and may change; rely on `response`, `references` and `usage`.

## Example

```python
import json
import os
import requests

response = requests.post(
    "{{API_BASE_URL}}/api-key-agent/stream",
    headers={"Authorization": f"Bearer {os.environ['GLKB_API_KEY']}"},
    json={"question": "What is the role of TP53 in apoptosis?", "max_articles": 5},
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
    if frame.get("type") == "progress":
        print(f"[{frame.get('percent') or 0:>3}%] {frame.get('label')}")
    elif step == "Delta":
        if frame["block"] != block:       # a new block replaces the old text
            block, text = frame["block"], ""
        text += frame["delta"]
    elif step == "Complete":
        result = frame
        break
    elif step == "Error":
        raise RuntimeError(frame.get("error"))

if result is None:
    raise RuntimeError("The stream ended without an answer; nothing was charged.")
print(result["response"].split("\n## Citations")[0])
print("Charged:", result["usage"]["charged_usd"], "USD")
```

## Closing the stream early

If you close the connection after `Started`, GLKB has already begun working, and the call is charged a flat **$0.05**. Closing before `Started` costs nothing.

## Errors before the stream starts

A refused request is answered with an ordinary HTTP error, not a stream: `401`/`403` for the key, `402` for the balance or spend limit, `422` for the body, `429` when the key already has 10 calls running. See [Errors](/api-docs/errors).
