# Prompt templates
### Write questions that come back in a shape your code can parse.

## A template is just a question

The API takes a plain `question`. When you ask about many items, write the question once with a slot, and fill it in your own code before each call:

```python
TEMPLATE = "What is the role of {item} in cancer? Cite up to 2 papers."

questions = [TEMPLATE.format(item=gene) for gene in ["TP53", "KRAS"]]
# "What is the role of TP53 in cancer? Cite up to 2 papers."
# "What is the role of KRAS in cancer? Cite up to 2 papers."
```

## Asking for structured output

Name the fields you want, say what to write when there is no evidence, and say how to lay the answer out:

```python
TEMPLATE = """For the gene {item}, answer with exactly these lines:
role: one sentence on its main biological function
disease: the disease most strongly associated with it, or "none found"
evidence: strong, moderate or weak
Cite the papers each line rests on."""
```

The answer still cites as it always does: each claim is followed by a PubMed link and a `[[cN]]` marker, and the `## Citations` block follows the answer. Cut the text at `## Citations` before you parse the lines. Take the PMIDs from `references`, which is already structured, rather than from the text.

Structured output works at Low, Medium and High. A report from Extra always has its own sections, so ask for a format only at the answer levels.

## Good habits

- **Be explicit about length and format.** "In 2 sentences", "a table with columns gene, finding, year", "one line per field".
- **Say what to write when there is nothing.** "or `none found`" gives you a value you can filter on.
- **Name the context.** "in pancreatic beta cells", "in human studies", "since 2020". The search follows the question.
- **Keep one question per call.** "What does X do, and what drugs target it, and is it a biomarker?" gets a long answer that covers each part thinly.
- **Match the level to the template.** A short, fixed-format answer rarely needs more than `low` or `medium`. Use `high` when each item needs a careful look. See [Effort levels](/api-docs/effort-levels).
- **Use `max_articles`** to bound how many papers the answer draws on (1 to 30 at Low, Medium and High; default 30).

## Calibration anchors

When you ask for a score, anchor the scale with examples the model can compare against:

```python
TEMPLATE = """Score {item} from 1 to 10 for direct evidence that it drives
pancreatic beta-cell identity.
For calibration: PDX1 = 10, NKX6-1 = 9, a gene with no beta-cell literature = 1.
Answer as "score: N", then one sentence of evidence."""
```

Without anchors, scores drift between runs and between items.

## Check before you scale

Run a new template on 5 to 10 items whose answer you already know. Read the answers and the cited papers. Adjust the wording, and only then run the whole list.
