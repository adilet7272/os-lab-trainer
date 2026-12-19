import { checkExerciseAnswer } from '../trainer';
import type {
  CpuAnswer,
  CpuCheckResult,
  PageAnswer,
  PageCheckResult,
} from '../trainer';
import type { GradedStep, GradingReport } from '../gradingTypes';
import { materializeQuestionTicket } from './generator';
import type { QuestionBankTicket, QuestionStepReference } from './types';

type QuestionCheckResult = CpuCheckResult | PageCheckResult;

function isEarnedStep(step: GradedStep): boolean {
  return step.verdict === 'exact_match' ||
    step.verdict === 'equivalent_match' ||
    (step.verdict === 'cascading_error' &&
      step.counterfactualStepCheck === 'passed');
}

function applyQuestionWeights(
  report: GradingReport,
  references: QuestionStepReference[] | undefined,
): GradingReport {
  if (!references?.some((reference) => reference.scoreWeight !== undefined)) {
    return report;
  }

  const steps = report.steps.map((step) => {
    const reference = references.find((item) =>
      item.stepIndex === step.referenceLink.referenceStepIndex &&
      (item.category === undefined || item.category === step.category),
    );
    if (reference?.scoreWeight === undefined) return step;

    return {
      ...step,
      scoreWeight: reference.scoreWeight,
      earnedScore: isEarnedStep(step) ? reference.scoreWeight : 0,
    };
  });
  let earnedScore = 0;
  let possibleScore = 0;
  let excludedScoreWeight = 0;

  for (const step of steps) {
    earnedScore += step.earnedScore;
    if (step.verdict === 'ungraded_downstream') {
      excludedScoreWeight += step.scoreWeight;
    } else {
      possibleScore += step.scoreWeight;
    }
  }

  return {
    ...report,
    steps,
    earnedScore,
    possibleScore,
    excludedScoreWeight,
    percentage:
      possibleScore === 0 ? null : (earnedScore / possibleScore) * 100,
  };
}

function withQuestionWeights<T extends QuestionCheckResult>(
  result: T,
  ticket: QuestionBankTicket,
): T {
  return {
    ...result,
    gradingReport: applyQuestionWeights(
      result.gradingReport,
      ticket.partialReference?.steps,
    ),
  };
}

export function checkQuestionAnswer(
  ticket: QuestionBankTicket & { category: 'CPU Scheduling' },
  answer: CpuAnswer,
): CpuCheckResult;
export function checkQuestionAnswer(
  ticket: QuestionBankTicket & { category: 'Page Replacement' },
  answer: PageAnswer,
): PageCheckResult;
export function checkQuestionAnswer(
  ticket: QuestionBankTicket,
  answer: CpuAnswer | PageAnswer,
): QuestionCheckResult;
export function checkQuestionAnswer(
  ticket: QuestionBankTicket,
  answer: CpuAnswer | PageAnswer,
): QuestionCheckResult {
  const trainerTicket = materializeQuestionTicket(ticket);
  if (trainerTicket.topic === 'CPU Scheduling') {
    if (!('metrics' in answer)) {
      throw new TypeError('CPU Scheduling answer must include a metrics array');
    }
    return withQuestionWeights(
      checkExerciseAnswer(trainerTicket, answer),
      ticket,
    );
  }
  if ('metrics' in answer) {
    throw new TypeError('Page Replacement answer cannot contain CPU metrics');
  }
  return withQuestionWeights(
    checkExerciseAnswer(trainerTicket, answer),
    ticket,
  );
}
