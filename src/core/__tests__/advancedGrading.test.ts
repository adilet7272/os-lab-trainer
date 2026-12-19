import { describe, expect, it } from 'vitest';

import { gradeStepCandidates } from '../advancedGrading';
import {
  checkCpuAnswer,
  checkPageAnswer,
  generateTrainerTicket,
  normalizeGanttToTicks,
} from '../trainer';
import { simulateCpuScheduling } from '../cpuScheduling';
import { simulatePageReplacement } from '../pageReplacement';
import type { CpuTicket, PageTicket } from '../trainer';

describe('Advanced exercise grading', () => {
  it('awards full credit to a counterfactually correct cascade', () => {
    const report = gradeStepCandidates('page_replacement', [
      {
        stepIndex: 0,
        field: 'root',
        category: 'frame_state',
        expected: '[3, 2]',
        actual: '[1, 3]',
        compare: () => 'mismatch',
        createsDivergentState: true,
        counterfactualCheck: () => 'passed',
        reason: 'Different eviction created a new state',
      },
      {
        stepIndex: 1,
        field: 'next',
        category: 'page_outcome',
        expected: 'F',
        actual: 'H',
        compare: () => 'mismatch',
        stateBefore: [1, 3],
        counterfactualCheck: (frames) =>
          frames?.includes(1) ? 'passed' : 'failed',
        createsDivergentState: true,
        reason: 'Page 1 is present in the learner state',
      },
    ]);

    expect(report.steps[0].verdict).toBe('root_cause_error');
    expect(report.steps[1]).toMatchObject({
      verdict: 'cascading_error',
      rootCauseStepIndex: 0,
      cascadeDepth: 1,
      earnedScore: 1,
    });
    expect(report.earnedScore).toBe(1);
    expect(report.possibleScore).toBe(2);
  });

  it('separates independent errors, missing answers, and ungraded downstream work', () => {
    const report = gradeStepCandidates('cpu_scheduling', [
      {
        stepIndex: 0,
        field: 'correct',
        category: 'metric',
        expected: 4,
        actual: 4,
        compare: () => 'exact',
        reason: 'Correct',
      },
      {
        stepIndex: 1,
        field: 'independent',
        category: 'metric',
        expected: 5,
        actual: 7,
        compare: () => 'mismatch',
        counterfactualCheck: () => 'failed',
        reason: 'Incorrect value',
      },
      {
        stepIndex: 2,
        field: 'missing root',
        category: 'execution_tick',
        expected: 'P1',
        actual: null,
        missing: true,
        compare: () => 'mismatch',
        createsDivergentState: true,
        reason: 'No tick answer',
      },
      {
        stepIndex: 3,
        field: 'downstream',
        category: 'execution_tick',
        expected: 'P2',
        actual: 'P1',
        compare: () => 'mismatch',
        stateBefore: null,
        counterfactualCheck: () => 'inconclusive',
        createsDivergentState: true,
        reason: 'The preceding state is unknown',
      },
    ]);

    expect(report.steps.map((step) => step.verdict)).toEqual([
      'exact_match',
      'independent_error',
      'missing_or_incomplete',
      'ungraded_downstream',
    ]);
    expect(report.steps[3].rootCauseStepIndex).toBe(2);
    expect(report.excludedScoreWeight).toBe(1);
    expect(report.earnedScore).toBe(1);
  });

  it('normalizes split Gantt blocks per tick and preserves idle ticks', () => {
    expect(normalizeGanttToTicks([
      { processId: 'P1', start: 0, end: 1 },
      { processId: 'P1', start: 1, end: 2 },
      { processId: 'P2', start: 4, end: 5 },
    ])).toEqual(['P1', 'P1', null, null, 'P2']);
  });

  it('grades CPU Gantt entries per tick, including idle', () => {
    const ticket = generateTrainerTicket(
      'CPU Scheduling',
      'base',
      () => 0.25,
    ) as CpuTicket;
    const executionOrder = normalizeGanttToTicks(
      ticket.reference.ganttSegments,
    );
    const result = checkCpuAnswer(ticket, {
      metrics: ticket.reference.metrics,
      avgWaiting: ticket.reference.averages.avgWaiting,
      avgTurnaround: ticket.reference.averages.avgTurnaround,
      executionOrder,
    });

    expect(result.ganttDiagnostics?.intervalsMatch).toBe(true);
    expect(
      result.gradingReport.steps
        .filter((step) => step.category === 'execution_tick')
        .every((step) => step.verdict === 'exact_match'),
    ).toBe(true);
  });

  it('ignores adjacent same-process Gantt block boundaries in the primary score', () => {
    const processes = [{ id: 'P1', arrivalTime: 0, burstTime: 4 }];
    const reference = simulateCpuScheduling(processes, { algorithm: 'FCFS' });
    const ticket: CpuTicket = {
      topic: 'CPU Scheduling',
      difficulty: 'base',
      processes,
      algorithm: 'FCFS',
      quantum: 1,
      tieBreakingRule: 'arrival_first',
      reference,
    };
    const result = checkCpuAnswer(ticket, {
      metrics: reference.metrics,
      avgWaiting: reference.averages.avgWaiting,
      avgTurnaround: reference.averages.avgTurnaround,
      ganttSegments: [
        { processId: 'P1', start: 0, end: 2 },
        { processId: 'P1', start: 2, end: 4 },
      ],
    });

    expect(
      result.gradingReport.steps
        .filter((step) => step.category === 'execution_tick')
        .every((step) => step.verdict === 'exact_match'),
    ).toBe(true);
    expect(result.ganttDiagnostics?.intervalsMatch).toBe(false);
  });

  it('marks answers within CPU metric tolerance as equivalent matches', () => {
    const ticket = generateTrainerTicket(
      'CPU Scheduling',
      'base',
      () => 0.25,
    ) as CpuTicket;
    const metric = ticket.reference.metrics[0];
    const result = checkCpuAnswer(ticket, {
      metrics: [{
        ...metric,
        completionTime: metric.completionTime + 0.005,
      }],
      avgWaiting: ticket.reference.averages.avgWaiting,
      avgTurnaround: ticket.reference.averages.avgTurnaround,
    });

    expect(
      result.gradingReport.steps.find(
        (step) => step.field === `${metric.id}.CT`,
      )?.verdict,
    ).toBe('equivalent_match');
  });

  it('recognizes a page replacement cascade from the submitted frame state', () => {
    const reference = simulatePageReplacement({
      referenceString: [1, 2, 3, 1],
      frameCount: 2,
      algorithm: 'FIFO',
    });
    const ticket: PageTicket = {
      topic: 'Page Replacement',
      difficulty: 'base',
      referenceString: [1, 2, 3, 1],
      frameCount: 2,
      algorithm: 'FIFO',
      reference,
    };
    const report = checkPageAnswer(ticket, {
      pageFaults: 3,
      pageHits: 1,
      steps: ['F', 'F', 'F', 'H'],
      framesAfter: [[1], [1, 2], [1, 3], [1, 3]],
    }).gradingReport;
    const pageSteps = report.steps.filter(
      (step) => step.category === 'frame_state' ||
        step.category === 'page_outcome',
    );

    expect(pageSteps[2]).toMatchObject({
      verdict: 'root_cause_error',
      rootCauseStepIndex: 2,
      earnedScore: 0,
    });
    expect(pageSteps[3]).toMatchObject({
      verdict: 'cascading_error',
      rootCauseStepIndex: 2,
      cascadeDepth: 1,
      earnedScore: 1,
    });
  });
});
