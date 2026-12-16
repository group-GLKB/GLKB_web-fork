# Collecting results
### Get an Extra report later, by its run ID or its conversation. Free.

## When to use it

An Extra report takes minutes. Collect it here when:

- your connection dropped while you waited;
- you started the report and chose not to wait on the connection;
- an [Ask](/api-docs/ask) call at Extra timed out on your side.

GLKB finishes the report either way, and charges it once, when it is done. Collecting it costs nothing.

Only Extra and Max runs can be collected. An answer at Low, Medium or High cannot.

## Requests

By the `run_id` from the `Started` message (or from Ask's response):

```
GET {{API_BASE_URL}}/api-key-agent/run/{run_id}
```

By the `session_id` you sent. You get the conversation's latest Extra run, even if you asked quicker questions after it:

```
GET {{API_BASE_URL}}/api-key-agent/run?session_id=crc-metformin-01
```

Both take the same `Authorization: Bearer <your key>` header.

## Response

```json
{
  "run_id": "8c51ab85bb5c48cdbdf8d8d8b1edcf42",
  "session_id": "crc-metformin-01",
  "status": "complete",
  "effort": "extra",
  "answer": "## Metformin’s effect on colorectal cancer risk in type 2 diabetes remains unresolved\n\n...",
  "references": [...],
  "citations": [...],
  "direct_citations": [],
  "route": null,
  "progress": null,
  "error": null,
  "execution_time": 448.3,
  "usage": {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0, "charged_usd": null, "balance_usd": 2.655962, "currency": "USD"}
}
```

| Field | What it holds |
| --- | --- |
| `status` | `running`, `complete`, `error` (the run failed) or `cancelled` (the run was stopped). |
| `session_id` | The conversation, when you asked by `session_id`. `null` when you asked by `run_id`. |
| `progress` | While `running`: `phase`, `label` and `percent`, as in the stream's progress messages. |
| `answer`, `references`, `citations`, `direct_citations`, `route` | The result, once `complete`. The same as on [Ask](/api-docs/ask#response). |
| `error` | For `error` or `cancelled`: a sentence that says what happened. Such a run is not charged. |
| `execution_time` | How long the run took, in seconds. |
| `usage` | `null` while running. Then `balance_usd` is your balance now, and `charged_usd` is one of: the run's cost, if GLKB charged it as you collected it; `null`, if it was charged before (when it finished, or on the stream), with the token counts at `0`; `0`, if it was not charged. |

## Example: start now, collect later

This starts a report, keeps its `run_id` and closes the connection. Then it asks every 30 seconds until the report is ready. Closing the connection after `Started` is fine: the run goes on and is charged what it costs when it finishes. So when you collect it, `charged_usd` is usually `null` (already charged), and `balance_usd` shows your balance after the charge. The [API page](/api-page) shows each key's spending. If you run the example twice, the same `session_id` makes the second run a follow-up, which GLKB may answer from the first report in under a minute.

```python
import json
import os
import time

import requests

BASE_URL = "{{API_BASE_URL}}"
HEADERS = {"Authorization": f"Bearer {os.environ['GLKB_API_KEY']}"}

# 1. Start the report and keep its run_id.
run_id = None
with requests.post(
    f"{BASE_URL}/api-key-agent/stream",
    headers=HEADERS,
    json={
        "question": "Does metformin reduce colorectal cancer risk in adults with type 2 diabetes?",
        "effort": "extra",
        "session_id": "crc-metformin-01",
    },
    stream=True,
    timeout=60,
) as response:
    response.raise_for_status()
    for line in response.iter_lines(decode_unicode=True):
        if line and line.startswith("data: "):
            frame = json.loads(line[len("data: "):])
            if frame.get("step") == "Started":
                run_id = frame["run_id"]
                break
            if frame.get("step") == "Error":
                raise RuntimeError(frame["error"])
print("run_id:", run_id)

# 2. Collect it.
while True:
    response = requests.get(f"{BASE_URL}/api-key-agent/run/{run_id}", headers=HEADERS, timeout=60)
    response.raise_for_status()
    run = response.json()
    if run["status"] != "running":
        break
    print(run["progress"]["label"] if run.get("progress") else "running")
    time.sleep(30)

if run["status"] == "complete" and run["answer"]:
    print(run["answer"])
    print("Balance now:", run["usage"]["balance_usd"], "USD")
else:
    print("No report:", run["status"], run["error"])
```

## Example: by conversation

The same report, found by its `session_id`:

```bash
curl -s "{{API_BASE_URL}}/api-key-agent/run?session_id=crc-metformin-01" \
  -H "Authorization: Bearer $GLKB_API_KEY"
```

## Rules

- **Only your key.** A key can collect only the runs it started. Another key, even on the same account, gets `404`.
- **About an hour.** A run can be collected for about an hour after it started. A server restart can lose it sooner, so collect it soon.
- **At most 120 requests a minute per key.** Past that you get `429 too_many_polls`, with a `Retry-After` header that says how many seconds to wait. Asking every 10 to 30 seconds is plenty.
- **A run GLKB could not finish is not charged.** It comes back as `error`, or as `complete` with `answer: null`.

## Errors

| Status | `error` | Why |
| --- | --- | --- |
| `404` | `run_not_found` | No Extra run with that ID for this key: a wrong ID, another key's run, a run at Low, Medium or High, or a run that has expired. |
| `422` | | The `session_id` has characters that are not allowed. |
| `429` | `too_many_polls` | More than 120 requests in a minute. Wait for the `Retry-After` seconds. |
| `502`, `504` | | GLKB could not read the run just now. Try again. |
