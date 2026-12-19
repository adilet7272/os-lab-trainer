# Product and Architecture Roadmap

This roadmap tracks work for OS Lab Trainer and the EGR6301 exercise flow.
Advanced Exercise Grading (P0) and Question Bank (P1, Stage 1) have initial
implementations in the core grading module and Trainer. Exam Mode and the later
phases remain planned. Existing scheduling and page-replacement calculations
remain the source of truth.

## Priorities and delivery stages

| Priority | Stage | Scope | Depends on | Status |
| --- | --- | --- | --- | --- |
| P0 | 0 | Advanced Exercise Grading | Existing CPU Scheduling and Page Replacement cores | Initial implementation |
| P1 | 1 | Question Bank | P0 verdict and answer model | Initial implementation |
| P1 | 2 | Exam Mode | P0 grading; verified Question Bank tickets | Planned |
| P2 | 3 | Learning Progress | Stable verdicts, attempt records, and topic tags | Planned |
| P2 | 4 | Academic Expansion | Separate validated core modules for each new topic | Planned |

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
  | 'independent_error'
  | 'missing_or_incomplete'
  | 'ungraded_downstream';
```

The per-step result also carries:

- `stepIndex`: zero-based index in the canonical trace;
- `rootCauseStepIndex`: zero-based index of the earliest responsible step, or
  `null` when no causal root applies or attribution is not possible;
- `cascadeDepth`: number of causal links from the root (zero for a root);
- a `counterfactualStepCheck` outcome: whether the user's step is logically
  correct from the student's own preceding state, whether the mismatch
  persists, or whether the check is not applicable/inconclusive;
- expected and submitted values plus a learner-facing explanation.

Verdict invariants:

- `exact_match`: the normalized submitted step equals the canonical step.
- `equivalent_match`: the values differ in representation but are equivalent
  under an explicitly tested, algorithm-specific equivalence rule. A different
  valid-looking schedule is not automatically equivalent if it violates the
  selected tie-breaking rule.
- `exact_match` and `equivalent_match` have `rootCauseStepIndex = null` and
  `cascadeDepth = 0`.
- `root_cause_error`: the first incorrect transition that creates a divergent
  state responsible for later cascades. Its `rootCauseStepIndex` is its own
  index and its `cascadeDepth` is zero.
- `cascading_error`: a downstream mismatch explained by an earlier root. It
  is logically correct from the student's own preceding state, points to that
  root, and records positive `cascadeDepth`.
- `independent_error`: incorrect in the student's own state and not linked to an
  earlier root or a downstream cascade.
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
   student's own preceding state, not the canonical reference state.
3. If the step is logically correct from that student state, classify it as
   `cascading_error` and link it to the root. If it remains wrong and creates a
   downstream divergence, classify it as `root_cause_error`; otherwise use
   `independent_error`. If the result cannot be established reliably, use
   `ungraded_downstream` rather than inventing causality.
4. A missing root marks only the dependent downstream work ungraded; unrelated
   independently answerable steps remain scoreable.

Counterfactual replay must use the existing CPU Scheduling and Page Replacement
cores as the canonical transition engines. The grader must not reimplement
scheduling, frame replacement, metric formulas, or expected traces.

### Scoring policy — Cascade Penalty = 0

- `exact_match` and `equivalent_match` receive full credit.
- `root_cause_error`, `independent_error`, and `missing_or_incomplete` receive
  zero points for that step.
- `cascading_error` receives full `scoreWeight` only after a successful
  counterfactual check from the student's own preceding state. No step can earn
  more than its `scoreWeight`.
- Correct subsequent steps retain full credit. Cascade Penalty is zero in
  Practice and Exam modes.
- `ungraded_downstream` receives no separate deduction and is excluded from the
  scored denominator until it can be evaluated.
- Practice Mode shows the full diagnostic and does not hide the correct answer
  after checking.

### CPU Gantt comparison

- The primary comparison expands Gantt blocks into a per-tick execution
  sequence and preserves every `idle` tick.
- Adjacent blocks for the same process are equivalent in the primary
  comparison regardless of their segmentation boundary.
- Intervals and context-switch moments are checked separately for display or
  explicitly scored questions; they do not silently change per-tick scoring.

### Acceptance criteria

- Tests cover each verdict, independent errors, missing roots, cascades,
  inconclusive counterfactuals, and unaffected steps.
- The same input and seed always produce the same reference trace and verdicts.
- CPU metric tolerance is explicit; current `±0.01` behavior is preserved unless
  a separately reviewed policy changes it.
- The learner sees the root step, cascade depth, counterfactual outcome, and a
  concise explanation without exposing incorrect algorithm math.
- When a complete student state cannot be reconstructed or validated using the
  available trace data, dependent work is marked ungraded rather than receiving
  unsupported cascade credit.
- Existing core tests and UI flows remain unchanged by the grading release.

## P1 — Question Bank

Build a verified EGR6301 bank with topic tags, algorithm, difficulty, input,
canonical answer, explanation, and provenance/review status.

- Ship curated CPU Scheduling and Page Replacement starter tickets, including
  the FIFO Belady sequence and an RR tie-breaking case.
- Validate the versioned ticket schema and mark imported user tickets as
  unverified regardless of imported metadata.
- Provide named levels such as Basic and EGR6301 Exam, with progression by
  concepts and input complexity.
- Support deterministic seeded generation and display the seed and generator
  version so a ticket can be reproduced exactly.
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
- Freeze submitted answers, calculate a final score using the zero cascade
  penalty policy, and record the ticket seed/version.
- After submission, provide a post-review with the StepVerdict sequence,
  root-cause links, counterfactual checks, and correct trace. Cascades receive
  full step credit after the check; root, independent, and missing errors
  receive zero.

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
