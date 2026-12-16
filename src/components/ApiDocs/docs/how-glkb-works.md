# How GLKB answers
### Retrieval first, then an answer that cites what was retrieved.

## The knowledge base

GLKB is built from PubMed: 41.2M+ papers, with 3.71M+ biomedical terms (genes, diseases, chemicals, variants and more) and 14.6M+ relationships between them, each linked to the papers that report it. Searches also reach PubMed directly, so recently published papers can be found too.

## What happens on a question

One agent answers every question. The [effort level](/api-docs/effort-levels) you choose decides how much work it does.

At **Low, Medium and High**, the agent:

1. **Searches.** It looks the question's entities up in the knowledge graph and searches the literature for relevant papers. Low searches briefly; High searches from several angles.
2. **Reads.** It reads the abstracts of the papers it found. High also reads the full text of the papers the answer rests on.
3. **Answers.** It writes an answer in which each claim cites the paper it rests on, and quotes the sentence from that paper that supports it.

At **Extra**, it does a research project instead. It plans the search, runs several searches at once, screens hundreds of candidate papers, reads the best ones (in full where it can), sorts the evidence into claims and writes a report with sections. Then it checks every cited claim against its source before it returns.

## Citations

Every citation is a PubMed ID that the agent actually retrieved for this question, written as a link in the answer:

```
TP53 transactivates PUMA and NOXA [12345678](https://pubmed.ncbi.nlm.nih.gov/12345678/)[[c1]].

## Citations
[[c1]]: "p53 induces apoptosis through the transcriptional activation of PUMA and NOXA."
```

A report from Extra puts each quote in its link instead (see [Citations](/api-docs/ask#citations)).

The `references` list in the response describes each cited paper. Where possible, each entry carries the passage from its abstract or full text that the answer drew on (`evidence`).

## Conversations

Every answer belongs to a conversation, named by its `session_id`. Send the same `session_id` with your next question and GLKB answers it with the earlier questions and answers in mind. See [Follow-up questions](/api-docs/ask#follow-up-questions).

## What to expect

- **Answers are written by a language model.** Two runs of the same question can word their answers differently and cite a different set of papers. Keep the response, or at least its PMIDs, if you need to show later where a result came from.
- **Absence of a citation is not evidence of absence.** If GLKB finds nothing on a question, it says so instead of answering from general knowledge, and you are not charged. That means GLKB found nothing; it does not mean nothing has been published.
- **Ask for the shape you need.** The answer follows the instructions in your question: the number of sentences, named fields, a table. See [Prompt templates](/api-docs/prompt-templates).
