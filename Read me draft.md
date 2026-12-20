# README Draft

## Evaluation methodology

The evaluation contains 24 synthetic cases covering eight visitation-reporting situations. AI assisted in drafting fictional emails, messages, transportation records, and reports. I manually reviewed every case and independently authored the reference answer before evaluating the application. The model receives the case documents but never the reference answer.

Eighteen cases were used during development. Six were reserved for final evaluation to reduce the risk of optimizing the application around known tests.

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
- AI-generated documents may lack the irregularity of actual agency records.
- The evaluation demonstrates prototype behavior, not production readiness.
- Deployment would require review by visitation professionals and testing with properly governed organizational data.

## Use of AI in evaluation development

AI may generate the fictional source documents used as test inputs. I create the answer key myself after reviewing the completed case bundle and before running the application against it. The answer key records what the evidence supports, including cases where the appropriate result is uncertain or requires human review.

This separation reduces circular validation, where AI generates the inputs, decides the correct answer, and then grades itself on that answer.

