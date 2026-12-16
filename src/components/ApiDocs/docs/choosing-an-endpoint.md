# Choosing an endpoint
### Five ways to put a question to GLKB, and when each fits.

## At a glance

| Endpoint | Returns | Time | Typical cost | Use it for |
| --- | --- | --- | --- | --- |
| [`POST /api-key-agent/ask`](/api-docs/ask) | One JSON answer | 20 to 60 s | ~$0.05 | Scripts and pipelines: one question in, one cited answer out |
| [`POST /api-key-agent/stream`](/api-docs/stream) | The same answer, streamed | 20 to 60 s | ~$0.05 | Interfaces that show progress and the answer as it is written |
| [`POST /api-key-agent/investigate/stream`](/api-docs/investigate) | A deep-research report, streamed | 7 to 13 min | ~$0.27 | Questions that need a systematic look at the literature |
| [`POST /api-key-agent/cite`](/api-docs/cite) | Papers that support one sentence | under a minute | a few cents | Finding citations for text you already wrote |
| [`POST /api-key-agent/side-chat`](/api-docs/side-chat) | A short answer about an earlier answer | seconds | a cent or two | Follow-up questions about a report or answer you already have |

Times and costs are typical figures on the default model; [Billing and limits](/api-docs/billing-and-limits) explains how calls are priced.

## Ask or Stream

Both run the same agent and return the same answer. Choose by how you consume it:

- **Ask** waits and returns JSON. It is the simplest to call, retry and log.
- **Stream** sends progress frames while the agent works and the answer in pieces while it is written. Use it when a person is watching.

Each call stands alone: neither endpoint keeps a conversation. To ask about an earlier answer, use Side chat, or put what matters into the new question.

## Investigate

Investigate is for questions where a fast answer is not enough: "What is the evidence that X causes Y, and where do studies disagree?" It reads far more of the literature than Ask, writes a report with sections (what the evidence shows, where studies disagree, how strong the evidence is, a direct answer, open questions), and checks its citations before it returns.

It takes minutes, so prefer the streaming form. If the connection drops, the run carries on and you collect the report by [polling](/api-docs/investigate#polling). Reusing a `session_id` makes the next question a follow-up to the earlier report.

## Cite

Cite takes a sentence you wrote and returns the papers that support it, each with the passage that does. It does not write any text.

## Side chat

Side chat answers a quick question about an earlier answer ("Which of these studies were in humans?") with one model call. It searches nothing new, so it answers in seconds. It can read an Investigate session your key ran, or answers you send back to it.
