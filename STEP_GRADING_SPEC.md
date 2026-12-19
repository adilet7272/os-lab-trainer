# Step Grading Specification

## Status and scope

This document records the grading policy for Advanced Exercise Grading. The
initial implementation lives in `src/core/advancedGrading.ts`,
`src/core/trainer.ts`, and the Trainer view. The policy does not change the CPU
Scheduling or Page Replacement algorithms in `src/core/cpuScheduling.ts` and
`src/core/pageReplacement.ts`.

The existing domain cores remain the single source of truth for canonical
traces, transitions, and metrics. The grader compares submitted work to those
results and does not duplicate their mathematics.

## Verdicts and per-step result

Every submitted or required trace step receives one `StepVerdict`:

```ts
type StepVerdict =
  | 'exact_match'
  | 'equivalent_match'
  | 'root_cause_error'
  | 'cascading_error'
  | 'independent_error'
  | 'missing_or_incomplete'
  | 'ungraded_downstream';
```

The future per-step grading record must include:

```ts
interface StepVerdictRecord {
  stepIndex: number;
  verdict: StepVerdict;
  scoreWeight: number;
  earnedScore: number;
  rootCauseStepIndex: number | null;
  cascadeDepth: number;
  counterfactualStepCheck:
    | 'passed'
    | 'failed'
    | 'not_applicable'
    | 'inconclusive';
}
```

`stepIndex` and `rootCauseStepIndex` are zero-based indices in the canonical
trace. `cascadeDepth` is zero when there is no cascade; otherwise it is the
number of causal transitions from the root. A root error points to itself;
each cascading verdict points to the earliest root that explains it.

## Verdict semantics

- **`exact_match`** — the normalized submitted transition/value equals the
  canonical result.
- **`equivalent_match`** — the submitted representation differs, but an
  explicitly tested domain rule proves it semantically equivalent. It receives
  the same credit as an exact match. Tie-breaking rules remain binding; a
  different result is not equivalent merely because it could be valid under
  another policy.
- **`root_cause_error`** — an incorrect transition that first creates the
  divergent student state responsible for later cascades. `rootCauseStepIndex`
  is its own index and `cascadeDepth` is zero.
- **`cascading_error`** — the answer differs from the canonical trace only
  because of an earlier student error, and the answer is logically correct
  from the student's own preceding state. Award full `scoreWeight` only after
  a successful counterfactual check.
- **`independent_error`** — an incorrect answer that is neither explained by an
  earlier root nor established as the cause of downstream state divergence.
  It has no root link and `cascadeDepth` is zero.
- **`missing_or_incomplete`** — a required answer is blank or insufficient to
  evaluate. It receives zero points. If it is the source of downstream
  ungradeable work, it is the causal root for those downstream records.
- **`ungraded_downstream`** — the step cannot be judged because required prior
  student state is absent or causal attribution is inconclusive. It is not
  marked wrong and creates no separate deduction; its weight is excluded from
  the scored denominator until it can be evaluated.

For `exact_match` and `equivalent_match`, `rootCauseStepIndex` is `null` and
`cascadeDepth` is zero. A `missing_or_incomplete` record points to itself only
when it is the known root of downstream ungradeable work. An
`ungraded_downstream` record points to a known root if one exists; otherwise
its root index is `null`.

Equivalence must be algorithm-specific. For example, frame positions cannot be
sorted or ignored for Clock when frame positions and the pointer affect future
transitions. RR comparison must use the configured tie-breaking rule.

## Two-pass grading and counterfactual check

### Pass 1 — local comparison

1. Validate and normalize the submitted answer without changing it.
2. Compare each step with the canonical trace. Record exact/equivalent matches,
   missing/incomplete values, and mismatches as candidates.
3. Do not label every mismatch after an error as a cascade. No causal credit is
   assigned in this pass.

### Pass 2 — causal attribution

1. Reconstruct the student's own state after each submitted transition. The
   trace must contain enough information to reconstruct it; a bare aggregate
   score or an H/F label without necessary frame state is insufficient.
2. For each candidate mismatch, evaluate the submitted decision against the
   student's own preceding state using the canonical domain rules. This is the
   counterfactual step check; it is **not** a reset to the canonical reference
   state.
3. If the decision is logically correct from that student state and the
   divergence traces back to an earlier root, classify it as
   `cascading_error`, set `rootCauseStepIndex` to that root, and set positive
   `cascadeDepth`.
