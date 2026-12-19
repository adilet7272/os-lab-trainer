# Product and Architecture Roadmap

This roadmap describes planned work for OS Lab Trainer and the EGR6301 exercise
flow. It is planning documentation only: none of the phases below is implemented
by this change. Existing scheduling and page-replacement calculations remain the
source of truth.

## Priorities and delivery stages

| Priority | Stage | Scope | Depends on |
| --- | --- | --- | --- |
| P0 | 0 | Advanced Exercise Grading | Existing CPU Scheduling and Page Replacement cores |
| P1 | 1 | Question Bank | P0 verdict and answer model |
| P1 | 2 | Exam Mode | P0 grading; verified Question Bank tickets |
| P2 | 3 | Learning Progress | Stable verdicts, attempt records, and topic tags |
| P2 | 4 | Academic Expansion | Separate validated core modules for each new topic |

Stages 1 and 2 share priority P1. The recommended order is to establish
reproducible, verified questions first, then use them in timed exams.

## P0 — Advanced Exercise Grading

### `StepVerdict` contract

Each answerable step receives exactly one verdict:

```ts
type StepVerdict =
  | 'exact_match'
  | 'equivalent_match'
  | 'root_cause_error'
  | 'cascading_error'
  | 'missing_or_incomplete'
  | 'ungraded_downstream';
```

The per-step result also carries:

- `stepIndex`: zero-based index in the canonical trace;
- `rootCauseStepIndex`: zero-based index of the earliest responsible step, or
  `null` when no causal root applies or attribution is not possible;
- `cascadeDepth`: number of causal links from the root (zero for a root);
- a `counterfactualStepCheck` outcome: whether the user's step would match if
  evaluated from the canonical state immediately before it, whether the
  mismatch persists, or whether the check is not applicable/inconclusive;
- expected and submitted values plus a learner-facing explanation.

Verdict invariants:

- `exact_match`: the normalized submitted step equals the canonical step.
- `equivalent_match`: the values differ in representation but are equivalent
  under an explicitly tested, algorithm-specific equivalence rule. A different
  valid-looking schedule is not automatically equivalent if it violates the
  selected tie-breaking rule.
- `exact_match` and `equivalent_match` have `rootCauseStepIndex = null` and
  `cascadeDepth = 0`.
- `root_cause_error`: an independently incorrect decision/state. Its
  `rootCauseStepIndex` is its own index and its `cascadeDepth` is zero.
- `cascading_error`: a downstream mismatch explained by an earlier root. It
  points to that root and records positive `cascadeDepth`.
- `missing_or_incomplete`: a required answer is absent or cannot be evaluated.
  When it is the cause of later unevaluable steps, it references itself as the
  root; those downstream steps point back to it. Otherwise its root index is
  `null`.
- `ungraded_downstream`: the step cannot be fairly scored because a prerequisite
  is missing or attribution is inconclusive. It adds no independent penalty.
  When the cause is known, it references that root; otherwise its root index is
  `null`.

Equivalence must be domain-aware. For example, frame order cannot be normalized
away for Clock when frame positions and the pointer affect the next transition.
The configured Round Robin tie-breaking rule remains part of the canonical
answer.

### Two-pass cascade analysis

**Pass 1 — local comparison**

1. Validate and normalize the submitted answer without changing it.
2. Compare each supplied step with the reference trace. Mark exact and
   equivalently correct answers; collect mismatches and missing/incomplete
   fields as candidates.
3. Do not yet label a mismatch as a cascade solely because it occurs after an
   earlier error.

**Pass 2 — causal attribution**

1. Traverse candidate mismatches in trace order, using the dependency relation
   between adjacent scheduling or memory states.
2. For each candidate downstream step, perform a counterfactual check from the
   canonical reference state before that step, correcting the proposed upstream
   root while retaining the learner's current decision where applicable.
3. If the step becomes correct under that counterfactual, classify it as
   `cascading_error` and link it to the root. If it remains independently wrong,
   classify it as `root_cause_error`. If the result cannot be established
   reliably, use `ungraded_downstream` rather than inventing causality.
4. A missing root marks only the dependent downstream work ungraded; unrelated
   independently answerable steps remain scoreable.

Counterfactual replay must use the existing CPU Scheduling and Page Replacement
cores as the canonical transition engines. The grader must not reimplement
scheduling, frame replacement, metric formulas, or expected traces.

### Scoring policy

