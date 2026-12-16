# Choosing an endpoint
### Four ways to put a question to GLKB, and five levels of effort.

## At a glance

| Endpoint | Returns | Use it for |
| --- | --- | --- |
| [`POST /api-key-agent/ask`](/api-docs/ask) | One JSON answer or report | Scripts and batch jobs: one question in, one cited answer out |
| [`POST /api-key-agent/stream`](/api-docs/stream) | The same, with progress while it works | Interfaces where a person watches, and Extra reports |
| [`POST /api-key-agent/cite`](/api-docs/cite) | Papers that support one sentence | Finding citations for text you already wrote |
| [`POST /api-key-agent/side-chat`](/api-docs/side-chat) | A short answer about earlier answers | Quick questions about an answer or report you already have |
| [`GET /api-key-agent/run`](/api-docs/collecting-results) | An Extra report, by its ID | Collecting a report after a dropped connection |

Ask and Stream take an `effort` level. It decides how much work the answer gets, and so how long it takes and what it costs:

| `effort` | Result | Time | Typical cost |
| --- | --- | --- | --- |
| `low` | An answer from a quicker search | 10 to 25 s | about $0.01 to $0.04 |
| `medium` (default) | An answer | 25 to 45 s | about $0.02 to $0.07 |
| `high` | A longer, deeper answer | 40 s to 2 min | about $0.10 to $0.20 |
| `extra` | A research report | 6 to 12 min | about $0.10 to $0.30 |

Times and costs are typical figures on the default model; [Effort levels](/api-docs/effort-levels) says more about each level.

## Ask or Stream

Both run the same agent and return the same result. Choose by how you consume it:

- **Ask** waits and returns JSON. It is the simplest to call, retry and log. Use it for Low, Medium and High.
- **Stream** sends progress while GLKB works, and the text in pieces while it is written. Use it when a person is watching, and for Extra.

Both keep a conversation: send the `session_id` from one answer with the next question to ask a follow-up. See [Follow-up questions](/api-docs/ask#follow-up-questions).

## Which level

- **Start with `medium`.** It suits most questions.
- **Use `low`** when speed matters most: short factual questions, or a first pass over a long list.
- **Use `high`** when the answer needs several angles or a mechanism explained step by step.
- **Use `extra`** for questions where a fast answer is not enough: "What is the evidence that X causes Y, and where do studies disagree?" It reads far more of the literature and writes a report with sections. Prefer Stream for it; if the connection drops, [collect the report](/api-docs/collecting-results).

## Cite

Cite takes a sentence you wrote and returns the papers that support it, each with the passage that does. It does not write any text.

## Side chat

Side chat answers a quick question about earlier answers ("Which of these studies were in humans?") with one model call. It searches nothing new, so it answers in seconds. It can read a conversation your key had with Ask or Stream, or answers you send to it.
