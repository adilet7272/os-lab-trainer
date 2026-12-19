import { describe, expect, it } from 'vitest';

import {
  addUserQuestionTicket,
  checkQuestionAnswer,
  generateSeededQuestionTicket,
  getVerifiedQuestionTickets,
  importQuestionTicketJson,
  materializeQuestionTicket,
  validateQuestionTicket,
} from '../index';
import { checkExerciseAnswer } from '../../trainer';
import type { CpuQuestionTicket, QuestionBankTicket } from '../types';

describe('EGR6301 Question Bank', () => {
  it('reproduces seeded tickets and traces deterministically', () => {
    const first = generateSeededQuestionTicket(
      'CPU Scheduling',
      'exam',
      'exam-seed-6301',
    );
    const second = generateSeededQuestionTicket(
      'CPU Scheduling',
      'exam',
      'exam-seed-6301',
    );

    expect(second).toEqual(first);
    expect(
      materializeQuestionTicket(second),
    ).toEqual(materializeQuestionTicket(first));
    const firstMemory = generateSeededQuestionTicket(
      'Page Replacement',
      'exam',
      'memory-seed-6301',
    );
    const secondMemory = generateSeededQuestionTicket(
      'Page Replacement',
      'exam',
      'memory-seed-6301',
    );
    expect(secondMemory).toEqual(firstMemory);
    expect(
      materializeQuestionTicket(secondMemory),
    ).toEqual(materializeQuestionTicket(firstMemory));
  });

  it('ships validated CPU and memory starter questions, including Belady', () => {
    const tickets = getVerifiedQuestionTickets();
    const validations = tickets.map(validateQuestionTicket);

    expect(tickets.length).toBeGreaterThanOrEqual(4);
    expect(validations.every((result) => result.valid)).toBe(true);
    for (const ticket of tickets) {
      expect(materializeQuestionTicket(ticket).reference).toBeDefined();
    }
    expect(
      tickets.some((ticket) =>
        ticket.category === 'Page Replacement' &&
        ticket.tags.includes('belady-anomaly'),
      ),
    ).toBe(true);
  });

  it('rejects invalid input with actionable schema paths', () => {
    const generated = generateSeededQuestionTicket(
      'CPU Scheduling',
      'base',
      'bad-ticket-seed',
    );
    if (generated.category !== 'CPU Scheduling') {
      throw new Error('Expected generated CPU Scheduling ticket');
    }
    const ticket: CpuQuestionTicket = generated;
    const invalid: QuestionBankTicket = {
      ...ticket,
      input: {
        ...ticket.input,
        algorithm: 'RR',
        quantum: 0,
        processes: [
          { id: 'P1', arrivalTime: -1, burstTime: 2 },
          { id: 'P1', arrivalTime: 0, burstTime: 1 },
        ],
      },
    };
    const result = validateQuestionTicket(invalid);

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors).toContain(
        'input.quantum must be a positive integer for Round Robin',
      );
      expect(result.errors).toContain(
        'input.processes[0].arrivalTime must be a non-negative integer',
      );
      expect(result.errors).toContain(
        'input.processes[1].id must be unique (P1)',
      );
    }

    const invalidReference = validateQuestionTicket({
      ...ticket,
      partialReference: {
        steps: [{
          stepIndex: -1,
          scoreWeight: -2,
          category: 'not-a-category',
        }],
      },
    });
    expect(invalidReference.valid).toBe(false);
    if (!invalidReference.valid) {
      expect(invalidReference.errors).toContain(
        'partialReference.steps[0].stepIndex must be a non-negative integer',
      );
      expect(invalidReference.errors).toContain(
        'partialReference.steps[0].scoreWeight must be a non-negative finite number',
      );
    }

    const ambiguousWeight = validateQuestionTicket({
      ...ticket,
      partialReference: {
        steps: [{ stepIndex: 0, scoreWeight: 2 }],
      },
    });
    expect(ambiguousWeight.valid).toBe(false);
    if (!ambiguousWeight.valid) {
      expect(ambiguousWeight.errors).toContain(
        'partialReference.steps[0].category is required when scoreWeight is set',
      );
    }
  });

  it('validates partial grading references and uses their score weights', () => {
    const generated = generateSeededQuestionTicket(
      'Page Replacement',
      'base',
      'partial-reference-seed',
    );
    if (generated.category !== 'Page Replacement') {
      throw new Error('Expected generated Page Replacement ticket');
    }
    const question: QuestionBankTicket = {
      ...generated,
      partialReference: {
        steps: [{
          stepIndex: 0,
          category: 'page_outcome',
          scoreWeight: 3,
          hit: false,
          frames: [generated.input.referenceString[0]],
        }],
      },
    };
    const materialized = materializeQuestionTicket(question);
    if (materialized.topic !== 'Page Replacement') {
      throw new Error('Expected a page replacement trainer ticket');
    }
    const answer = {
      pageFaults: materialized.reference.pageFaults,
      pageHits: materialized.reference.pageHits,
      steps: materialized.reference.trace.map((step) =>
        step.hit ? 'H' as const : 'F' as const,
      ),
    };
    const result = checkQuestionAnswer(question, answer);
    const firstStep = result.gradingReport.steps.find(
      (step) => step.category === 'page_outcome' && step.stepIndex === 0,
    );

    expect(firstStep).toMatchObject({
      verdict: 'exact_match',
      scoreWeight: 3,
      earnedScore: 3,
    });
    expect(result.gradingReport.earnedScore).toBeGreaterThan(0);
  });

  it('uses the existing exercise checker for generated tickets', () => {
    const question = generateSeededQuestionTicket(
      'CPU Scheduling',
      'base',
      'compatibility-seed',
    );
    const ticket = materializeQuestionTicket(question);
    if (ticket.topic !== 'CPU Scheduling') {
      throw new Error('Expected a CPU Scheduling trainer ticket');
    }
    const answer = {
      metrics: ticket.reference.metrics,
      avgWaiting: ticket.reference.averages.avgWaiting,
      avgTurnaround: ticket.reference.averages.avgTurnaround,
    };

    expect(checkQuestionAnswer(question, answer).gradingReport).toEqual(
      checkExerciseAnswer(ticket, answer).gradingReport,
    );
  });

  it('imports user tickets as unverified and reports malformed JSON', () => {
    const source = getVerifiedQuestionTickets()[0];
    const imported = importQuestionTicketJson(JSON.stringify(source));
    const malformed = importQuestionTicketJson('{');

    expect(imported.valid).toBe(true);
    if (imported.valid) {
      expect(imported.ticket.source).toBe('user-authored');
      expect(imported.ticket.verification).toBe('unverified');
      expect(addUserQuestionTicket([], imported.ticket).valid).toBe(true);
      expect(
        addUserQuestionTicket([imported.ticket], imported.ticket),
      ).toMatchObject({
        valid: false,
        errors: [`Ticket id "${imported.ticket.id}" already exists`],
      });
    }
    expect(malformed.valid).toBe(false);
    if (!malformed.valid) {
      expect(malformed.errors[0]).toContain('JSON syntax error');
    }
  });
});
