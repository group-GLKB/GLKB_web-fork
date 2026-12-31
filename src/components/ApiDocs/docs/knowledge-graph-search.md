# Knowledge graph search
### Look up entities, papers and relationships in GLKB directly. No model writes anything, and these calls are free.

## When to use these

[Ask](/api-docs/ask) and the other agent endpoints write answers. The endpoints on this page do not: they return GLKB's own records. Use them to check an identifier, find papers by keyword, or see how two entities are connected, without paying for an answer.

They take the same `Authorization: Bearer <your key>` header. Each is a `GET` with query parameters, under `{{API_BASE_URL}}`.

## Find an entity by name

```
GET /search/entity-name-search?name=TP53&type=Gene&max_results=5
```

| Parameter | What it does |
| --- | --- |
| `name` | The name to look up. Required. |
| `type` | `Gene`, `Disease`, `Chemical`, `Variant`, `MeSH`, `Vocabulary` (any term, the default) or `All`. |
| `max_results` | How many matches to return. Default 10. |

Each match has its GLKB ID (for example `hgnc:11998`), which the other endpoints take.

## One entity's details

```
GET /search/entity-detail?entity_id=hgnc:11998
```

Returns the entity's properties: name, type, description, synonyms and how many articles mention it.

## Search papers by keyword

```
GET /search/lexical-search?query=SGLT2%20inhibitors%20heart%20failure&limit=10
```

A full-text search over titles and abstracts. `limit` is 1 to 200 (default 10).

## Search papers by meaning

```
GET /search/semantic-search?query=drugs%20that%20protect%20the%20kidney%20in%20diabetes&level=abstract&limit=10
```

By default, `level=abstract` ranks papers by how closely their abstracts match the meaning of your query. `query` is at most 1,000 characters. `limit` is 1 to 50.

To find individual sentences, set `level=sentence`.

```
GET /search/semantic-search?query=BRCA1%20DNA%20repair&level=sentence&limit=5
```

GLKB first finds relevant papers, then ranks a sample of their sentences by semantic similarity to your query. Each result contains the original sentence ID (`s.id`) and text (`s.text`). The search covers the shortlisted papers only.

A successful search with no matches returns `200` and `[]`. If the search service fails, the API returns `500` with an error message in `detail`.

## How two entities are connected

```
GET /search/semantic-relation-detail?source_id=hgnc:11998&target_id=mondo:0007903
```

The relationships GLKB holds between two entities, a short summary, and the articles and sentences that report them.

## Limits

Two of these endpoints do expensive work, so each account may call them a limited number of times per hour, counting all its keys together:

| Endpoint | Per hour |
| --- | --- |
| `semantic-search` | 120 |
| `semantic-relation-detail` | 60 |

Past the limit you get `429` `{"detail": "Too many requests; try again later"}`.

On these endpoints, a missing, wrong, disabled or deleted key all get the same answer: `401` `{"detail": "Sign in or provide a GLKB API key"}`. You never get `403` here.
