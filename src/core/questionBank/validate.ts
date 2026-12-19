import type {
  AlgorithmType,
  PageReplacementAlgorithm,
  PriorityOrder,
  TieBreakingRule,
} from '../types';
import type { ErrorCategory } from '../gradingTypes';
import type {
  CpuQuestionInput,
  PageQuestionInput,
  QuestionTicketBase,
  QuestionTicketValidation,
} from './types';

const algorithms: AlgorithmType[] = [
  'FCFS',
  'SJF',
  'SRTF',
  'RR',
  'Priority',
];
const pageAlgorithms: PageReplacementAlgorithm[] = [
  'FIFO',
  'LRU',
  'Optimal',
  'Clock',
];
const tieBreakingRules: TieBreakingRule[] = [
  'arrival_first',
  'requeue_first',
];
const priorityOrders: PriorityOrder[] = [
  'lower_is_higher',
  'higher_is_higher',
];
const errorCategories: ErrorCategory[] = [
  'metric',
  'aggregate',
  'execution_tick',
  'page_outcome',
  'frame_state',
  'input',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isNonEmptyString(value: unknown): value is string {
  return isString(value) && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return Number.isInteger(value) && typeof value === 'number' && value >= 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isString);
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every(isNonNegativeInteger);
}

function validatePartialReference(
  value: unknown,
  errors: string[],
): void {
  if (!isRecord(value)) {
    errors.push('partialReference must be an object');
    return;
  }

  if (value.processMetrics !== undefined) {
    if (!Array.isArray(value.processMetrics)) {
      errors.push('partialReference.processMetrics must be an array');
    } else {
      value.processMetrics.forEach((metric, index) => {
        if (!isRecord(metric)) {
          errors.push(`partialReference.processMetrics[${index}] must be an object`);
          return;
        }
        if (metric.id !== undefined && !isNonEmptyString(metric.id)) {
          errors.push(`partialReference.processMetrics[${index}].id must be a non-empty string`);
        }
        for (const field of [
          'arrivalTime',
          'burstTime',
          'completionTime',
          'turnaroundTime',
          'waitingTime',
          'responseTime',
        ]) {
          if (metric[field] !== undefined && !isFiniteNumber(metric[field])) {
            errors.push(`partialReference.processMetrics[${index}].${field} must be finite`);
          }
        }
      });
    }
  }

  if (value.averages !== undefined) {
    if (!isRecord(value.averages)) {
      errors.push('partialReference.averages must be an object');
    } else {
      for (const field of ['avgWaiting', 'avgTurnaround', 'avgResponse']) {
        if (
          value.averages[field] !== undefined &&
          !isFiniteNumber(value.averages[field])
        ) {
          errors.push(`partialReference.averages.${field} must be finite`);
        }
      }
    }
  }

  if (value.pageMetrics !== undefined) {
    if (!isRecord(value.pageMetrics)) {
      errors.push('partialReference.pageMetrics must be an object');
    } else {
      for (const field of [
        'pageFaults',
        'pageHits',
        'hitRatio',
        'faultRate',
      ]) {
        if (
          value.pageMetrics[field] !== undefined &&
          !isFiniteNumber(value.pageMetrics[field])
        ) {
          errors.push(`partialReference.pageMetrics.${field} must be finite`);
        }
      }
    }
  }

  if (value.steps !== undefined) {
    if (!Array.isArray(value.steps)) {
      errors.push('partialReference.steps must be an array');
    } else {
      const stepKeys = new Set<string>();
      value.steps.forEach((step, index) => {
        const path = `partialReference.steps[${index}]`;
        if (!isRecord(step)) {
          errors.push(`${path} must be an object`);
          return;
        }
        if (!isNonNegativeInteger(step.stepIndex)) {
          errors.push(`${path}.stepIndex must be a non-negative integer`);
        } else {
          const key = `${step.stepIndex}:${String(step.category ?? '')}`;
          if (stepKeys.has(key)) {
            errors.push(`${path} duplicates a step/category reference`);
          }
          stepKeys.add(key);
        }
        if (
          step.scoreWeight !== undefined &&
          (!isFiniteNumber(step.scoreWeight) || step.scoreWeight < 0)
        ) {
          errors.push(`${path}.scoreWeight must be a non-negative finite number`);
        }
        if (step.scoreWeight !== undefined && step.category === undefined) {
          errors.push(`${path}.category is required when scoreWeight is set`);
        }
        if (
          step.expected !== undefined &&
          step.expected !== null &&
          typeof step.expected !== 'string' &&
          typeof step.expected !== 'number' &&
          typeof step.expected !== 'boolean'
        ) {
          errors.push(`${path}.expected must be a scalar or null`);
        }
        if (step.category !== undefined &&
            (!isString(step.category) ||
              !errorCategories.includes(step.category as ErrorCategory))) {
          errors.push(`${path}.category is not supported`);
        }
        if (
          step.runningProcessId !== undefined &&
          step.runningProcessId !== null &&
          !isNonEmptyString(step.runningProcessId)
        ) {
          errors.push(`${path}.runningProcessId must be a non-empty string or null`);
        }
        if (step.hit !== undefined && typeof step.hit !== 'boolean') {
          errors.push(`${path}.hit must be boolean`);
        }
        if (step.frames !== undefined && !isNumberArray(step.frames)) {
          errors.push(`${path}.frames must contain non-negative integers`);
        }
        for (const field of ['evictedPage', 'pointerIndex']) {
          if (
            step[field] !== undefined &&
            step[field] !== null &&
            !isNonNegativeInteger(step[field])
          ) {
            errors.push(`${path}.${field} must be a non-negative integer or null`);
          }
        }
        if (step.explanation !== undefined && !isString(step.explanation)) {
          errors.push(`${path}.explanation must be a string`);
        }
        if (step.tags !== undefined && !isStringArray(step.tags)) {
          errors.push(`${path}.tags must be an array of strings`);
        }
      });
    }
  }
}

