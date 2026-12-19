export type StepVerdict =
  | 'exact_match'
  | 'equivalent_match'
  | 'root_cause_error'
  | 'cascading_error'
  | 'independent_error'
  | 'missing_or_incomplete'
  | 'ungraded_downstream';

export type DomainModule = 'cpu_scheduling' | 'page_replacement';

export type ErrorCategory =
  | 'metric'
  | 'aggregate'
  | 'execution_tick'
  | 'page_outcome'
  | 'frame_state'
  | 'input';

export type CounterfactualStepCheck =
  | 'passed'
  | 'failed'
  | 'not_applicable'
  | 'inconclusive';

export interface StepReferenceLink {
  domain: DomainModule;
  stepIndex: number;
  referenceStepIndex: number;
  field: string;
}

export interface GradedStep {
  stepIndex: number;
  field: string;
  category: ErrorCategory;
  verdict: StepVerdict;
  scoreWeight: number;
  earnedScore: number;
  rootCauseStepIndex: number | null;
  cascadeDepth: number;
  counterfactualStepCheck: CounterfactualStepCheck;
  expected: string | number | null;
  actual: string | number | null;
  reason: string;
  referenceLink: StepReferenceLink;
}

export interface GradingReport {
  domain: DomainModule;
  steps: GradedStep[];
  earnedScore: number;
  possibleScore: number;
  excludedScoreWeight: number;
  percentage: number | null;
  verdictCounts: Record<StepVerdict, number>;
  firstIssue: GradedStep | null;
}
