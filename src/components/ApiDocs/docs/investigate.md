# Investigate
### A deep-research report on one question. It takes several minutes.

## What you get

Investigate searches the literature from several angles, screens hundreds of candidate papers, reads the most relevant ones (in full where it can) and writes a report with sections:

- what the evidence shows;
- where studies disagree;
- how strong the evidence is;
- a direct answer;
- open questions.

It checks every cited claim against its source before it returns. A report usually takes **7 to 13 minutes** and costs about **$0.27** on the default model.

There are two ways to call it. Use the streaming one unless you have a reason not to.

| Endpoint | Returns |
| --- | --- |
| `POST /api-key-agent/investigate/stream` | Progress while it works, then the report. If the connection drops, the report is still finished and you can collect it. |
| `POST /api-key-agent/investigate` | Nothing until the report is ready, then the whole report as JSON. Some networks close a connection that is silent for minutes. |

## Request

```
POST {{API_BASE_URL}}/api-key-agent/investigate/stream
Authorization: Bearer <your key>
Content-Type: application/json
```

```json
{
  "question": "Does metformin reduce colorectal cancer risk in adults with type 2 diabetes?",
  "session_id": "crc-metformin-01"
}
```

| Field | Type | Required | What it does |
| --- | --- | --- | --- |
| `question` | string | yes | The research question, as a full sentence. |
| `session_id` | string | no | A name you choose (up to 100 characters) for a line of questions. Reuse it to ask a follow-up about the same report. Leave it out for a one-off report. |
| `max_articles` | integer | no | The most papers to list in `references`, 1 to 100. Default 20. It does not change how many papers are read. |
| `model` | string | no | `gpt-6.1-terra` (default) or `gpt-6.1-sol`. GPT-6 Luna is not available for Investigate through the API. |
| `force_full_research` | boolean | no | `true` makes a follow-up run a full new investigation (see below). Default `false`. |

Any other field is refused with `422`.

## The stream

The stream works like [Stream](/api-docs/stream): `data:` lines of JSON, and `: keepalive` lines every 15 seconds to ignore.

| `step` | What it means |
| --- | --- |
| `Started` | The run has begun. Keep `run_id` and `session_id`: you need them to [collect the report](#polling) if the connection drops. |
| a progress label, with `"type": "progress"` | What it is doing now, with `phase` (`planning`, `searching`, `screening`, `reading`, `analyzing`, `writing`, `verifying`, `finalizing`), a readable `label` and a rough `percent`. |
| `Interpreting the question` and `Choosing how to answer` | Sent only on a follow-up. They say how GLKB understood the follow-up and how it will answer it (see below). |
| `Delta` | Sections of the report as they are finished. This is a preview; the final text is in `Complete`. |
| `Complete` | The report (`response`), its `references`, its `citations` and `usage`. You are charged now. |
| `Error` | The run failed. Nothing is charged. |
| `Processing` | Internal notes. Ignore them. |

`citations` lists each citation in the report with the passage it rests on: `pmid`, `quote` and the report `section` it appears in.

## Example

```python
import json
import os
import requests

BASE_URL = "{{API_BASE_URL}}"
HEADERS = {"Authorization": f"Bearer {os.environ['GLKB_API_KEY']}"}

response = requests.post(
    f"{BASE_URL}/api-key-agent/investigate/stream",
    headers=HEADERS,
    json={"question": "Does metformin reduce colorectal cancer risk in adults with type 2 diabetes?"},
    stream=True,
    timeout=900,
)
response.raise_for_status()

run_id, report = None, None
for line in response.iter_lines(decode_unicode=True):
    if not line or not line.startswith("data: "):
        continue
    frame = json.loads(line[len("data: "):])
    if frame.get("step") == "Started":
        run_id = frame["run_id"]
        print("run_id:", run_id)
    elif frame.get("type") == "progress":
        print(f"[{frame.get('percent') or 0:>3}%] {frame.get('label')}")
    elif frame.get("step") == "Complete":
        report = frame
        break
    elif frame.get("step") == "Error":
        raise RuntimeError(frame.get("error"))

print(report["response"])
print("Charged:", report["usage"]["charged_usd"], "USD")
```

## Polling

If the connection drops after `Started`, the run keeps going and is charged when it finishes, so collect the report instead of starting a new one. Ask for it by `run_id`, or by the `session_id` you sent:

```
GET {{API_BASE_URL}}/api-key-agent/investigate/run/{run_id}
GET {{API_BASE_URL}}/api-key-agent/investigate/run?session_id=crc-metformin-01
```

```python
import time

while True:
    run = requests.get(f"{BASE_URL}/api-key-agent/investigate/run/{run_id}", headers=HEADERS, timeout=60).json()
    if run["status"] != "running":
        break
    print(run["progress"]["label"] if run.get("progress") else "running")
    time.sleep(20)

if run["status"] == "complete" and run.get("response"):
    print(run["response"])
else:
    print("No report:", run["status"], run.get("error"))
```

| Field | What it holds |
| --- | --- |
| `status` | `running`, `complete`, `error` or `cancelled`. |
| `progress` | While running: `phase`, `label`, `percent`. |
| `response`, `references`, `citations` | The report, once `complete`. |
| `usage` | What the run cost, once it has been charged. |

Polling is free. Only the key that started a run can read it. A finished run is kept for at least an hour, so collect it soon; a server restart can lose it sooner. A run that GLKB failed to finish comes back without a report, and you are not charged for it.

## Follow-up questions

Send a new question with the same `session_id` to ask about the same report: "What about patients without diabetes?" GLKB first decides how much work the follow-up needs, and says so in a `Choosing how to answer` message (`route`):

| `route` | What happens |
| --- | --- |
| `answer_from_prior` | The earlier reports already hold the answer. GLKB answers from them in under a minute, and the rest of the stream looks like a [Stream](/api-docs/stream) answer. |
| `incremental` | GLKB reuses the papers it already read and searches only for what is new. |
| `full` | GLKB runs a full new investigation. |

You pay what the run actually cost, whichever route it takes. Send `"force_full_research": true` to always get a full investigation.

For a quick question about a report ("Which of these studies were randomized?"), [Side chat](/api-docs/side-chat) is faster and cheaper.

## The blocking endpoint

`POST /api-key-agent/investigate` takes the same body and returns, when the report is ready:

```json
{
  "status": "complete",
  "answer": "...",
  "references": [...],
  "citations": [...],
  "kg_query_list": [...],
  "usage": {...},
  "run_id": "...",
  "session_id": "crc-metformin-01",
  "route": null,
  "clarification": null
}
```

If the report does not finish in time, you get `504`: the run is stopped and nothing is charged.

## Limits and cost

- An account can have **3** Investigate runs going at once, across all its keys. A fourth is refused with `429 too_many_investigations`.
- If GLKB finds no usable literature, the report says so and costs **$0**.
- Errors before the run starts are the same as for [Ask](/api-docs/ask#errors). A `model` GLKB does not offer for Investigate (such as `gpt-6-luna`) is a `400`.
