# Models
### Which language models can write your answers, and how to pick one.

## The models

| Model ID | Name | Good for | Ask / Stream | Investigate |
| --- | --- | --- | --- | --- |
| `gpt-6.1-terra` | GPT-6.1 Terra | Balanced speed and depth. **The default.** | yes | yes |
| `gpt-6.1-sol` | GPT-6.1 Sol | The most capable; about twice Terra's cost. | yes | yes |
| `gpt-6-luna` | GPT-6 Luna | The fastest and cheapest; about a tenth of Terra's cost. | yes | no |

To pick one, send its ID as `model` in the request body. Leave `model` out to get the default. IDs are not case-sensitive.

```json
{"question": "What is the role of TP53 in apoptosis?", "model": "gpt-6-luna"}
```

On Investigate, `model` chooses the model that writes and checks the report; the searching and screening steps keep their own models.

[Cite](/api-docs/cite) always uses GLKB's own choice and takes no `model`.

## Listing the models

The current list is always available, with no key needed:

```
GET {{API_BASE_URL}}/new-llm-agent/models
```

```json
{
  "models": [
    {"id": "gpt-6.1-sol", "label": "GPT-6.1 Sol", "description": "Most capable", "pipelines": ["chat", "deep_research"]},
    {"id": "gpt-6.1-terra", "label": "GPT-6.1 Terra", "description": "Balanced speed and depth", "pipelines": ["chat", "deep_research"]},
    {"id": "gpt-6-luna", "label": "GPT-6 Luna", "description": "Fastest and cheapest", "pipelines": ["chat", "deep_research"]}
  ],
  "default_model": "gpt-6.1-terra",
  "default_model_by_pipeline": {"chat": "gpt-6.1-terra", "deep_research": "gpt-6.1-terra"}
}
```

`chat` means Ask, Stream and Side chat; `deep_research` means Investigate. The example is shortened. The real response also gives each model a `short_label`, and it has `efforts` and `default_effort_by_pipeline`. Those effort settings are for the GLKB website only; the API does not take them.

The list is shared with the GLKB website, which offers GPT-6 Luna for Investigate. Through the API, Luna is not available for Investigate (see the table above).

## Errors

| Status | Why |
| --- | --- |
| `422` | The `model` value is not a valid model ID (for example, it has spaces). |
| `400` | GLKB does not offer that model for this endpoint, for example `gpt-6-luna` on Investigate, or a website tier name such as `advanced`. |

A model ID that looks right but is not offered (for example a retired one) is refused before anything is charged. On Ask it comes back as a `502` whose message lists the models that are offered; on Stream, as an `Error` message.