- `exact_match` and `equivalent_match` receive full credit.
- `root_cause_error` and `missing_or_incomplete` receive the normal item
  deduction.
- In Exam Mode, `cascading_error` receives a softer, non-zero deduction, exposed
  as a configurable `cascadePenaltyMultiplier` relative to the normal item
  deduction. A starting proposal is `0.25`; the course owner should approve the
  final value before an exam release.
- `ungraded_downstream` receives no additional deduction, preventing one root
  error from being charged repeatedly as if every consequence were independent.
- Practice Mode shows the full diagnostic and does not hide the correct answer
  after checking.

### Acceptance criteria

- Tests cover each verdict, independent errors, missing roots, cascades,
  inconclusive counterfactuals, and unaffected steps.
- The same input and seed always produce the same reference trace and verdicts.
- CPU metric tolerance is explicit; current `±0.01` behavior is preserved unless
  a separately reviewed policy changes it.
- The learner sees the root step, cascade depth, counterfactual outcome, and a
  concise explanation without exposing incorrect algorithm math.
- Existing core tests and UI flows remain unchanged by the grading release.

## P1 — Question Bank

Build a verified EGR6301 bank with topic tags, algorithm, difficulty, input,
canonical answer, explanation, and provenance/review status.

- Provide named levels such as Basic and EGR6301 Exam, with progression by
  concepts and input complexity.
- Support seeded generation. Persist the seed and generator version with every
  generated ticket so an attempt can be reproduced exactly.
- Generate expected results through the existing pure cores; reviewed
  reference values are test fixtures, not a second production implementation.
- Allow users to create custom tickets. Validate inputs and distinguish
  user-authored/unverified material from reviewed bank items. Do not present an
  unverified answer key as an official EGR6301 question.
- Tag steps and errors with learning objectives so later progress summaries can
  aggregate them.

**Exit criteria:** verified ticket fixtures have repeatable outputs; invalid
custom tickets are rejected with actionable errors; seed replay recreates the
same ticket and canonical trace.

## P1 — Exam Mode

Add a timed assessment flow over verified Question Bank tickets and P0 grading.

- Show the time limit and remaining time; define timeout and refresh behavior
  before release.
- Keep reference answers, traces, and solution explanations hidden until
  submission. For a high-stakes exam, do not ship the answer key to the browser
  before submission; enforce grading and answer release server-side.
- Freeze submitted answers, calculate a final score using the approved
  cascade-penalty policy, and record the ticket seed/version.
- After submission, provide a post-review with the StepVerdict sequence,
  root-cause links, counterfactual checks, and correct trace.

**Exit criteria:** timer and submission states are tested; a learner cannot
reveal answers before submission through the UI; the final result is
reproducible from the attempt record.

## P2 — Learning Progress

Provide a learner-facing history and feedback loop.

- Store attempt date, topic, algorithm, difficulty, seed, score, and verdicts.
- Show performance by algorithm and learning objective over time.
- Aggregate weak topics using `rootCauseStepIndex`, not every
  `cascading_error`. Count a causal mistake once at its root; keep downstream
  effects visible as diagnostic context.
- Recommend a verified question or concept review based on repeated root-cause
  patterns, while separating insufficient data from demonstrated weakness.
- Decide storage, account model, retention, export, and deletion policy before
  persisting learner records.

**Exit criteria:** progress summaries are traceable to attempts, cascades do
not inflate error counts, and recommendations link to reviewed material.

## P2 — Academic Expansion

Add new operating-systems subjects as independent, testable modules:

1. **Banker's Algorithm** — resource-allocation input, safety check, safe
   sequence, and explanation of unsafe states.
2. **Deadlock Detection** — allocation/request/available data, detection
   result, and traceable remaining-work decisions.
3. **Process Synchronization** — mutex/semaphore and race-condition exercises,
   with deterministic state traces where the exercise permits them.

Each subject needs a reviewed question set, a pure domain core with focused
boundary tests, and a separately scoped UI. Do not mix its rules into CPU
Scheduling or Page Replacement.

## Cross-cutting release gates

- Preserve one canonical implementation for each algorithm and metric.
- Keep user answers, answer keys, and attempt records explicitly separated.
- Version question data and seeds so historical grading remains reproducible.
- Review equivalence rules, cascade penalties, and exam answer security with the
  course owner before enabling graded exams.
- Roll out one stage at a time; this document does not authorize implementation
  of any stage.
