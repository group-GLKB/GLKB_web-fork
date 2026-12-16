# Billing and limits
### Calls are paid from your dollar balance, at cost. Nothing is charged for a failed call.

## How a call is priced

Each call is charged what it cost GLKB to run: the language-model tokens it used, priced by the model that used them. There is no per-call fee and no markup. So the price of a call depends on the [effort level](/api-docs/effort-levels), the [model](/api-docs/models) and how much literature the question needs.

Typical costs on the default model, GPT-6.1 Terra:

| Call | Typical cost | Typical time |
| --- | --- | --- |
| [Ask](/api-docs/ask) or [Stream](/api-docs/stream) at `low` | about $0.01 to $0.04 | 10 to 25 s |
| at `medium` (the default) | about $0.02 to $0.07 | 25 to 45 s |
| at `high` | about $0.10 to $0.20 | 40 s to 2 min |
| at `extra` | about $0.10 to $0.30 | 6 to 12 min |
| [Cite](/api-docs/cite) | about $0.08 to $0.13 | 15 to 30 s |
| [Side chat](/api-docs/side-chat) | under $0.01 | a few seconds |
| [Collecting results](/api-docs/collecting-results) | free | |

These figures were measured on test questions. Your questions will vary, so read the real figure from each response's `usage`.

## When you are charged

You are charged once, when the answer is delivered. Nothing is charged when:

- the request is refused (any `4xx`), or GLKB fails (`5xx`, a timeout, a lost connection);
- a stream ends with `Error`, or without its `Complete` message;
- GLKB finds no usable literature and says so. That answer still comes back with `200`, with `charged_usd: 0`.

Three cases need care:

- **Closing the connection after `Started`.** GLKB keeps working, finishes the answer or report, and charges what it really cost. If the run fails, nothing is charged. A report from Extra can then be [collected](/api-docs/collecting-results); an answer from Low, Medium or High cannot. Closing before `Started` usually costs nothing. (In the short moment just before `Started`, GLKB may already have begun; then the call is charged a flat $0.05.)
- **Follow-up questions** are charged what they cost, like any other call. At Extra a follow-up that can be answered from the earlier reports costs much less than a new report.
- **A cost GLKB cannot measure.** In the rare case that a finished call reports no cost, it is charged a flat $0.05.

## The usage object

Every successful response carries a `usage` object (on a stream, in the `Complete` message):

```json
{
  "prompt_tokens": 114702,
  "completion_tokens": 1124,
  "total_tokens": 115826,
  "charged_usd": 0.024069,
  "balance_usd": 24.975931,
  "currency": "USD"
}
```

| Field | Meaning |
| --- | --- |
| `prompt_tokens`, `completion_tokens`, `total_tokens` | Tokens the call used, across every model call it made. `prompt_tokens` includes cached tokens. |
| `charged_usd` | What this call cost you. `0` for a no-evidence answer. `null` when the call was charged earlier, for example when you collect a report that the stream already delivered. |
| `balance_usd` | Your balance after this charge. |

## Your balance

Add funds from the [API page](/api-page). An API key spends only dollars; it never uses the credits the GLKB website runs on. Every key of an account spends the same balance.

## Calls in progress hold some of your balance

While a call runs, GLKB sets aside part of your balance for it, because its cost is not known until it ends:

| Call | Set aside while it runs |
| --- | --- |
| Low, Medium, High, Cite, Side chat | $0.25 |
| Extra | $1.00 |

A new call is accepted only if your balance, minus what is set aside for the calls already running, is above zero. The amount set aside is not a charge: when the call ends, you pay its real cost and the rest is free again.

For example, with $1.20 in your balance and one Extra report running, $0.20 is free, so a new answer is accepted. With $0.90 and one Extra report running, a new call is refused with `402 insufficient_balance` and `reserved_by_running_calls: true`. Wait for the report to finish, or add funds.

The last call can take your balance slightly below zero. The next one is then refused until you add funds.

## Limits

| Limit | Value | When reached |
| --- | --- | --- |
| Calls in progress at Low, Medium, High, Cite and Side chat, per key | 10 | `429 too_many_calls_in_flight`, `scope: "key"` |
| The same, per account (all keys together) | 20 | `429 too_many_calls_in_flight`, `scope: "account"` |
| Extra reports in progress, per account | 3 | `429 too_many_investigations` |
| Calls in progress in one conversation (`session_id`) | 1 | `409 session_busy` |
| Requests to collect a result, per key | 120 a minute | `429 too_many_polls` |
| Length of `question` | 20,000 characters | `422` |
| Monthly spend, per key | none, unless you set one | `402 spend_limit_reached` |

A call counts as in progress from the moment GLKB accepts it until it is charged, including the time GLKB spends finishing a call whose connection you closed. When you hit a limit, wait for a call to finish and try again. [Running many questions](/api-docs/running-many-questions) shows a client that stays under the limits.

When GLKB is busy for everyone, a stream may first send progress messages with phase `queued`. If the wait is too long you get an error and are not charged; try again after about a minute.

[[[glkb-info]]]Monthly spend limits
To set one, open a key's menu on the [API page](/api-page) and choose **Set limit**. The key then stops once its spending this calendar month (UTC) reaches that amount. The limit is checked when a call starts, so calls already running can take the month slightly past it. The month starts again at 00:00 UTC on the 1st.
[[[/glkb-info]]]
