import { describe, expect, it } from 'vitest';

import {
  checkCpuAnswer,
  checkPageAnswer,
  generateTrainerTicket,
} from '../trainer';
import type { CpuTicket, PageTicket } from '../trainer';

describe('Trainer core', () => {
  it('generates valid CPU and page tickets', () => {
    const cpu = generateTrainerTicket('CPU Scheduling', 'exam', () => 0.42);
    const page = generateTrainerTicket('Page Replacement', 'base', () => 0.42);

    expect(cpu.topic).toBe('CPU Scheduling');
    expect(cpu.reference.trace.length).toBeGreaterThan(0);
    expect(page.topic).toBe('Page Replacement');
    expect(page.reference.totalRequests).toBeGreaterThan(0);
  });

  it('accepts a fully correct CPU answer', () => {
    const ticket = generateTrainerTicket(
      'CPU Scheduling',
      'base',
      () => 0.25,
    ) as CpuTicket;
    const result = checkCpuAnswer(ticket, {
      metrics: ticket.reference.metrics,
      avgWaiting: ticket.reference.averages.avgWaiting,
      avgTurnaround: ticket.reference.averages.avgTurnaround,
    });

    expect(result.correctFields).toBe(result.totalFields);
    expect(result.firstMismatchTick).toBeNull();
  });

  it('finds the first CPU mismatch tick and explanation', () => {
    const ticket = generateTrainerTicket(
      'CPU Scheduling',
      'exam',
      () => 0.2,
    ) as CpuTicket;
    const metric = ticket.reference.metrics[0];
    const result = checkCpuAnswer(ticket, {
      metrics: [
        { id: metric.id, completionTime: metric.completionTime + 100 },
      ],
    });

    expect(result.firstMismatchTick).not.toBeNull();
    expect(result.reason).toBeTruthy();
  });

  it('accepts a fully correct page answer', () => {
    const ticket = generateTrainerTicket(
      'Page Replacement',
      'exam',
      () => 0.25,
    ) as PageTicket;
    const steps = ticket.reference.trace.map((step) => (step.hit ? 'H' : 'F') as 'H' | 'F');
    const result = checkPageAnswer(ticket, {
      pageFaults: ticket.reference.pageFaults,
      pageHits: ticket.reference.pageHits,
      steps,
    });

    expect(result.correctFields).toBe(result.totalFields);
    expect(result.firstMismatchStep).toBeNull();
  });

  it('finds the first wrong page step and returns its reason', () => {
    const ticket = generateTrainerTicket(
      'Page Replacement',
      'exam',
      () => 0.25,
    ) as PageTicket;
    const steps = ticket.reference.trace.map((step) => (step.hit ? 'H' : 'F') as 'H' | 'F');
    if (steps.length > 0) {
      steps[0] = steps[0] === 'H' ? 'F' : 'H';
    }
    const result = checkPageAnswer(ticket, { steps });

    expect(result.firstMismatchStep).toBe(0);
    expect(result.reason).toContain('Страница');
  });
});
