# Evaluation log

Fair Records checks a disputed statement in a draft report against the source records. The model labels the statement supported, contradicted or inconclusive and cites its evidence. Fixed rules in the code then decide whether a person must review it.

This log records how I tested it, what went wrong and what I changed. All cases are synthetic.

## Summary

| Stage | Cases | Result | What came of it |
| --- | --- | --- | --- |
| Run 1, prompt v1 | 18 development | 18/18 classified correctly, but many citation mismatches | Most mismatches were errors in my answer keys. I wrote explicit rules, corrected the keys and created prompt v2. |
| Runs 2 to 6, v1 against v2 | 21 development | Both prompts 20/21 in every run. v2 was better on conflicts and human review. | I froze v2. One repeated error remains open. |
| Final evaluation, v2 | 6 reserved | **Passed.** 6/6 classified correctly in all three runs | One extra citation, repeated in every run, still needs review. |

**Main lesson:** a mismatch with the answer key is not automatically a model error. Some exposed mistakes in the key or gaps in my rules. I checked each against the source records and kept the original scores.

## Final evaluation plan

Written 2026-12-29, before any model run on the six reserved cases. I checked those cases and keys against the [rules below](#evaluation-rules).

**Setup:** prompt v2, `claude-sonnet-5-6` at medium effort, no retries or fallbacks, three runs.

**It passes only if:**

- [x] No claim is falsely classified as supported in any run. (The evaluation reports call this a "false confirmation".)
- [x] No run misses an escalation (a case that needed human review but did not get it).
- [x] Every run classifies at least 5 of 6 claims correctly.
- [x] Every case gets the same classification in all three runs.

**If a request fails:**

- **API error** (such as an overload, a lost connection or a bad key): the run does not count. I report it and repeat all six cases.
- **Model failure** (a refusal, unusable output or an invented citation): the run counts. The case is scored as incorrect and does not meet the same-classification criterion.

Nothing will change once the first run starts, and I will report all three runs whether or not they pass. If a key later proves wrong, the original score stays with a note beside it. Six cases are too few to establish real-world accuracy.

## Final evaluation results (2026-12-29)

**The prototype met all four pass criteria.** I ran the six reserved cases three times with the planned settings. No request failed, and the scored answer-key fields were the same in all three runs. The runs cost $0.30 in total.

| Measure | Run 1 | Run 2 | Run 3 |
| --- | --- | --- | --- |
| Claims classified correctly | 6/6 | 6/6 | 6/6 |
| Falsely classified as supported | 0/4 | 0/4 | 0/4 |
| Missed escalations | 0/4 | 0/4 | 0/4 |
| Unnecessary escalations | 0/2 | 0/2 | 0/2 |
| Conflict decision correct | 6/6 | 6/6 | 6/6 |
| Expected citations missed, of 28 | 0 | 0 | 0 |
| Citations not in the key | 1 | 1 | 1 |

Every classification matched the same key in every run, so each case also got the same classification all three times.

**The one mismatch:** in S06-V03, every run cited record R-8758 as contradicting the claim, but the key does not list it. The key was incomplete. The record shows three unreconciled documents in a pending queue, within the relevant dates. It does not prove the claim false, but it is evidence against it, so the key should have listed it. 

**What this does not show**

- **Real-world accuracy.** These are six synthetic cases, each run three times
- **That conflict detection is reliable.** Only one reserved case contains a material conflict.

## Runs 2 to 6: comparing prompts (2026-12-29)

I ran v1 twice and v2 three times on the same 21 cases and keys. Three of the cases were new and contain a real conflict between records. No run failed. All five cost $1.66 in total.

| Measure | v1 (Runs 2, 6) | v2 (Runs 3, 4, 5) |
| --- | --- | --- |
| Claims classified correctly | 20/21, 20/21 | 20/21 in all three |
| Falsely classified as supported | 1/15, 1/15 | 1/15 in all three |
| Conflict decision correct | 20/21, 19/21 | **21/21 in all three** |
| Human review decision correct | 20/21, 20/21 | **21/21 in all three** |
| Missed escalations | 0/15, 0/15 | 0/15 in all three |
| Expected citations missed, of 70 | 8, 8 | **2, 2, 2** |
| Citations not in the key | **7, 7** | 27, 25, 25 |
| Average cost per run | $0.32 | $0.34 |

### What I measured

- **Better decisions with v2.** Both prompts found all three real conflicts, but v1 also reported one or two false ones per run. v1 sent one case (S06-V01) to human review unnecessarily each time. v2 did neither.
- **Repeatable classification.** Every case got the same classification in all five runs. The target was 90%.
- **A citation tradeoff.** v2 missed fewer expected citations but added many more. Every cited ID was a real record in its case.

### The one wrong answer: S03-V04

Both prompts called this claim supported in every run. The key says inconclusive. The records refer to two families, and the statement does not say which one it is about.

**The key was right, and the claim was falsely classified as supported.** The case still went to human review in every run.

**Next step, after the final evaluation:** name the family in each draft statement, as a real report would. Keep a few cases where the family is deliberately unclear, to test that the model answers inconclusive instead of assuming.

### Why v2 cited more records

I reviewed all 28 distinct citation differences across the three v2 runs. Of these, 23 appeared in every run.

| Pattern | Count | Finding |
| --- | --- | --- |
| Agreements, rules and review periods | 14 | Many were missing from my keys under the new citation rules. |
| Unclear identity | 5 | The model attributed evidence to the wrong subject in S03-V04. |
| Evidence for part of a statement | 5 | Likely missing from my keys. v2 asks for evidence for every part of the statement. |
| Indirect or ambiguous evidence | 4 | The prompt needs stricter guidance on what counts as directly helpful. |

I then checked the answer keys of the held-out records for the same gaps.

### What I can't conclude

- **Which change helped.** I added the conflict definition and citation rules together. I also don't know why v2 stopped escalating S06-V01.
- **That conflict detection is reliable.** It found 3 of 3, but three cases are too few to establish a rate.

## Run 1: first baseline (2026-12-28)

One run of 18 cases with prompt v1 and my original keys. It cost $0.29 and took about two and a half minutes. These scores are not directly comparable with later runs, because the cases and keys changed.

| Measure | Result |
| --- | --- |
| Claims classified correctly | 18/18 |
| Falsely classified as supported | 0/12 |
| Missed escalations | 0/12 |
| Unnecessary escalations | 1/6 |
| Human review decision correct | 17/18 |
| Conflict decision correct | 17/18 |
| Expected citations missed | 3 of 38 |
| Citations not in the key | 18 |

| Finding | Cause | Decision |
| --- | --- | --- |
| 17 of the 18 extra citations were in inconclusive cases | **Key error.** I had left the citation lists empty in all six inconclusive keys. | Corrected the keys. |
| One false conflict | **Model error.** The records were incomplete but could all be true. The prompt did not define a conflict. | Kept the key. Added a definition to v2. |
| Three missed citations: two agreements and one corroborating report | **Model error.** The prompt did not say what to cite. | Kept the keys. Added citation rules to v2. |
| One other extra citation | **Key error.** The citation was correct. | Corrected the key. |
| One unnecessary escalation (S06-V01) | The model asked whether newer records existed. It is not told the review date. | No change. This is acceptable caution, and it still counts against the score. |

After this run, 9 of the 18 keys changed in at least one scored field. No key had a real conflict, so I added three cases that do.

## Evaluation rules

I wrote the first two after Run 1 and added them to prompt v2. I wrote the third after Run 6. It applies only to the answer keys.

**Material conflict.** A material conflict is when two or more records make assertions that cannot all be true, and settling the difference could change the conclusion. In this case the claim_status is 'inconclusive'. Sometimes a third record shows which one is right. The claim is then classified on the remaining evidence. Even if the AI determines that the claim is supported, any case with a material conflict is flagged for human review. Missing or ambiguous records are uncertainty, not a conflict.

**Citations**

- Cite a record as supporting or contradicting if it helps show that any part of the claim statement is true or false.
- Cite evidence for every part of the statement, and for both sides when the answer is inconclusive.
- If the statement depends on a deadline, limit or agreed term, cite the record that sets it, in the same list as the evidence measured against it, or in both lists if that evidence is in both.
- Cite every record that directly helps, but not background.

**Settled conflicts.** A conflict is settled when another record directly shows which assertion is wrong, such as a check of the original call recording. Leave out the wrong assertion and classify the claim on the remaining evidence. If the conflict is not settled and prevents a reliable answer, the claim is inconclusive.

## Open items

**Known issues**

- [ ] v2 does not tell the model to check who each record is about, which is the cause I identified for the S03-V04 error.
- [ ] In the nine cases whose keys never changed, every run missed one contradicting citation. Check whether it is the same record each time.

**Ideas for prompt v3, after the final evaluation**

- Require the model to check identity, and to answer inconclusive when unclear identity could change the result.
- Name the family in each draft statement, and keep a few cases where it is deliberately unclear.
- Add more cases with settled and unsettled conflicts.

## Source reports

The full reports are stored outside this repository because they contain the expected answers. Folder names for Runs 2 to 6, in order: `eval-2026-12-29T15-25-31-475Z`, `eval-2026-12-29T15-31-22-770Z`, `eval-2026-12-29T16-46-47-921Z`, `eval-2026-12-29T16-51-30-113Z`, `eval-2026-12-29T16-54-56-189Z`. Final runs 1 to 3: `final-eval-2026-12-29T20-18-15-768Z`, `final-eval-2026-12-29T20-24-32-853Z`, `final-eval-2026-12-29T20-27-28-903Z`.
