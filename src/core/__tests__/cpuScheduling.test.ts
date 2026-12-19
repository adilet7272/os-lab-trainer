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
});
