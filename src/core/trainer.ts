import { simulateCpuScheduling } from './cpuScheduling';
import { simulatePageReplacement } from './pageReplacement';
import type {
  AlgorithmType,
  PageReplacementAlgorithm,
  PageReplacementResult,
  ProcessInput,
  ProcessMetrics,
  SimulationResult,
  TieBreakingRule,
} from './types';

export type TrainerTopic = 'CPU Scheduling' | 'Page Replacement';
export type TrainerDifficulty = 'base' | 'exam';

export interface CpuAnswer {
  metrics: Array<Partial<ProcessMetrics>>;
  avgWaiting?: number;
  avgTurnaround?: number;
  executionOrder?: Array<string | null>;
}

export interface PageAnswer {
  pageFaults?: number;
  pageHits?: number;
  steps?: Array<'H' | 'F'>;
}

export interface FieldStatus {
  field: string;
  correct: boolean;
  expected: string | number;
  actual: string | number | null;
  explanation: string;
}

export interface CpuCheckResult {
  fields: FieldStatus[];
  correctFields: number;
  totalFields: number;
  firstMismatchTick: number | null;
  reason: string | null;
  reference: SimulationResult;
}

export interface PageCheckResult {
  fields: FieldStatus[];
  correctFields: number;
  totalFields: number;
  firstMismatchStep: number | null;
  reason: string | null;
  reference: PageReplacementResult;
}

export interface CpuTicket {
  topic: 'CPU Scheduling';
  difficulty: TrainerDifficulty;
  processes: ProcessInput[];
  algorithm: AlgorithmType;
  quantum: number;
  tieBreakingRule: TieBreakingRule;
  reference: SimulationResult;
}

export interface PageTicket {
  topic: 'Page Replacement';
  difficulty: TrainerDifficulty;
  referenceString: number[];
  frameCount: number;
  algorithm: PageReplacementAlgorithm;
  reference: PageReplacementResult;
}

export type TrainerTicket = CpuTicket | PageTicket;

function randomInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function pick<T>(values: T[], rng: () => number): T {
  return values[Math.floor(rng() * values.length)];
}

export function generateTrainerTicket(
  topic: 'CPU Scheduling',
  difficulty: TrainerDifficulty,
  rng?: () => number,
): CpuTicket;
export function generateTrainerTicket(
  topic: 'Page Replacement',
  difficulty: TrainerDifficulty,
  rng?: () => number,
): PageTicket;
export function generateTrainerTicket(
  topic: TrainerTopic,
  difficulty: TrainerDifficulty,
  rng?: () => number,
): TrainerTicket;

export function generateTrainerTicket(
  topic: TrainerTopic,
  difficulty: TrainerDifficulty,
  rng: () => number = Math.random,
): TrainerTicket {
  if (topic === 'Page Replacement') {
    const algorithms: PageReplacementAlgorithm[] =
      difficulty === 'exam'
        ? ['FIFO', 'LRU', 'Optimal', 'Clock']
        : ['FIFO', 'LRU', 'Optimal'];
    const length = difficulty === 'exam' ? randomInt(rng, 9, 12) : randomInt(rng, 6, 9);
    const pageLimit = difficulty === 'exam' ? 5 : 4;
    const referenceString = Array.from(
      { length },
      () => randomInt(rng, 0, pageLimit),
    );
    const frameCount = difficulty === 'exam'
      ? randomInt(rng, 3, 4)
      : randomInt(rng, 2, 3);
    const algorithm = pick(algorithms, rng);
    const reference = simulatePageReplacement({
      referenceString,
      frameCount,
      algorithm,
    });

    return {
      topic,
      difficulty,
      referenceString,
      frameCount,
      algorithm,
      reference,
    };
  }

  const count = difficulty === 'exam'
    ? randomInt(rng, 4, 5)
    : randomInt(rng, 3, 4);
  const processes: ProcessInput[] = Array.from({ length: count }, (_, index) => ({
    id: `P${index + 1}`,
    arrivalTime: randomInt(rng, 0, difficulty === 'exam' ? 5 : 3),
    burstTime: randomInt(rng, 1, difficulty === 'exam' ? 8 : 6),
    priority: randomInt(rng, 1, 5),
  }));
  const algorithm = pick<AlgorithmType>(
    difficulty === 'exam'
      ? ['FCFS', 'SJF', 'SRTF', 'RR', 'Priority']
      : ['FCFS', 'SJF', 'RR'],
    rng,
  );
  const quantum = randomInt(rng, 1, difficulty === 'exam' ? 3 : 2);
  const tieBreakingRule: TieBreakingRule =
    rng() >= 0.5 ? 'arrival_first' : 'requeue_first';
  const reference = simulateCpuScheduling(processes, {
    algorithm,
    quantum,
    preemptive: algorithm === 'SRTF' || algorithm === 'Priority',
    tieBreakingRule,
    priorityOrder: 'lower_is_higher',
  });

  return {
    topic,
    difficulty,
    processes,
    algorithm,
    quantum,
    tieBreakingRule,
    reference,
  };
}