function isPartialReference(
  value: unknown,
): value is NonNullable<QuestionTicketBase['partialReference']> {
  const errors: string[] = [];
  validatePartialReference(value, errors);
  return errors.length === 0;
}

function isQuestionTicketBase(
  value: unknown,
): value is Record<string, unknown> & QuestionTicketBase {
  if (!isRecord(value)) return false;
  return value.schemaVersion === 1 &&
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.title) &&
    (value.category === 'CPU Scheduling' ||
      value.category === 'Page Replacement') &&
    (value.difficulty === 'base' || value.difficulty === 'exam') &&
    isNonEmptyString(value.seed) &&
    isNonEmptyString(value.generatorVersion) &&
    (value.source === 'verified-bank' ||
      value.source === 'seeded' ||
      value.source === 'user-authored') &&
    (value.verification === 'verified' ||
      value.verification === 'unverified') &&
    ((value.source === 'verified-bank' && value.verification === 'verified') ||
      (value.source !== 'verified-bank' &&
        value.verification === 'unverified')) &&
    isStringArray(value.tags) &&
    (value.partialReference === undefined ||
      isPartialReference(value.partialReference));
}

function isCpuQuestionInput(value: unknown): value is CpuQuestionInput {
  if (
    !isRecord(value) ||
    !Array.isArray(value.processes) ||
    value.processes.length === 0 ||
    !isString(value.algorithm) ||
    !algorithms.includes(value.algorithm as AlgorithmType)
  ) {
    return false;
  }
  const ids = new Set<string>();
  const processesValid = value.processes.every((process) => {
    if (
      !isRecord(process) ||
      !isNonEmptyString(process.id) ||
      ids.has(process.id) ||
      !isNonNegativeInteger(process.arrivalTime) ||
      !isNonNegativeInteger(process.burstTime) ||
      (process.priority !== undefined && !isFiniteNumber(process.priority))
    ) {
      return false;
    }
    ids.add(process.id);
    return true;
  });
  return processesValid &&
    (value.algorithm !== 'RR' ||
      (Number.isInteger(value.quantum) &&
        typeof value.quantum === 'number' &&
        value.quantum >= 1)) &&
    (value.quantum === undefined ||
      (Number.isInteger(value.quantum) &&
        typeof value.quantum === 'number' &&
        value.quantum >= 1)) &&
    (value.tieBreakingRule === undefined ||
      (isString(value.tieBreakingRule) &&
        tieBreakingRules.includes(value.tieBreakingRule as TieBreakingRule))) &&
    (value.priorityOrder === undefined ||
      (isString(value.priorityOrder) &&
        priorityOrders.includes(value.priorityOrder as PriorityOrder))) &&
    (value.preemptive === undefined ||
      typeof value.preemptive === 'boolean');
}

function isPageQuestionInput(value: unknown): value is PageQuestionInput {
  return isRecord(value) &&
    Array.isArray(value.referenceString) &&
    value.referenceString.length > 0 &&
    value.referenceString.every(isNonNegativeInteger) &&
    Number.isInteger(value.frameCount) &&
    typeof value.frameCount === 'number' &&
    value.frameCount >= 1 &&
    isString(value.algorithm) &&
    pageAlgorithms.includes(value.algorithm as PageReplacementAlgorithm);
}

