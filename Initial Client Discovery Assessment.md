# Initial Client Discovery Assessment

## Purpose

This working assessment captures my preliminary understanding of the problem after an initial client conversation. It identifies a possible use case, proposes measurable outcomes, surfaces known constraints and risks, and records the questions that would need to be answered before recommending a pilot. These conclusions are provisional and should be refined with visitation staff, supervisors, privacy and security stakeholders, and people with lived experience of the visitation process.

## Preliminary problem statement

Information about supervised family visits may be scattered across schedules, emails, text messages, transportation records, and provider reports. When these sources conflict or important context is missed, a cancelled visit may be incorrectly attributed to a parent. In [*In re L.J.*](https://ilcourtsaudio.blob.core.windows.net/antilles-resources/resources/3f42159a-ab80-47dc-9141-524238acaecf/In%20re%20L.J.%2C2022%20IL%20App%20%285th%29%20210335-U.pdf#page=13), a mother was listed as a no-show even though her attorney said the agency had instructed her to stay home. The caseworker acknowledged that many missed visits resulted from family or driver quarantines.

A potential AI-assisted workflow would review the available source records before a visitation report is finalized, identify material conflicts or missing support, and direct the reviewer to the relevant evidence. A qualified person would remain responsible for the report and any resulting action.

## Proposed measures of prototype success

These are initial targets to validate with the client before testing begins. Across a 24-case synthetic evaluation, the prototype should:

- Produce zero false confirmations of a parent no-show.
- Correctly classify at least 20 of 24 cases as supported, contradicted, or inconclusive. (Three development cases were added after the first evaluation run, for 27 in total. The original target is kept here as written.)
- Flag at least 90% of cases containing a material conflict.
- Support at least 95% of cited findings with the correct source passage.
- Escalate every case intentionally designed with insufficient evidence.
- Produce the same classification in at least 90% of repeated runs.
- Send zero fields designated as excluded sensitive data in captured API requests.

A field pilot would require separate operational measures, including baseline and post-pilot review time, correction rates, missed-conflict rates, staff confidence, and the effect on families. Targets for those measures should be established with the client after the current workflow and available baseline data are understood.

## Known constraint

Only synthetic data is currently available for development and evaluation. The prototype can demonstrate behavior on deliberately constructed scenarios, but it cannot establish performance with actual agency records, communication patterns, terminology, or workflow conditions.

## Initial risks

| Risk | Potential consequence | Initial mitigation to discuss |
|---|---|---|
| Synthetic records may be cleaner or more predictable than real records. | Evaluation results may overstate real-world accuracy. | Include incomplete, contradictory, poorly formatted, and irrelevant information. Validate later with properly governed organizational data. |
| The model may incorrectly confirm that a parent missed or cancelled a visit. | An unsupported statement could enter a consequential family record. | Treat false confirmation of a parent no-show as the highest-severity evaluation failure. Require human review before finalization. |
| A small evaluation set may create false confidence. | Strong scores may reflect the selected cases rather than dependable performance. | Report the number and composition of cases, reserve a held-out set, repeat trials, and avoid production-readiness claims. |
| A single person creates the initial answer keys. | Ambiguous cases may reflect one reviewer's assumptions. | Record the evidence supporting every expected answer and obtain independent review from a visitation professional before any field pilot. |
| Real records would contain highly sensitive family information. | Unnecessary disclosure, retention, or access could harm families. | Apply data minimization, role-based access, defined retention rules, and a visible record of exactly what is sent to the model. |
| Staff may give an AI-generated finding more authority than it deserves. | Reviewers may accept a plausible conclusion without checking its evidence. | Present findings as supported, contradicted, or inconclusive; cite each source; and keep final responsibility with a qualified person. |

## Questions for client discovery

### Workflow and consequences

- How are missed, cancelled, late, and no-show visits currently defined?
- Who creates, reviews, corrects, and relies on the final visitation report?
- What happens when a visit is classified as a parent no-show?
- How often are reports corrected, disputed, or found to be missing relevant context?
- Which errors create the greatest harm for children, parents, caregivers, or staff?

### Evidence and systems

- Which sources may contain relevant evidence, and which source is authoritative when records conflict?
- Where are schedules, messages, transportation records, and provider reports stored?
- What file formats, integrations, and access controls are involved?
- How frequently are important communications unavailable to the report reviewer?

### Privacy, governance, and adoption

- What information may be processed by an external model, and what information must remain inside the agency?
- What consent, confidentiality, retention, audit, and procurement requirements apply?
- What explanation and evidence would staff need before trusting or rejecting a finding?
- Who should be allowed to see, approve, override, or audit the application's output?
- What would make staff choose to use or avoid the tool in their actual workflow?

## Current recommendation

Proceed only with a limited synthetic-data prototype intended to test the usefulness of evidence reconciliation and source citation. Use the prototype and its documented failures to support further client discovery. Do not treat its evaluation results as evidence of production readiness.
