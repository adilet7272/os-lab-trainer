import { describe, expect, it } from 'vitest';

import {
  fcfs,
  priorityScheduling,
  roundRobin,
  sjf,
  simulateCpuScheduling,
  srtf,
} from '../cpuScheduling';
import type { ProcessInput } from '../types';

const processes: ProcessInput[] = [
  { id: 'P1', arrivalTime: 0, burstTime: 5, priority: 2 },
  { id: 'P2', arrivalTime: 1, burstTime: 3, priority: 1 },
  { id: 'P3', arrivalTime: 2, burstTime: 1, priority: 3 },
];

describe('CPU scheduling core', () => {
  it('returns an empty result for empty input', () => {
    const result = simulateCpuScheduling([], { algorithm: 'FCFS' });

    expect(result.ganttSegments).toEqual([]);
    expect(result.trace).toEqual([]);
    expect(result.metrics).toEqual([]);
    expect(result.averages).toEqual({
      avgWaiting: 0,
      avgTurnaround: 0,
      avgResponse: 0,
    });
  });

  it('traces idle ticks before a process arrives', () => {
    const result = fcfs([{ id: 'P1', arrivalTime: 2, burstTime: 2 }]);

    expect(result.trace.slice(0, 2).map((step) => step.runningProcessId)).toEqual([
      null,
      null,
    ]);
    expect(result.trace[0].reason).toContain('простаивает');
    expect(result.trace[2].runningProcessId).toBe('P1');
  });

  it('handles identical arrival times in FCFS', () => {
    const result = fcfs([
      { id: 'A', arrivalTime: 0, burstTime: 2 },
      { id: 'B', arrivalTime: 0, burstTime: 1 },
    ]);

    expect(result.ganttSegments.map((segment) => segment.processId)).toEqual([
      'A',
      'B',
    ]);
    expect(result.metrics.map((metric) => metric.id)).toEqual(['A', 'B']);
  });

  it('calculates FCFS metrics and formulas', () => {
    const result = fcfs(processes);
    const p1 = result.metrics.find((metric) => metric.id === 'P1')!;

    expect(p1).toMatchObject({
      completionTime: 5,
      turnaroundTime: 5,
      waitingTime: 0,
      responseTime: 0,
    });
  });

  it('keeps metric formulas consistent across every scheduling algorithm', () => {
    const algorithms = ['FCFS', 'SJF', 'SRTF', 'RR', 'Priority'] as const;

    for (const algorithm of algorithms) {
      const result = simulateCpuScheduling(processes, {
        algorithm,
        quantum: 2,
        preemptive: true,
        tieBreakingRule: 'arrival_first',
        priorityOrder: 'lower_is_higher',
      });

      for (const metric of result.metrics) {
        const firstStart = result.trace.find(
          (step) => step.runningProcessId === metric.id,
        )!.tick;
        expect(metric.turnaroundTime).toBe(
          metric.completionTime - metric.arrivalTime,
        );
        expect(metric.waitingTime).toBe(
          metric.turnaroundTime - metric.burstTime,
        );
        expect(metric.responseTime).toBe(firstStart - metric.arrivalTime);
      }
    }
  });

  it('matches the demonstration results for every algorithm', () => {
    const cases = [
      {
        algorithm: 'FCFS',
        segments: [['P1', 0, 5], ['P2', 5, 8], ['P3', 8, 9]],
        metrics: [[5, 5, 0, 0], [8, 7, 4, 4], [9, 7, 6, 6]],
        averages: [10 / 3, 19 / 3, 10 / 3],
      },
      {
        algorithm: 'SJF',
        segments: [['P1', 0, 5], ['P3', 5, 6], ['P2', 6, 9]],
        metrics: [[5, 5, 0, 0], [9, 8, 5, 5], [6, 4, 3, 3]],
        averages: [8 / 3, 17 / 3, 8 / 3],
      },
      {
        algorithm: 'SRTF',
        segments: [['P1', 0, 1], ['P2', 1, 2], ['P3', 2, 3], ['P2', 3, 5], ['P1', 5, 9]],
        metrics: [[9, 9, 4, 0], [5, 4, 1, 0], [3, 1, 0, 0]],
        averages: [5 / 3, 14 / 3, 0],
      },
      {
        algorithm: 'RR',
        segments: [['P1', 0, 2], ['P2', 2, 4], ['P3', 4, 5], ['P1', 5, 7], ['P2', 7, 8], ['P1', 8, 9]],
        metrics: [[9, 9, 4, 0], [8, 7, 4, 1], [5, 3, 2, 2]],
        averages: [10 / 3, 19 / 3, 1],
      },
      {
        algorithm: 'Priority',
        segments: [['P1', 0, 1], ['P2', 1, 4], ['P1', 4, 8], ['P3', 8, 9]],
        metrics: [[8, 8, 3, 0], [4, 3, 0, 0], [9, 7, 6, 6]],
        averages: [3, 6, 2],
      },
    ] as const;

    for (const testCase of cases) {
      const result = simulateCpuScheduling(processes, {
        algorithm: testCase.algorithm,
        quantum: 2,
        preemptive: true,
        tieBreakingRule: 'arrival_first',
        priorityOrder: 'lower_is_higher',
      });

      expect(result.ganttSegments.map(({ processId, start, end }) => [
        processId,
        start,
        end,
      ])).toEqual(testCase.segments);
      expect(result.metrics.map((metric) => [
        metric.completionTime,
        metric.turnaroundTime,
        metric.waitingTime,
        metric.responseTime,
      ])).toEqual(testCase.metrics);
      expect(result.averages.avgWaiting).toBeCloseTo(testCase.averages[0]);
      expect(result.averages.avgTurnaround).toBeCloseTo(testCase.averages[1]);
      expect(result.averages.avgResponse).toBeCloseTo(testCase.averages[2]);
    }
  });

  it('records SRTF context switches at the preemption boundaries', () => {
    const result = srtf([
      { id: 'P1', arrivalTime: 0, burstTime: 4 },
      { id: 'P2', arrivalTime: 1, burstTime: 1 },
    ]);

    expect(result.ganttSegments).toEqual([
      { processId: 'P1', start: 0, end: 1 },
      { processId: 'P2', start: 1, end: 2 },
      { processId: 'P1', start: 2, end: 5 },
    ]);
    expect(result.metrics).toMatchObject([
      {
        id: 'P1',
        completionTime: 5,
        turnaroundTime: 5,
        waitingTime: 1,
        responseTime: 0,
      },
      {
        id: 'P2',
        completionTime: 2,
        turnaroundTime: 1,
        waitingTime: 0,
        responseTime: 0,
      },
    ]);
  });

  it('completes zero-burst processes at arrival without extending the Gantt chart', () => {
    const result = fcfs([{ id: 'Z', arrivalTime: 2, burstTime: 0 }]);

    expect(result.metrics).toMatchObject([
      {
        id: 'Z',
        completionTime: 2,
        turnaroundTime: 0,
        waitingTime: 0,
        responseTime: 0,
      },
    ]);
    expect(result.ganttSegments).toEqual([
      { processId: null, start: 0, end: 2 },
    ]);
    expect(result.trace.at(-1)).toMatchObject({
      tick: 2,
      completedThisTick: ['Z'],
    });
  });

  it('runs non-preemptive SJF', () => {
    const result = sjf([
      { id: 'P1', arrivalTime: 0, burstTime: 7 },
      { id: 'P2', arrivalTime: 2, burstTime: 4 },
      { id: 'P3', arrivalTime: 4, burstTime: 1 },
    ]);

    expect(result.ganttSegments.map((segment) => segment.processId)).toEqual([
      'P1',
      'P3',
      'P2',
    ]);
  });

  it('runs SRTF and records preemption', () => {
    const result = srtf([
      { id: 'P1', arrivalTime: 0, burstTime: 8 },
      { id: 'P2', arrivalTime: 1, burstTime: 4 },
      { id: 'P3', arrivalTime: 2, burstTime: 2 },
    ]);

    const preemption = result.trace.find((step) => step.preemptedProcessId);
    expect(preemption?.preemptedProcessId).toBe('P1');
    expect(preemption?.runningProcessId).toBe('P2');
  });

  it('runs Round Robin with a positive quantum', () => {
    const result = roundRobin(
      [
        { id: 'P1', arrivalTime: 0, burstTime: 5 },
        { id: 'P2', arrivalTime: 1, burstTime: 3 },
      ],
      2,
    );

    expect(result.metrics.find((metric) => metric.id === 'P1')?.completionTime).toBe(8);
    expect(result.metrics.find((metric) => metric.id === 'P2')?.completionTime).toBe(7);
  });

  it('makes arrivals and requeued processes observable under RR tie-breaking', () => {
    const input = [
      { id: 'P1', arrivalTime: 0, burstTime: 2 },
      { id: 'P2', arrivalTime: 1, burstTime: 1 },
    ];

    const arrivalsFirst = roundRobin(input, 1, 'arrival_first');
    const requeueFirst = roundRobin(input, 1, 'requeue_first');

    expect(arrivalsFirst.trace[1].runningProcessId).toBe('P2');
    expect(requeueFirst.trace[1].runningProcessId).toBe('P1');
  });

  it('runs non-preemptive Priority and supports higher/lower priority order', () => {
    const lowerIsHigher = priorityScheduling(processes, false, 'lower_is_higher');
    const higherIsHigher = priorityScheduling(processes, false, 'higher_is_higher');

    expect(lowerIsHigher.ganttSegments.map((segment) => segment.processId)).toEqual([
      'P1',
      'P2',
      'P3',
    ]);
    expect(higherIsHigher.ganttSegments.map((segment) => segment.processId)).toEqual([
      'P1',
      'P3',
      'P2',
    ]);
  });

  it('runs preemptive Priority and records the preemption', () => {
    const result = priorityScheduling(
      [
        { id: 'P1', arrivalTime: 0, burstTime: 5, priority: 10 },
        { id: 'P2', arrivalTime: 1, burstTime: 3, priority: 1 },
      ],
      true,
      'lower_is_higher',
    );

    expect(result.trace.find((step) => step.preemptedProcessId)?.preemptedProcessId).toBe(
      'P1',
    );
  });

  it('rejects invalid RR quantum', () => {
    expect(() => roundRobin([], 0)).toThrow('Quantum');
  });

  it('validates duplicate ids and invalid times', () => {
    expect(() =>
      fcfs([
        { id: 'A', arrivalTime: 0, burstTime: 1 },
        { id: 'A', arrivalTime: 1, burstTime: 1 },
      ]),
    ).toThrow('Duplicate process id');
    expect(() => fcfs([{ id: 'A', arrivalTime: -1, burstTime: 1 }])).toThrow(
      'non-negative',
    );
  });

  it('rejects fractional times because scheduling traces use whole ticks', () => {
    expect(() =>
      fcfs([{ id: 'P1', arrivalTime: 0.5, burstTime: 1 }]),
    ).toThrow('Arrival time must be a non-negative integer');
    expect(() =>
      fcfs([{ id: 'P1', arrivalTime: 0, burstTime: 1.5 }]),
    ).toThrow('Burst time must be a non-negative integer');
  });
});