4. If the decision is incorrect from the student's own state, classify it as
   `independent_error`, unless this transition is itself the first incorrect
   transition that creates a downstream divergent state; in that case use
   `root_cause_error`.
5. If the student's preceding state cannot be reconstructed or the result
   cannot be attributed reliably, use `ungraded_downstream` rather than
   guessing. If an answer is missing, mark that step
   `missing_or_incomplete` and only mark dependent later steps ungraded.

Counterfactual replay must use the existing CPU Scheduling and Page Replacement
cores as the rule/reference engine. Any helper that tracks submitted student
state must not implement an alternate version of scheduling or replacement.
If the submitted trace does not provide enough state to validate a continuation
with the existing engine, the check is inconclusive and dependent work remains
ungraded; the grader must not award cascade credit based only on chronological
position.

The current Trainer captures CPU execution per tick and optional Page
Replacement frame snapshots. A CPU choice that is runnable but cannot be
validated against the scheduler's full policy state (including the RR queue and
quantum state) remains inconclusive. For Page Replacement, a full-frame fault
after a divergent state remains inconclusive when the submitted state does not
include enough algorithm-specific replacement metadata. Verifiable hits from
the learner's frame state can still receive cascade credit.

### Counterfactual example — FIFO

Use FIFO with two frames and references `[1, 2, 3, 1]`.

1. The canonical third request (`3`) evicts `1`, leaving frames `[3, 2]`.
2. Suppose the learner instead evicts `2`, leaving their own frames `[1, 3]`.
   That is the root transition error: `root_cause_error`, zero points.
3. On the fourth request (`1`), the canonical result is a fault, but `1` is
   present in the learner's own `[1, 3]` state. The learner's `HIT` is therefore
   logically correct from their preceding state. After the counterfactual
   check, mark it `cascading_error` and award the full step weight.

The cascade receives no bonus beyond its own `scoreWeight`; the earlier root
error remains zero.

## Scoring policy — Cascade Penalty = 0

| Verdict | `earnedScore` |
| --- | ---: |
| `exact_match` | `scoreWeight` |
| `equivalent_match` | `scoreWeight` |
| `root_cause_error` | `0` |
| `cascading_error` | `scoreWeight`, only if the counterfactual check passes |
| `independent_error` | `0` |
| `missing_or_incomplete` | `0` |
| `ungraded_downstream` | Excluded from the scored denominator; no separate penalty |

The cascade penalty is zero in Practice and Exam modes. Correct subsequent
steps retain full credit even when the canonical trace differs because of an
earlier student mistake. `earnedScore` for any step is capped at its own
`scoreWeight`; no bonus or extra credit is awarded. A failed counterfactual
cannot earn cascade credit and is graded as an independent or root-cause error
according to the causal analysis above.

## CPU Gantt comparison policy

1. **Primary grading is per tick.** Expand each Gantt block into an execution
   sequence whose entry for each tick is a process ID or `idle`.
2. Preserve every idle tick. An idle interval is meaningful and must not be
   removed or compressed during the primary comparison.
3. Ignore segmentation boundaries between adjacent blocks for the same process
   in the primary comparison. For example, `P1 [0,2)` followed by `P1 [2,4)`
   matches `P1 [0,4)` when their per-tick sequences are equal.
4. Compare intervals, block boundaries, and context-switch moments separately
   as display/diagnostic data. They do not change the primary per-tick score
   unless a question explicitly declares those details to be scored.

Thus `[P1, idle, P1]` is not equivalent to `[P1, P1, P1]`, even if block
boundaries are ignored. Per-tick comparison also remains subject to the selected
algorithm configuration and tie-breaking rules.

## Acceptance criteria before implementation

- Tests cover all verdicts, including independent errors, missing answers,
  root-linked cascades, and ungraded downstream steps.
- A cascade earns full step credit only when replay from the student's own
  preceding state passes; it never earns more than `scoreWeight`.
- CPU Gantt comparison normalizes to per-tick process/idle entries, ignores
  adjacent same-process segmentation boundaries, and preserves idle ticks.
- Separate interval/switch diagnostics cannot silently alter primary scoring.
- Results are deterministic and use existing core traces; the grading layer
  does not implement a second scheduling or replacement algorithm.
