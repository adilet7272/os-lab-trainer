import { simulateCpuScheduling } from '../cpuScheduling';
import { simulatePageReplacement } from '../pageReplacement';
import {
  generateTrainerTicket,
  type TrainerTicket,
} from '../trainer';
import { validateQuestionTicket } from './validate';
import type {
  QuestionBankTicket,
  QuestionCategory,
  QuestionDifficulty,
  QuestionTicketValidation,
} from './types';

export const QUESTION_BANK_GENERATOR_VERSION = 'seeded-v1';

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createSeededRandom(seed: string): () => number {
  let state = hashSeed(seed);
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function seededTicketId(
  category: QuestionCategory,
  difficulty: QuestionDifficulty,
  seed: string,
): string {
  const categoryId = category === 'CPU Scheduling' ? 'cpu' : 'memory';
  return `seed-${categoryId}-${difficulty}-${hashSeed(seed).toString(16)}`;
}

export function generateSeededQuestionTicket(
  category: QuestionCategory,
  difficulty: QuestionDifficulty,
  seed: string,
): QuestionBankTicket {
  const normalizedSeed = seed.trim();
  if (!normalizedSeed) {
    throw new RangeError('Seed must not be empty');
  }

  const generated = generateTrainerTicket(
    category,
    difficulty,
    createSeededRandom(normalizedSeed),
  );
  const base = {
    schemaVersion: 1 as const,
    id: seededTicketId(category, difficulty, normalizedSeed),
    title: `${generated.topic} · ${generated.algorithm}`,
    category,
    difficulty,
    seed: normalizedSeed,
    generatorVersion: QUESTION_BANK_GENERATOR_VERSION,
    source: 'seeded' as const,
    verification: 'unverified' as const,
    tags: ['seeded', category === 'CPU Scheduling' ? 'cpu' : 'memory'],
  };
  const ticket: QuestionBankTicket =
    generated.topic === 'CPU Scheduling'
      ? {
          ...base,
          category: 'CPU Scheduling',
          tags: [...base.tags, generated.algorithm.toLowerCase()],
          input: {
            processes: generated.processes.map((process) => ({ ...process })),
            algorithm: generated.algorithm,
            quantum: generated.quantum,
            tieBreakingRule: generated.tieBreakingRule,
            priorityOrder: 'lower_is_higher',
            preemptive:
              generated.algorithm === 'SRTF' ||
              generated.algorithm === 'Priority',
          },
        }
      : {
          ...base,
          category: 'Page Replacement',
          tags: [...base.tags, generated.algorithm.toLowerCase()],
          input: {
            referenceString: [...generated.referenceString],
            frameCount: generated.frameCount,
            algorithm: generated.algorithm,
          },
        };

  return assertValidQuestionTicket(ticket);
}

function assertValidQuestionTicket(
  ticket: QuestionBankTicket,
): QuestionBankTicket {
  const validation = validateQuestionTicket(ticket);
  if (!validation.valid) {
    throw new Error(
      `Generated question ticket is invalid: ${validation.errors.join('; ')}`,
    );
  }
  return validation.ticket;
}

export function materializeQuestionTicket(
  ticket: QuestionBankTicket,
): TrainerTicket {
  const validated = assertValidQuestionTicket(ticket);
  if (validated.category === 'CPU Scheduling') {
    const config = {
      algorithm: validated.input.algorithm,
      quantum: validated.input.quantum ?? 1,
      preemptive:
        validated.input.preemptive ??
        (validated.input.algorithm === 'SRTF' ||
          validated.input.algorithm === 'Priority'),
      tieBreakingRule: validated.input.tieBreakingRule ?? 'arrival_first',
      priorityOrder: validated.input.priorityOrder ?? 'lower_is_higher',
    };
    return {
      topic: 'CPU Scheduling',
      difficulty: validated.difficulty,
      processes: validated.input.processes.map((process) => ({ ...process })),
      algorithm: validated.input.algorithm,
      quantum: config.quantum,
      tieBreakingRule: config.tieBreakingRule,
      reference: simulateCpuScheduling(validated.input.processes, config),
    };
  }

  return {
    topic: 'Page Replacement',
    difficulty: validated.difficulty,
    referenceString: [...validated.input.referenceString],
    frameCount: validated.input.frameCount,
    algorithm: validated.input.algorithm,
    reference: simulatePageReplacement(validated.input),
  };
}

export function importQuestionTicketJson(
  jsonText: string,
): QuestionTicketValidation {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText) as unknown;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return {
        valid: false,
        errors: [`JSON syntax error: ${error.message}`],
      };
    }
    throw error;
  }

  const validation = validateQuestionTicket(parsed);
  if (!validation.valid) return validation;

  return {
    valid: true,
    ticket: {
      ...validation.ticket,
      source: 'user-authored',
      verification: 'unverified',
    },
  };
}

export function addUserQuestionTicket(
  existing: QuestionBankTicket[],
  ticket: QuestionBankTicket,
): QuestionTicketValidation {
  const validation = validateQuestionTicket(ticket);
  if (!validation.valid) return validation;
  if (existing.some((item) => item.id === validation.ticket.id)) {
    return {
      valid: false,
      errors: [`Ticket id "${validation.ticket.id}" already exists`],
    };
  }

  return {
    valid: true,
    ticket: {
      ...validation.ticket,
      source: 'user-authored',
      verification: 'unverified',
    },
  };
}