function nearlyEqual(actual: number | undefined, expected: number): boolean {
  return actual !== undefined && Math.abs(actual - expected) <= 0.01;
}

function findCpuMismatchTick(
  reference: SimulationResult,
  metricId: string,
): number {
  const metric = reference.metrics.find((item) => item.id === metricId);
  if (!metric) return 0;

  const completionTick = reference.trace.find(
    (step) => step.completedThisTick.includes(metricId),
  )?.tick;
  if (completionTick !== undefined) return completionTick;

  return reference.trace.find((step) =>
    step.runningProcessId === metricId,
  )?.tick ?? 0;
}

export function checkCpuAnswer(
  ticket: CpuTicket,
  answer: CpuAnswer,
): CpuCheckResult {
  const fields: FieldStatus[] = [];
  let firstMismatchTick: number | null = null;
  let reason: string | null = null;

  for (const expected of ticket.reference.metrics) {
    const actual = answer.metrics.find((metric) => metric.id === expected.id);
    const metricsToCheck: Array<{
      key: 'ct' | 'completionTime' | 'turnaroundTime' | 'waitingTime' | 'responseTime';
      label: 'CT' | 'TAT' | 'WT' | 'RT';
      expected: number;
      actual: number | undefined;
    }> = [
      {
        key: 'completionTime',
        label: 'CT',
        expected: expected.completionTime,
        actual: actual?.completionTime,
      },
      {
        key: 'turnaroundTime',
        label: 'TAT',
        expected: expected.turnaroundTime,
        actual: actual?.turnaroundTime,
      },
      {
        key: 'waitingTime',
        label: 'WT',
        expected: expected.waitingTime,
        actual: actual?.waitingTime,
      },
      {
        key: 'responseTime',
        label: 'RT',
        expected: expected.responseTime,
        actual: actual?.responseTime,
      },
    ];

    for (const metric of metricsToCheck) {
      const correct = nearlyEqual(metric.actual, metric.expected);
      let explanation = '';
      if (!correct) {
        const formulas: Record<string, string> = {
          CT: `Время завершения процесса ${expected.id} равно ${expected.completionTime}`,
          TAT: `TAT = CT - AT = ${expected.completionTime} - ${expected.arrivalTime} = ${expected.turnaroundTime}`,
          WT: `WT = TAT - BT = ${expected.turnaroundTime} - ${expected.burstTime} = ${expected.waitingTime}`,
          RT: `RT = FirstStart - AT = первое начало процесса минус ${expected.arrivalTime} = ${expected.responseTime}`,
        };
        explanation = formulas[metric.label];
      } else {
        explanation = `${metric.label} процесса ${expected.id} рассчитан верно`;
      }

      fields.push({
        field: `${expected.id}.${metric.label}`,
        correct,
        expected: metric.expected,
        actual: metric.actual ?? null,
        explanation,
      });

      if (!correct && firstMismatchTick === null) {
        firstMismatchTick = findCpuMismatchTick(ticket.reference, expected.id);
        reason =
          ticket.reference.trace.find((step) =>
            step.completedThisTick.includes(expected.id),
          )?.reason ??
          ticket.reference.trace[firstMismatchTick]?.reason ??
          explanation;
      }
    }
  }

  const averageChecks: Array<{
    field: 'avgWaiting' | 'avgTurnaround';
    label: string;
    actual: number | undefined;
    expected: number;
  }> = [
    {
      field: 'avgWaiting',
      label: 'Avg WT',
      actual: answer.avgWaiting,
      expected: ticket.reference.averages.avgWaiting,
    },
    {
      field: 'avgTurnaround',
      label: 'Avg TAT',
      actual: answer.avgTurnaround,
      expected: ticket.reference.averages.avgTurnaround,
    },
  ];

  for (const average of averageChecks) {
    const correct = nearlyEqual(average.actual, average.expected);
    fields.push({
      field: average.label,
      correct,
      expected: Number(average.expected.toFixed(2)),
      actual: average.actual ?? null,
      explanation: correct
        ? `${average.label} рассчитано верно`
        : `${average.label} = ${average.expected.toFixed(2)} с точностью до 0.01`,
    });
  }

  if (answer.executionOrder) {
    const expectedOrder = ticket.reference.ganttSegments
      .filter((segment, index, segments) =>
        index === 0 || segment.processId !== segments[index - 1].processId,
      )
      .map((segment) => segment.processId)
      .filter((id): id is string => id !== null);
    const correct = answer.executionOrder.every(
      (id, index) => id === expectedOrder[index],
    ) && answer.executionOrder.length === expectedOrder.length;
    fields.push({
      field: 'Порядок выполнения',
      correct,
      expected: expectedOrder.join(' → '),
      actual: answer.executionOrder.join(' → ') || null,
      explanation: correct
        ? 'Порядок выполнения совпадает'
        : `Правильный порядок выполнения: ${expectedOrder.join(' → ')}`,
    });
  }

  const correctFields = fields.filter((field) => field.correct).length;
  return {
    fields,
    correctFields,
    totalFields: fields.length,
    firstMismatchTick,
    reason,
    reference: ticket.reference,
  };
}

