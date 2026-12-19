import type {
  CounterfactualStepCheck,
  DomainModule,
  ErrorCategory,
  GradedStep,
  GradingReport,
  StepVerdict,
} from './gradingTypes';

export type LocalStepComparison = 'exact' | 'equivalent' | 'mismatch';

export interface StepCandidate<TState = unknown> {
  stepIndex: number;
  referenceStepIndex?: number;
  field: string;
  category: ErrorCategory;
  expected: string | number | null;
  actual: string | number | null;
  missing?: boolean;
  scoreWeight?: number;
  compare: () => LocalStepComparison;
  stateBefore?: TState | null;
  counterfactualCheck?: (
    stateBefore: TState | null | undefined,
  ) => CounterfactualStepCheck;
  createsDivergentState?: boolean;
  stateMatchesReference?: boolean;
  reason: string;
}

interface ClassifiedCandidate<TState> {
  candidate: StepCandidate<TState>;
  comparison: LocalStepComparison | 'missing';
}

const verdicts: StepVerdict[] = [
  'exact_match',
  'equivalent_match',
  'root_cause_error',
  'cascading_error',
  'independent_error',
  'missing_or_incomplete',
  'ungraded_downstream',
];

function checkedWeight<TState>(candidate: StepCandidate<TState>): number {
  const scoreWeight = candidate.scoreWeight ?? 1;
  if (!Number.isFinite(scoreWeight) || scoreWeight < 0) {
    throw new RangeError(`Invalid score weight for ${candidate.field}`);
  }
  return scoreWeight;
}

export function gradeStepCandidates<TState>(
  domain: DomainModule,
  candidates: StepCandidate<TState>[],
): GradingReport {
  const passOne: ClassifiedCandidate<TState>[] = candidates.map((candidate) => ({
    candidate,
    comparison: candidate.missing
      ? 'missing'
      : candidate.compare(),
  }));
  const gradedSteps: GradedStep[] = [];
  let activeRootCauseStepIndex: number | null = null;

  for (const { candidate, comparison } of passOne) {
    const scoreWeight = checkedWeight(candidate);
    let verdict: StepVerdict;
    let counterfactualStepCheck: CounterfactualStepCheck = 'not_applicable';
    let rootCauseStepIndex: number | null = null;
    let cascadeDepth = 0;

    if (comparison === 'exact') {
      verdict = 'exact_match';
    } else if (comparison === 'equivalent') {
      verdict = 'equivalent_match';
    } else if (comparison === 'missing') {
      verdict = 'missing_or_incomplete';
      if (candidate.createsDivergentState) {
        activeRootCauseStepIndex = candidate.stepIndex;
        rootCauseStepIndex = candidate.stepIndex;
      }
    } else {
      counterfactualStepCheck =
        candidate.counterfactualCheck?.(candidate.stateBefore) ?? 'inconclusive';

      if (activeRootCauseStepIndex !== null) {
        if (counterfactualStepCheck === 'passed') {
          verdict = 'cascading_error';
          rootCauseStepIndex = activeRootCauseStepIndex;
          cascadeDepth = Math.max(
            1,
            candidate.stepIndex - activeRootCauseStepIndex,
          );
        } else if (counterfactualStepCheck === 'inconclusive') {
          verdict = 'ungraded_downstream';
          rootCauseStepIndex = activeRootCauseStepIndex;
          cascadeDepth = Math.max(
            1,
            candidate.stepIndex - activeRootCauseStepIndex,
          );
        } else if (candidate.createsDivergentState) {
          verdict = 'root_cause_error';
          activeRootCauseStepIndex = candidate.stepIndex;
          rootCauseStepIndex = candidate.stepIndex;
        } else {
          verdict = 'independent_error';
        }
      } else if (candidate.createsDivergentState) {
        verdict = 'root_cause_error';
        activeRootCauseStepIndex = candidate.stepIndex;
        rootCauseStepIndex = candidate.stepIndex;
      } else if (counterfactualStepCheck === 'inconclusive') {
        verdict = 'ungraded_downstream';
      } else {
        verdict = 'independent_error';
      }
    }

    if (candidate.stateMatchesReference) {
      activeRootCauseStepIndex = null;
    }

    const earnsCredit =
      verdict === 'exact_match' ||
      verdict === 'equivalent_match' ||
      (verdict === 'cascading_error' &&
        counterfactualStepCheck === 'passed');
    gradedSteps.push({
      stepIndex: candidate.stepIndex,
      field: candidate.field,
      category: candidate.category,
      verdict,
      scoreWeight,
      earnedScore: earnsCredit ? scoreWeight : 0,
      rootCauseStepIndex,
      cascadeDepth,
      counterfactualStepCheck,
      expected: candidate.expected,
      actual: candidate.actual,
      reason: candidate.reason,
      referenceLink: {
        domain,
        stepIndex: candidate.stepIndex,
        referenceStepIndex: candidate.referenceStepIndex ?? candidate.stepIndex,
        field: candidate.field,
      },
    });
  }

  const verdictCounts = Object.fromEntries(
    verdicts.map((verdict) => [verdict, 0]),
  ) as Record<StepVerdict, number>;
  let earnedScore = 0;
  let possibleScore = 0;
  let excludedScoreWeight = 0;

  for (const step of gradedSteps) {
    verdictCounts[step.verdict] += 1;
    earnedScore += step.earnedScore;
    if (step.verdict === 'ungraded_downstream') {
      excludedScoreWeight += step.scoreWeight;
    } else {
      possibleScore += step.scoreWeight;
    }
  }

  return {
    domain,
    steps: gradedSteps,
    earnedScore,
    possibleScore,
    excludedScoreWeight,
    percentage:
      possibleScore === 0 ? null : (earnedScore / possibleScore) * 100,
    verdictCounts,
    firstIssue:
      gradedSteps.find(
        (step) =>
          step.verdict !== 'exact_match' &&
          step.verdict !== 'equivalent_match',
      ) ?? null,
  };
}
