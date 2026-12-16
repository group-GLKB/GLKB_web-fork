# Errors
### What each status code means, and what to do about it.

## The rule of thumb

- **`4xx`: fix the request.** Something about the key, your balance or the body is wrong. Retrying the same request will fail the same way, except `429`.
- **`429`: wait, then retry.** Too much is already running.
- **`5xx`: GLKB had a problem.** Retry after a short wait.

You are **never charged** for a call that ends in an error.

## Status codes

| Status | `detail` | What happened | What to do |
| --- | --- | --- | --- |
| `400` | a message | The `model` is not offered for this endpoint, or the request was refused for another reason the message gives. | Read the message; see [Models](/api-docs/models). |
| `401` | `"Not authenticated"` or `"Invalid API key"` | No key, or a key GLKB does not know. On the [knowledge graph search](/api-docs/knowledge-graph-search) endpoints the message is `"Sign in or provide a GLKB API key"`. | Check the `Authorization: Bearer <key>` header. |
| `402` | `{"error": "insufficient_balance", ...}` | Your API balance is $0 or less. | Add funds on the [API page](/api-page). |
| `402` | `{"error": "spend_limit_reached", ...}` | This key reached its monthly spend limit. `resets_at` says when it resets. | Wait for the reset, or raise the limit (**Set limit** on the API page). |
| `403` | `"API key is not active"` | The key is disabled or deleted. | Enable it on the API page, or use another key. |
| `404` | for example `{"error": "session_not_found", ...}` | The run, session or page does not exist for this key. | Check the ID; runs are kept for about an hour. |
| `413` | a message | The request is too large. | Send less text. |
| `422` | a list of problems | The body is not valid: a missing field, a value out of range, or a field the endpoint does not take. | Each item's `msg` says what to fix. |
| `429` | `{"error": "too_many_calls_in_flight", ...}` | This key already has 10 calls running. | Wait for one to finish. |
| `429` | `{"error": "too_many_investigations", ...}` | This account already has 3 Investigate runs going. | Wait for one to finish. |
| `500` | a message | An unexpected error in GLKB. | Retry; if it keeps happening, tell us. |
| `502` | a message | GLKB's answering service failed or was busy. | Retry after a few seconds. |
| `503` | `{"code": "SERVER_BUSY", ...}` | GLKB is overloaded right now. | Retry after the `Retry-After` header's seconds. |
| `504` | `"Request timeout"` | The answer took too long. | Retry. For long questions, use [Stream](/api-docs/stream) or [Investigate](/api-docs/investigate). |

## Examples

```json
{"detail": {"error": "insufficient_balance", "message": "This account's API balance is $0.00. Top up to continue.", "balance_usd": 0.0, "currency": "USD"}}
```

```json
{"detail": {"error": "too_many_calls_in_flight", "message": "This API key already has 10 calls in progress. Wait for one to finish and try again.", "limit": 10}}
```

```json
{"detail": [{"type": "less_than_equal", "loc": ["body", "max_articles"], "msg": "Input should be less than or equal to 30", "input": 50}]}
```

## Errors inside a stream

Once a stream has started, a failure arrives as a message in the stream rather than as a status code:

```
data: {"step": "Error", "error": "Request timeout", "billing": {"charged_usd": 0.0, "balance_usd": 24.88, "currency": "USD"}}
```

A stream that ends without a `Complete` message also failed. In both cases nothing is charged.

## Retrying well

Wait before you retry, and wait longer each time: 5 seconds, then 10, 20, 40. Stop after a few attempts. [Running many questions](/api-docs/running-many-questions) has a client that does this.