export function checkPageAnswer(
  ticket: PageTicket,
  answer: PageAnswer,
): PageCheckResult {
  const fields: FieldStatus[] = [];
  let firstMismatchStep: number | null = null;
  let reason: string | null = null;

  const faultCorrect = answer.pageFaults === ticket.reference.pageFaults;
  fields.push({
    field: 'Page Faults',
    correct: faultCorrect,
    expected: ticket.reference.pageFaults,
    actual: answer.pageFaults ?? null,
    explanation: faultCorrect
      ? 'Количество faults рассчитано верно'
      : `Правильное количество page faults: ${ticket.reference.pageFaults}`,
  });

  const hitCorrect = answer.pageHits === ticket.reference.pageHits;
  fields.push({
    field: 'Page Hits',
    correct: hitCorrect,
    expected: ticket.reference.pageHits,
    actual: answer.pageHits ?? null,
    explanation: hitCorrect
      ? 'Количество hits рассчитано верно'
      : `Правильное количество page hits: ${ticket.reference.pageHits}`,
  });

  if (answer.steps) {
    ticket.reference.trace.forEach((step, index) => {
      const expected = step.hit ? 'H' : 'F';
      const actual = answer.steps?.[index];
      const correct = actual === expected;
      fields.push({
        field: `Шаг ${index + 1}`,
        correct,
        expected,
        actual: actual ?? null,
        explanation: correct
          ? `Обращение к странице ${step.page}: ${expected}`
          : `${step.reason} (ожидалось ${expected}, получено ${actual ?? '—'})`,
      });

      if (!correct && firstMismatchStep === null) {
        firstMismatchStep = step.step;
        reason = step.reason;
      }
    });
  }

  const correctFields = fields.filter((field) => field.correct).length;
  return {
    fields,
    correctFields,
    totalFields: fields.length,
    firstMismatchStep,
    reason,
    reference: ticket.reference,
  };
}