export function validateQuestionTicket(
  value: unknown,
): QuestionTicketValidation {
  const errors: string[] = [];
  if (!isRecord(value)) {
    return { valid: false, errors: ['Ticket must be a JSON object'] };
  }

  if (value.schemaVersion !== 1) {
    errors.push('schemaVersion must be 1');
  }
  if (!isNonEmptyString(value.id)) errors.push('id must be a non-empty string');
  if (!isNonEmptyString(value.title)) errors.push('title must be a non-empty string');
  if (
    value.category !== 'CPU Scheduling' &&
    value.category !== 'Page Replacement'
  ) {
    errors.push('category must be CPU Scheduling or Page Replacement');
  }
  if (value.difficulty !== 'base' && value.difficulty !== 'exam') {
    errors.push('difficulty must be base or exam');
  }
  if (!isNonEmptyString(value.seed)) errors.push('seed must be a non-empty string');
  if (!isNonEmptyString(value.generatorVersion)) {
    errors.push('generatorVersion must be a non-empty string');
  }
  if (
    value.source !== 'verified-bank' &&
    value.source !== 'seeded' &&
    value.source !== 'user-authored'
  ) {
    errors.push('source must be verified-bank, seeded, or user-authored');
  }
  if (
    value.verification !== 'verified' &&
    value.verification !== 'unverified'
  ) {
    errors.push('verification must be verified or unverified');
  }
  if (
    (value.source === 'verified-bank' && value.verification !== 'verified') ||
    (value.source !== 'verified-bank' && value.verification !== 'unverified')
  ) {
    errors.push('Only verified-bank tickets may be marked verified');
  }
  if (!isStringArray(value.tags)) errors.push('tags must be an array of strings');

  if (!isRecord(value.input)) {
    errors.push('input must be an object');
  } else if (value.category === 'CPU Scheduling') {
    if (!Array.isArray(value.input.processes) || value.input.processes.length === 0) {
      errors.push('input.processes must contain at least one process');
    } else {
      const ids = new Set<string>();
      value.input.processes.forEach((process, index) => {
        const path = `input.processes[${index}]`;
        if (!isRecord(process)) {
          errors.push(`${path} must be an object`);
          return;
        }
        if (!isNonEmptyString(process.id)) {
          errors.push(`${path}.id must be a non-empty string`);
        } else if (ids.has(process.id)) {
          errors.push(`${path}.id must be unique (${process.id})`);
        } else {
          ids.add(process.id);
        }
        if (!isNonNegativeInteger(process.arrivalTime)) {
          errors.push(`${path}.arrivalTime must be a non-negative integer`);
        }
        if (!isNonNegativeInteger(process.burstTime)) {
          errors.push(`${path}.burstTime must be a non-negative integer`);
        }
        if (
          process.priority !== undefined &&
          !isFiniteNumber(process.priority)
        ) {
          errors.push(`${path}.priority must be finite`);
        }
      });
    }
    if (
      !isString(value.input.algorithm) ||
      !algorithms.includes(value.input.algorithm as AlgorithmType)
    ) {
      errors.push('input.algorithm is not a supported CPU algorithm');
    }
    if (
      value.input.algorithm === 'RR' &&
      (!Number.isInteger(value.input.quantum) ||
        typeof value.input.quantum !== 'number' ||
        value.input.quantum < 1)
    ) {
      errors.push('input.quantum must be a positive integer for Round Robin');
    }
    if (
      value.input.quantum !== undefined &&
      (!Number.isInteger(value.input.quantum) ||
        typeof value.input.quantum !== 'number' ||
        value.input.quantum < 1)
    ) {
      errors.push('input.quantum must be a positive integer');
    }
    if (
      value.input.tieBreakingRule !== undefined &&
      (!isString(value.input.tieBreakingRule) ||
        !tieBreakingRules.includes(value.input.tieBreakingRule as TieBreakingRule))
    ) {
      errors.push('input.tieBreakingRule is not supported');
    }
    if (
      value.input.priorityOrder !== undefined &&
      (!isString(value.input.priorityOrder) ||
        !priorityOrders.includes(value.input.priorityOrder as PriorityOrder))
    ) {
      errors.push('input.priorityOrder is not supported');
    }
    if (
      value.input.preemptive !== undefined &&
      typeof value.input.preemptive !== 'boolean'
    ) {
      errors.push('input.preemptive must be boolean');
    }
  } else if (value.category === 'Page Replacement') {
    if (!Array.isArray(value.input.referenceString) ||
        value.input.referenceString.length === 0 ||
        !value.input.referenceString.every(isNonNegativeInteger)) {
      errors.push('input.referenceString must contain at least one non-negative integer');
    }
    if (
      !Number.isInteger(value.input.frameCount) ||
      typeof value.input.frameCount !== 'number' ||
      value.input.frameCount < 1
    ) {
      errors.push('input.frameCount must be a positive integer');
    }
    if (
      !isString(value.input.algorithm) ||
      !pageAlgorithms.includes(value.input.algorithm as PageReplacementAlgorithm)
    ) {
      errors.push('input.algorithm is not a supported page algorithm');
    }
  }

  if (value.partialReference !== undefined) {
    validatePartialReference(value.partialReference, errors);
  }

  if (errors.length > 0) return { valid: false, errors };
  if (!isQuestionTicketBase(value)) {
    return {
      valid: false,
      errors: ['Ticket does not match the Question Bank schema'],
    };
  }
  if (
    value.category === 'CPU Scheduling' &&
    isCpuQuestionInput(value.input)
  ) {
    return {
      valid: true,
      ticket: {
        ...value,
        category: 'CPU Scheduling',
        input: value.input,
      },
    };
  }
  if (
    value.category === 'Page Replacement' &&
    isPageQuestionInput(value.input)
  ) {
    return {
      valid: true,
      ticket: {
        ...value,
        category: 'Page Replacement',
        input: value.input,
      },
    };
  }
  return {
    valid: false,
    errors: ['Ticket input does not match its category'],
  };
}
