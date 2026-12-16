# Errors
### What each status code means, and what to do about it.

## The rule of thumb

- **`4xx`: fix the request.** Something about the key, your balance or the body is wrong. Retrying the same request fails the same way, except `409` and `429`.
- **`409` and `429`: wait, then retry.** Something is still running.
- **`5xx`: GLKB had a problem.** Retry after a short wait.

You are **never charged** for a call that ends in an error.

## The shape of an error

Most errors look like this. `error` is a fixed code your code can check; `message` is a sentence for people. Some errors add more fields, listed below.

```json
{"detail": {"error": "session_busy", "message": "This conversation's last call has not finished yet (or is still being finished after a disconnect). Try again once it has; an extra / max run can be watched at GET /api/v1/api-key-agent/run?session_id=."}}
```

Two kinds look different: a refused key (`401`, `403`) has a plain sentence as `detail`, and an invalid body (`422`) has a list of problems.

## Status codes

| Status | `error` | What happened | What to do |
| --- | --- | --- | --- |
| `400` | `effort_unavailable` | The level is switched off (Max, for now). `available` lists the levels you can use. | Use another level. |
| `400` | `model_unavailable` | GLKB does not offer that model at this level. `available` lists the models you can use. | See [Models](/api-docs/models). |
| `400`, `413`, `422` | `request_refused` | GLKB refused the request for a reason it does not show. | Check the fields against these docs. |
| `401` | | `"Not authenticated"` (no key) or `"Invalid API key"`. On the [knowledge graph search](/api-docs/knowledge-graph-search) endpoints: `"Sign in or provide a GLKB API key"`. | Check the `Authorization: Bearer <key>` header. |
| `402` | `insufficient_balance` | Your balance is $0 or less, or the rest is set aside for calls still running (then `reserved_by_running_calls` is `true`, with `reserved_usd` and `running_calls`). | Add funds on the [API page](/api-page), or wait for your running calls to finish. See [Billing and limits](/api-docs/billing-and-limits#calls-in-progress-hold-some-of-your-balance). |
| `402` | `spend_limit_reached` | This key reached its monthly spend limit. With `limit_usd`, `spent_usd` and `resets_at`. | Wait for the reset, or raise the limit (**Set limit** on the API page). |
| `403` | | `"API key is not active"`: the key is disabled or deleted. | Enable it on the API page, or use another key. |
| `404` | `run_not_found` | No Extra run with that ID for this key, or it has expired. | Check the ID. See [Collecting results](/api-docs/collecting-results). |
| `404` | `session_not_found` | Side chat: this key has no conversation with that `session_id`. | Check the ID; conversations belong to one key. |
| `404` | `side_chat_unavailable` | Side chat is switched off. | Try again later. |
| `409` | `session_busy` | The conversation's last call has not finished yet. | Wait for it, then ask again. To run questions in parallel, give each its own `session_id`. |
| `422` | | The body is not valid: a missing field, a value out of range, a field this level does not take, or an unknown field. | Each item's `msg` says what to fix. |
| `429` | `too_many_calls_in_flight` | Too many calls running at once at Low, Medium, High, Cite and Side chat. `scope` is `key` (10 on this key) or `account` (20 on all your keys). | Wait for one to finish. |
| `429` | `too_many_investigations` | Your account already has 3 Extra runs going. | Wait for one to finish. |
| `429` | `too_many_polls` | More than 120 collection requests in a minute on this key. | Wait the seconds in the `Retry-After` header. |
| `500` | `internal_error` | An unexpected error in GLKB. | Retry; if it keeps happening, tell us. |
| `502` | `agent_error`, `agent_unreachable`, `no_answer` | GLKB could not produce an answer. | Retry after a minute. |
| `503` | `busy` | GLKB is busy right now. | Retry after a minute. |
| `503` | `side_chat_unavailable` | Side chat is not available on this server yet. | Try again later. |
| `503` | (`code` is `SERVER_BUSY`) | GLKB is overloaded. | Retry after the `Retry-After` header's seconds. |
| `504` | `timeout` | The answer took too long. | Retry. For long work, use [Stream](/api-docs/stream). |

## Examples

```json
{"detail": {"error": "insufficient_balance", "message": "This account's API balance is $0.00. Top up to continue.", "balance_usd": 0.0, "currency": "USD"}}
```

```json
{"detail": {"error": "insufficient_balance", "message": "This account's API balance is $0.82, of which $1.00 is held for 1 call still running. Wait for them to finish, or top up to continue.", "balance_usd": 0.819277, "currency": "USD", "reserved_by_running_calls": true, "reserved_usd": 1.0, "running_calls": 1}}
```

```json
{"detail": {"error": "too_many_calls_in_flight", "message": "This API key already has 10 calls in progress. Wait for one to finish and try again.", "limit": 10, "scope": "key"}}
```

```json
{"detail": {"error": "effort_unavailable", "message": "Effort level 'max' is not available. Choose one of: low, medium, high, extra.", "effort": "max", "available": ["low", "medium", "high", "extra"]}}
```

```json
{"detail": [{"type": "value_error", "loc": ["body", "max_articles"], "msg": "Value error, max_articles must be between 1 and 30 at effort 'low'", "input": 31, "ctx": {"error": {}}}]}
```

## Errors inside a stream

Once a stream has started, a failure arrives as one last message in the stream rather than as a status code:

```
data: {"step": "Error", "error": "The answer took too long to arrive. Nothing was charged; please try again.", "billing": {"charged_usd": 0.0, "balance_usd": 24.88, "currency": "USD"}}
```

A stream that ends without a `Complete` message also failed. In both cases nothing is charged.

## Retrying well

Wait before you retry, and wait longer each time: 5 seconds, then 10, 20, 40. Stop after a few attempts. [Running many questions](/api-docs/running-many-questions) has a client that does this.
