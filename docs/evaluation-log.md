# Evaluation log

What each evaluation run showed, what was wrong, and what changed as a result. Newest run first.


## Run 1: 2026-12-28

The first full run of the 18 development cases. The model classified every claim correctly. Most citation mismatches came from an error in the answer keys.

| Setting | Value |
| --- | --- |
| Model | `claude-sonnet-5-6`, medium effort |
| Prompt / schema | v1 / v1 |
| Retries / fallbacks | None |
| Answer keys | Original, before corrections |
| Runs completed | 18 of 18 |
| Cost / time | $0.29 / 2 min 28 s |

### Results

| Measure | Result |
| --- | --- |
| Claim classification | 18/18 (100%) |
| False confirmations (called supported when it was not) | 0/12 |
| Missed escalations | 0/12 |
| Unnecessary escalations | 1/6 (16.7%) |
| Human review decision | 17/18 (94.4%) |
| Material conflict decision | 17/18 (94.4%) |
| Supporting citations: precision / recall | 19/29 (65.5%) / 19/20 (95.0%) |
| Contradicting citations: precision / recall | 16/24 (66.7%) / 16/18 (88.9%) |

Precision is the share of the model's citations that were in the key. Recall is the share of the key's citations that the model found.

### Findings

**1. Answer keys for inconclusive cases had no citations.** All six inconclusive keys left both citation lists empty. They should have listed the records on each side of the claim. As a result, every record the model cited in those cases was counted as wrong. This accounts for 17 of the 18 extra citations, and is the main reason citation precision was low.

**2. One unnecessary escalation.** The model correctly found a claim supported, but asked whether anything had changed since the last record was dated. Any unresolved question sends a case to a person, so the question caused the escalation. The model is not told the date of the report or of the review, so it cannot tell whether the records are current. **Decision: no change.** Asking a person to check for newer records is acceptable, cautious behavior. The key stays as it is, so this may be counted as an unnecessary escalation again.

**3. One material conflict disagreement.** The model reported a material conflict in an inconclusive case where the key had none. **Cause: a model error, probably made easier by a gap in the prompt.** The prompt asks for material conflicts but does not define one.

The definition, written after this run:

> A material conflict exists when two or more source records make incompatible assertions about a fact that could change the assessment of the draft statement. Both conditions must be met:
>
> - **Conflict:** the assertions cannot both be true.
> - **Materiality:** resolving the disagreement could change the conclusion.

A conflict still counts when another record settles which assertion is correct. A person should review the case even if the claim is otherwise supported.

Missing records, ambiguity and unproven explanations are uncertainty, not conflict. Records that agree with each other but disagree with the draft statement make the claim contradicted, not conflicted.

In this case, the records were incomplete and left more than one explanation open, but all of them could be true at once. The key was correct and stays unchanged. The original score of 17/18 stands.

The definition was also checked against the source records of all 18 development cases. None contains a material conflict, so no material conflict values in the keys need to change.

**4. Four other citation differences, in three cases.** The model left out three records the key expected and cited one the key did not. The prompt did not say what to cite, so these rules were written after this run:

> - **Supporting or contradicting:** a record is supporting if it helps show that the statement, or any part of it, is true. It is contradicting if it helps show that the statement, or any part of it, is false.
> - **Statements with more than one part:** cite the evidence for each part, even when the parts point in different directions.
> - **Inconclusive cases:** cite the records on each side. Leave a list empty only when no record points that way.
> - **Agreements and policies:** if the statement depends on a deadline, limit or other agreed term, cite the record that sets it. Put it in the same list as the evidence measured against it, or in both lists if that evidence is in both.
> - **How many:** cite every record that directly helps, not only the strongest one. Do not cite background records.

Under these rules, the three missing records were model omissions: two agreements and one corroborating report. The extra citation was correct, and the key was wrong to leave it out.

### What this run does not show

- **Finding real conflicts.** No development key expects a material conflict, so the target of flagging at least 90% of them is untested.
- **Consistency.** Each case ran once, so the target of the same classification in 90% of repeated runs is untested.
- **Performance on unseen cases.** The six reserved cases have not been run.

### Next

- [x] Write the citation rules, including for inconclusive cases.
- [x] Define "material conflict" and check all 18 development cases against it.
- [x] Check all 18 keys against the citation rules and correct them.
- [x] Decide the cause of finding 3.
- [x] Decide the cause of finding 4.
- [ ] Add the material conflict definition and citation rules to a new prompt version (v2).
- [x] Add development cases that contain a real material conflict.
- [x] Decide whether to give the model a review date. Decision: no.
- [x] Re-check all 21 keys against the final wording of the citation rules.
- [ ] Run 2: prompt v1 with the corrected keys and all 21 cases, as the new baseline.
- [ ] Run 3: prompt v2 with the same keys and cases. Model answers can vary between runs, so small score changes may not come from the prompt.
