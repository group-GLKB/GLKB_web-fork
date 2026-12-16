# Models
### Which language models can write your answers, and how to pick one.

## The models

| Model ID | Name | Good for | Cost |
| --- | --- | --- | --- |
| `gpt-6.1-terra` | GPT-6.1 Terra | Balanced speed and depth. **The default.** | See [Effort levels](/api-docs/effort-levels) |
| `gpt-6.1-sol` | GPT-6.1 Sol | The most capable. | About twice Terra |
| `gpt-6-luna` | GPT-6 Luna | The fastest and cheapest. | About a tenth of Terra for answers, about half for reports |

Every model works at every [effort level](/api-docs/effort-levels). To pick one, send its ID as `model` in the request body. Leave `model` out to get the default. IDs are not case-sensitive.

```json
{"question": "What is the role of TP53 in apoptosis?", "effort": "low", "model": "gpt-6-luna"}
```

At Extra, `model` chooses the model that writes and checks the report; some search and screening steps use their own models. [Side chat](/api-docs/side-chat) takes a `model` too. [Cite](/api-docs/cite) always uses GLKB's own choice and takes no `model`.

## Listing the models

The current list is always available, with no key needed:

```
GET {{API_BASE_URL}}/new-llm-agent/models
```

```json
{
  "models": [
    {"id": "gpt-6.1-sol", "label": "GPT-6.1 Sol", "short_label": "6.1 Sol", "description": "Most capable", "pipelines": ["chat", "deep_research"]},
    {"id": "gpt-6.1-terra", "label": "GPT-6.1 Terra", "short_label": "6.1 Terra", "description": "Balanced speed and depth", "pipelines": ["chat", "deep_research"]},
    {"id": "gpt-6-luna", "label": "GPT-6 Luna", "short_label": "6 Luna", "description": "Fastest and cheapest", "pipelines": ["chat", "deep_research"]}
  ],
  "default_model": "gpt-6.1-terra",
  "default_model_by_pipeline": {"chat": "gpt-6.1-terra", "deep_research": "gpt-6.1-terra"},
  "efforts": [
    {"id": "low", "label": "Low", "pipeline": "chat", "description": "Fast, straightforward answers", "default": false},
    {"id": "medium", "label": "Medium", "pipeline": "chat", "description": "Balanced speed and depth", "default": true},
    "..."
  ],
  "default_effort_by_pipeline": {"chat": "medium", "deep_research": "extra"}
}
```

`pipelines` says where a model can be used: `chat` means Low, Medium, High and Side chat; `deep_research` means Extra and Max. The `efforts` list is the same five levels as on [Effort levels](/api-docs/effort-levels); Max appears there even while it is switched off for the API.

## Errors

| Status | Why |
| --- | --- |
| `422` | The `model` value cannot be a model ID (for example, it has spaces or is over 64 characters). |
| `400` `model_unavailable` | GLKB does not offer that model at this level, for example a retired model. The response lists the models you can use. Nothing is charged. |

```json
{"detail": {"error": "model_unavailable", "message": "Model 'gpt-4o' is not available for chat (effort low, medium or high). Available there: gpt-6.1-sol, gpt-6.1-terra, gpt-6-luna (GET /api/v1/new-llm-agent/models).", "model": "gpt-4o", "available": ["gpt-6.1-sol", "gpt-6.1-terra", "gpt-6-luna"]}}
```
