# Effort levels
### One agent, five levels. Pick how much work each answer gets.

## The five levels

Every question goes to the same agent. The `effort` field in the request says how hard it should work:

| `effort` | What you get | Typical time | Typical cost |
| --- | --- | --- | --- |
| `low` | A cited answer from a quicker, shorter search. | 10 to 25 s | about $0.01 to $0.04 |
| `medium` | A cited answer from a full search. **The default.** | 25 to 45 s | about $0.02 to $0.07 |
| `high` | A longer answer. GLKB searches from several angles, reads the key papers in full and weighs studies that disagree. | 40 s to 2 min | about $0.10 to $0.20 |
| `extra` | A research report with sections. GLKB screens hundreds of papers, reads the best ones and checks every citation before it returns. | 6 to 12 min | about $0.10 to $0.30 |
| `max` | A deeper report than `extra`. **Not available yet.** | | |

Times and costs are typical figures on the default model, GPT-6.1 Terra. Your questions will vary, and every response says what it really cost (see [Billing and limits](/api-docs/billing-and-limits)).

Leave `effort` out to get `medium`. Write the level in lower case: `"Low"` is refused with `422`.

## Answers and reports

The levels give two kinds of result.

**Low, Medium and High give an answer**: a few paragraphs in Markdown. Each claim is followed by a link to its PubMed paper and a marker such as `[[c1]]`. A `## Citations` block at the end quotes the sentence behind each marker.

**Extra and Max give a report** with these parts:

- a heading that answers the question, and a short summary;
- what the evidence shows;
- where studies disagree (when they do);
- how strong the evidence is;
- open questions.

A report cites differently: the supporting quote sits in the link's title, as in `[39790228](https://pubmed.ncbi.nlm.nih.gov/39790228 "metformin users had lower incidence of ... colorectal cancer")`. There is no `## Citations` block. [Ask](/api-docs/ask#citations) shows both forms and the fields that carry them.

The GLKB website calls Extra and Max "Investigate". Some error messages use that word too.

## Which endpoint fits

| Level | Best endpoint | Why |
| --- | --- | --- |
| `low`, `medium`, `high` | [Ask](/api-docs/ask) | One JSON answer, easy to call, retry and log. Use [Stream](/api-docs/stream) when a person is watching. |
| `extra`, `max` | [Stream](/api-docs/stream) | You see progress during the long wait. If the connection drops, the report is still finished and you can [collect it](/api-docs/collecting-results). |

Ask works at Extra too. It sends nothing until the report is ready, so set a long timeout (30 minutes) and send a `session_id`, so you can [collect the report](/api-docs/collecting-results) if the connection drops.

## Examples

A quick answer:

```bash
curl -s -X POST "{{API_BASE_URL}}/api-key-agent/ask" \
  -H "Authorization: Bearer $GLKB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"question": "What does the gene PCSK9 do?", "effort": "low"}'
```

A research report, from Ask:

```bash
curl -s -X POST "{{API_BASE_URL}}/api-key-agent/ask" \
  --max-time 1800 \
  -H "Authorization: Bearer $GLKB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"question": "Do SGLT2 inhibitors slow kidney function decline in people without diabetes?", "effort": "extra", "session_id": "sglt2-kidney-01"}'
```

## What each level takes

The request body is the same at every level, with a few differences:

| Field | Low, Medium, High | Extra, Max |
| --- | --- | --- |
| `max_articles` | 1 to 30, default 30. How many papers to retrieve. | 1 to 100, default 20. Only limits the papers listed in `references`. |
| `filters`, `ranking_mode` | Yes | No (`422`). Say what you want in the question instead, such as "in randomized trials since 2020". |
| `force_full_research` | No (`422`) | Extra only. See [Follow-up questions](/api-docs/ask#follow-up-questions). |

A field that a level would ignore is refused with `422`, and the message says why.

## One conversation, any level

Send the same `session_id` to ask a follow-up. You can change the level on every question. For example, ask a quick question at Low, then ask for a full report at Extra in the same conversation, and the report can build on what came before. See [Follow-up questions](/api-docs/ask#follow-up-questions).

## Max

Max is switched off for now. A request with `"effort": "max"` is refused with `400 effort_unavailable` before anything is charged. The response lists the levels you can use:

```json
{"detail": {"error": "effort_unavailable", "message": "Effort level 'max' is not available. Choose one of: low, medium, high, extra.", "effort": "max", "available": ["low", "medium", "high", "extra"]}}
```
