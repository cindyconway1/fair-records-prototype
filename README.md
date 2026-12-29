## Evaluation methodology

The evaluation contains 27 synthetic cases covering eight visitation-reporting situations. AI assisted in drafting fictional emails, messages, transportation records, and reports, and it drafted most of the reference answers. I manually reviewed every case and reviewed and corrected each AI-drafted reference answer before evaluating the application. The model being evaluated receives the case documents but never the reference answer.

Twenty-one cases are used during development: the original 18, plus three added after the first evaluation run to cover material conflicts. Six were reserved for final evaluation to reduce the risk of optimizing the application around known tests.

The six held-out cases are stored outside this repository. Because I used Claude Code during development, I configured deny rules and sandbox restrictions so the agent could not read them, which keeps the held-out set from leaking into prompt and code iteration. A sanitized copy of that configuration is in [`docs/claude-settings.example.json`](docs/claude-settings.example.json). The committed development cases contain only the draft statement and source records; reference answers are kept out of the case files so they can be used only at scoring time.

Each case may be run several times to measure whether the model reaches consistent conclusions. Whenever development reveals a new failure mode, I can add a regression test that preserves it.

## Strengths

- No real family information is used.
- Every expected result is human-reviewed.
- Paired cases test whether small evidence changes produce appropriate conclusions.
- Tests are repeatable and inexpensive to run.
- A reserved test set provides a more credible final evaluation.

## Limitations

- The dataset is small and synthetic.
- I am the only answer-key reviewer.
- AI drafted most reference answers. Human review reduces, but does not remove, the risk that the answers carry the AI's assumptions or that my corrections were anchored to its drafts.
- AI-generated documents may lack the irregularity of actual agency records.
- The evaluation demonstrates prototype behavior, not production readiness.
- Deployment would require review by visitation professionals and testing with properly governed organizational data.

## Use of AI in evaluation development

AI assisted in drafting the fictional source documents used as test inputs, and it drafted most of the reference answers. I reviewed the completed case bundles and manually reviewed and corrected the AI-drafted answers before running the application against it. The answer key records what the evidence supports, including cases where the appropriate result is uncertain or requires human review.

Because AI helped write both the inputs and most of the expected answers, this process does not fully avoid circular validation, where AI generates the inputs, decides the correct answer, and then grades itself on that answer. The safeguards are that every answer key is human-reviewed and corrected, the model being evaluated never receives the reference answers, and six cases are held out from development. Independent review of the answer keys by a visitation professional is still needed before results are treated as more than prototype evidence.

## Scope limitation
This prototype intentionally isolates evidence assessment from document ingestion. Source documents are represented as synthetic records in a normalized JSON format, while retaining realistic ambiguity, conflicting information and unstructured text. This enables focused evaluation of reasoning accuracy, citation quality and human review safeguards. A production implementation would require a separately validated document ingestion pipeline.