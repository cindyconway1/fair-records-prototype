# Fair Records

An AI-assisted evidence review tool that checks statements in supervised family visitation reports against their underlying source records, helping professionals identify potential inaccuracies before they affect decisions about families.

**[Explore the interactive demo](https://cindyconway1.github.io/fair-records-prototype/)**

The demo uses synthetic cases and recorded Claude API responses. No installation or API key is required.

## What Inspired This Prototype

Having previously worked in supervised visitation with families involved in Child Protective Services, I wanted to explore how AI could contribute to fairer and more accurate documentation.

Visitation records can influence decisions about family reunification. A missed visit may be interpreted as evidence of parental noncompliance, even when circumstances were outside the parent's control.

Information about a single visit may be scattered across scheduling logs, attendance records, emails, text messages, transportation reports, and visitation agreements. Reconciling these sources is a repetitive, time-consuming, and error-prone process.

Fair Records explores whether AI can assist with this work while preserving professional judgment and human oversight.

## How It Works

Consider the following statement in a draft visitation report:

> The parent failed to attend the scheduled visit without notifying the agency.

An attendance log might confirm the absence, while a text message shows that the parent notified the agency before the scheduled visit.

Fair Records evaluates the complete body of evidence, identifying both supporting and contradicting records.

The application processes each case in five steps:

1. **Prepare the input.** Validate the case and submit the draft statement and source records to Claude.
2. **Assess the evidence.** Claude classifies the statement as supported, contradicted, or inconclusive. It cites relevant records, identifies material conflicts, and explains its reasoning.
3. **Validate the response.** TypeScript enforces the response structure and verifies that cited records exist.
4. **Determine review requirements.** Application rules determine whether human intervention is required.
5. **Record the assessment.** Capture the results, model configuration, prompt version, execution time, and token consumption for subsequent evaluation.

A central architectural decision was to reserve contextual interpretation for AI and use deterministic code wherever rules could be applied reliably.

**Technology stack:** TypeScript, Node.js, Anthropic SDK, Zod, Vitest, Vue 3, Vite, GitHub Actions, and GitHub Pages.

## Security and Human Oversight

- All case records are synthetic. No real family information is transmitted to the API.
- API credentials are supplied through an environment variable and are never exposed to the browser.
- Only the draft statement and source records are included in the case data sent to Claude.
- Source documents are explicitly treated as untrusted data to mitigate prompt injection.
- Invalid responses, citation validation failures, and API failures require human intervention.

Human review is also required when a statement is contradicted or inconclusive, evidence conflicts, or Claude identifies unanswered questions that could materially change the conclusion.

The application does not assign parental fault, assess parental fitness, or make recommendations regarding custody or reunification.

## Evaluation Methodology

I developed an automated evaluation harness that compares application results against human-reviewed answer keys. Scoring is performed programmatically, without using another AI model as a judge.

The dataset contains 27 synthetic cases covering eight visitation scenarios. AI assisted in generating the cases and drafting reference answers. I manually reviewed every case and corrected the answer keys where necessary.

- **21 development cases** were used to evaluate and refine the application.
- **6 held-out cases** were reserved for final evaluation.
- **Repeated runs** measured consistency across identical inputs.

Answer keys were excluded from model requests. The final prompt and acceptance criteria were committed before the held-out evaluation began.

## Evaluation Findings and Iterative Refinement

| Evaluation stage | Findings | Decisions |
|---|---|---|
| Initial baseline — V1 | All 18 claims were classified correctly, but citation discrepancies exposed answer-key errors and gaps in the prompt. | Corrected nine answer keys, refined citation and conflict rules in the prompt, and added three cases containing material conflicts. |
| Prompt comparison — V1 vs. V2 | Both prompts classified 20/21 claims correctly. V2 improved conflict detection and human review decisions, reducing missed citations from eight to two per run. | Selected V2 for final evaluation. |
| Repeatability testing | All 21 cases received identical classifications across five runs, including one consistently incorrect classification. | Identified ambiguous family identity as an unresolved failure mode. |
| Citation analysis | Investigated 28 distinct additional citations involving agreements, unclear identity, and ambiguous evidence. | Identified further answer-key omissions and opportunities for prompt refinement. |

### Final Evaluation Results

The prototype met all four predefined acceptance criteria across three runs of the six held-out cases.

| Acceptance criterion | Target | Result |
|---|---|---|
| Correct classifications | At least 5/6 per run | 6/6 in every run |
| False confirmations | Zero | Zero |
| Missed human reviews | Zero | Zero |
| Classification consistency | 100% | 100% |

One additional citation appeared in all three runs. Manual investigation identified an omission in the answer key. The original scores were preserved.

The most important finding was that repeatability does not establish correctness. During development, both prompts consistently misclassified the same statement. The application's independent review rules nevertheless flagged that case for human intervention every time.

[Read the full evaluation log, including experimental decisions, costs, and unresolved findings.](docs/evaluation-log.md)

## Prototype Limitations

- **Dataset size and realism.** Six held-out synthetic cases cannot establish real-world accuracy.
- **Reference answer quality.** AI-assisted drafting and a single human reviewer introduce potential bias.
- **Document ingestion.** Source records are represented as JSON. Extracting information from original PDFs, emails, and other documents has not been evaluated.
- **Production security.** Additional privacy controls, access restrictions, and adversarial testing would be required before processing sensitive family information.

## Next Steps

- Refine the prompt to verify which family each record concerns before attributing evidence.
- Expand the evaluation dataset with additional conflicting, ambiguous, and adversarial examples, independently reviewed by visitation professionals.
- Validate document ingestion and security safeguards before piloting with appropriately governed organizational data.