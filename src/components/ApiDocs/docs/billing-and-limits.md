# Billing and limits
### Calls are paid from your dollar balance, at cost. Nothing is charged for a failed call.

## How a call is priced

Each call is charged what it cost GLKB to run: the language-model tokens the answer used, priced by the model that answered. There is no per-call fee and no markup. The price of one call therefore depends on the endpoint, the model and how much literature the question needs.

Typical costs on the default model, GPT-6.1 Terra:

| Call | Typical cost | Typical time |
| --- | --- | --- |
| [Ask](/api-docs/ask) or [Stream](/api-docs/stream) | about $0.05 (most between $0.02 and $0.16) | 20 to 60 s |
| [Investigate](/api-docs/investigate) | about $0.27 (most between $0.20 and $0.35) | 7 to 13 min |
| [Cite](/api-docs/cite) | about $0.07 to $0.27 | under a minute |
| [Side chat](/api-docs/side-chat) | a cent or two | a few seconds |

GPT-6 Luna costs roughly a tenth of Terra on Ask, and GPT-6.1 Sol roughly twice. See [Models](/api-docs/models). These figures were measured on GLKB's own test questions. Your questions will vary, so read the real figure from each response's `usage`.

## When you are charged

You are charged once, when the answer is delivered. Nothing is charged when:

- the request is refused (any `4xx`), or GLKB fails (`5xx`, a timeout, a lost connection);
- a stream ends without its `Complete` frame;
- GLKB finds no usable literature and says so. That answer still comes back with `200`, with `charged_usd: 0`.

Two cases need care:

- **Hanging up on a stream.** If you close an Ask stream after GLKB has started on it, the call is charged a flat $0.05. If you close an Investigate stream, the report is still finished and charged at its real cost; you can collect it by [polling](/api-docs/investigate#polling).
- **Follow-up questions in an Investigate session** are charged what they cost, like any other call, whatever route GLKB takes to answer them.

## The usage object

Every successful response carries a `usage` object (on a stream, in the `Complete` frame):

```json
{
  "prompt_tokens": 18450,
  "completion_tokens": 1210,
  "total_tokens": 19660,
  "charged_usd": 0.048213,
  "balance_usd": 24.951787,
  "currency": "USD"
}
```

| Field | Meaning |
| --- | --- |
| `prompt_tokens`, `completion_tokens`, `total_tokens` | Tokens the call used, across every model call it made. `prompt_tokens` includes cached tokens. |
| `charged_usd` | What this call cost you. `0` for a no-evidence answer. `null` when the call was already charged earlier, for example when a poll collected the result first. |
| `balance_usd` | Your balance after this charge. |

## Your balance

Add funds from the [API page](/api-page). An API key can only spend dollars; it never uses the credits the GLKB website runs on.

GLKB accepts a call as long as your balance is above zero, so the last call can take it slightly below zero. The next call is then refused with `402 insufficient_balance` until you add funds.

## Limits

| Limit | Value | When reached |
| --- | --- | --- |
| Ask, Stream, Cite and Side chat calls in progress, per key | 10 | `429 too_many_calls_in_flight` |
| Investigate runs in progress, per account (all keys together) | 3 | `429 too_many_investigations` |
| Monthly spend, per key | none, unless you set one | `402 spend_limit_reached` |

These limits count a call from the moment GLKB accepts it until it finishes. When you hit one, wait for a call to finish and try again; [Running many questions](/api-docs/running-many-questions) shows a client that stays under them.

When GLKB is busy for everyone, a stream may first send `Waiting in queue` frames. If the wait is too long you get an error and are not charged; try again after about 30 seconds.

[[[glkb-info]]]Monthly spend limits
To set one, open a key's menu on the [API page](/api-page) and choose **Set limit**. The key then stops once its spending this calendar month (UTC) reaches that amount. The limit is checked when a call starts, so calls already running can take the month slightly past it. The month starts again at 00:00 UTC on the 1st.
[[[/glkb-info]]]
