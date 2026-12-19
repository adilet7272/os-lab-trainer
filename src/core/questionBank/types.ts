import type {
  AlgorithmType,
  PageReplacementAlgorithm,
  PriorityOrder,
  ProcessInput,
  ProcessMetrics,
  TieBreakingRule,
} from '../types';
import type { ErrorCategory } from '../gradingTypes';

export type QuestionCategory = 'CPU Scheduling' | 'Page Replacement';
export type QuestionDifficulty = 'base' | 'exam';
export type QuestionTicketSource =
  | 'verified-bank'
  | 'seeded'
  | 'user-authored';
export type QuestionVerification = 'verified' | 'unverified';

export interface CpuQuestionInput {
  processes: ProcessInput[];
  algorithm: AlgorithmType;
  quantum?: number;
  tieBreakingRule?: TieBreakingRule;
  priorityOrder?: PriorityOrder;
  preemptive?: boolean;
}

export interface PageQuestionInput {
  referenceString: number[];
  frameCount: number;
  algorithm: PageReplacementAlgorithm;
}

export interface QuestionStepReference {
  stepIndex: number;
  scoreWeight?: number;
  expected?: string | number | boolean | null;
  category?: ErrorCategory;
  runningProcessId?: string | null;
  hit?: boolean;
  frames?: number[];
  evictedPage?: number | null;
  pointerIndex?: number | null;
  explanation?: string;
  tags?: string[];
}

export interface PartialQuestionReference {
  processMetrics?: Array<Partial<ProcessMetrics>>;
  averages?: {
    avgWaiting?: number;
    avgTurnaround?: number;
    avgResponse?: number;
  };
  pageMetrics?: {
    pageFaults?: number;
    pageHits?: number;
    hitRatio?: number;
    faultRate?: number;
  };
  steps?: QuestionStepReference[];
}

export interface QuestionTicketBase {
  schemaVersion: 1;
  id: string;
  title: string;
  category: QuestionCategory;
  difficulty: QuestionDifficulty;
  seed: string;
  generatorVersion: string;
  source: QuestionTicketSource;
  verification: QuestionVerification;
  tags: string[];
  partialReference?: PartialQuestionReference;
}

export interface CpuQuestionTicket extends QuestionTicketBase {
  category: 'CPU Scheduling';
  input: CpuQuestionInput;
}

export interface PageQuestionTicket extends QuestionTicketBase {
  category: 'Page Replacement';
  input: PageQuestionInput;
}

export type QuestionBankTicket = CpuQuestionTicket | PageQuestionTicket;

export type QuestionTicketValidation =
  | { valid: true; ticket: QuestionBankTicket }
  | { valid: false; errors: string[] };
