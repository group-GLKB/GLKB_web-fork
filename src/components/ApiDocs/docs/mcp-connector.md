# Use GLKB in Claude or ChatGPT
### Connect GLKB to an AI assistant through the Model Context Protocol.

## What the connector is

GLKB runs a public [MCP](https://modelcontextprotocol.io) server. Add it to an assistant that supports remote MCP servers (custom connectors), and the assistant can search the literature and the knowledge graph itself while it answers you.

```
{{MCP_URL}}
```

The connector needs no API key and is separate from the HTTP API. Its search and reading tools are free.

## Adding it

In Claude (claude.ai or the desktop app), open **Settings → Connectors**, choose **Add custom connector**, name it GLKB and paste the URL above. Other clients that support remote MCP servers take the same URL. (Technical detail: the server uses MCP's Streamable HTTP transport.)

## Tools

| Tool | What it does | Sign-in |
| --- | --- | --- |
| `search_literature` | Searches the literature GLKB indexes, plus a live PubMed search for the newest papers. Sort by relevance, most recent or most cited, optionally within a range of years. | No |
| `get_entity` | Looks up a gene, disease, chemical, variant or other term by name or ID: its GLKB ID, type, description, synonyms and equivalent IDs in other ontologies. | No |
| `get_relationship` | Reports what links two entities: curated relationships from biomedical databases, how many papers mention both, example sentences from those papers, and two-step paths when there is no direct link. | No |
| `find_evidence` | Runs several searches at once (keywords, meaning, the knowledge graph, papers similar to or citing ones you name) and returns a ranked list of candidate papers, a page at a time. | No |
| `read_papers` | Returns abstracts, and passages from the open-access full text that match a focus you give, for up to 10 papers. | No |
| `start_investigation` | Starts an Investigate report on your GLKB account. | Yes |
| `get_investigation` | Reads that report's progress, then the report. | Yes |

All tools only read. None of them changes anything in GLKB.

## Investigate through the connector

`start_investigation` and `get_investigation` run a full Investigate report, as on the GLKB website, under your own account. The first time the assistant calls one, it asks you to sign in to GLKB and approve the connection.

- A report costs your account **30 credits**, the website's price for a default Investigate. It does not use your API balance.
- The report appears in your GLKB history like any other.
- At most 2 reports can run at once per account, and 20 per 24 hours.
- To disconnect an assistant, remove it under **Connected apps** in your GLKB account.

## Limits

The free tools are shared by everyone who uses the connector, so they are rate limited per client:

| Limit | Value |
| --- | --- |
| Tool calls per minute, per client address | 120 |
| `find_evidence` and `read_papers` calls per minute, per client address | 30 |

A call past a limit returns an error that says how long to wait; the assistant can try again after that.
