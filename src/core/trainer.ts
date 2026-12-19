import { simulateCpuScheduling } from './cpuScheduling';
import { simulatePageReplacement } from './pageReplacement';
import { gradeStepCandidates } from './advancedGrading';
import type {
  AlgorithmType,
  GanttSegment,
  PageReplacementAlgorithm,
  PageReplacementResult,
  ProcessInput,
  ProcessMetrics,
  SimulationResult,
  TieBreakingRule,
} from './types';
import type { StepCandidate } from './advancedGrading';
import type { GradingReport } from './gradingTypes';

export type TrainerTopic = 'CPU Scheduling' | 'Page Replacement';
export type TrainerDifficulty = 'base' | 'exam';

export interface CpuAnswer {
  metrics: Array<Partial<ProcessMetrics>>;
  avgWaiting?: number;
  avgTurnaround?: number;
  executionOrder?: Array<string | null | undefined>;
  ganttSegments?: GanttSegment[];
}

export interface PageAnswer {
  pageFaults?: number;
  pageHits?: number;
  steps?: Array<'H' | 'F' | undefined>;
  framesAfter?: Array<number[] | null | undefined>;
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
  gradingReport: GradingReport;
  ganttDiagnostics: GanttIntervalDiagnostics | null;
}

export interface PageCheckResult {
  fields: FieldStatus[];
  correctFields: number;
  totalFields: number;
  firstMismatchStep: number | null;
  reason: string | null;
  reference: PageReplacementResult;
  gradingReport: GradingReport;
}

export interface GanttIntervalDiagnostics {
  expectedIntervals: GanttSegment[];
  submittedIntervals: GanttSegment[];
  expectedContextSwitchTicks: number[];
  submittedContextSwitchTicks: number[];
  intervalsMatch: boolean;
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

export function normalizeGanttToTicks(
  segments: GanttSegment[],
): Array<string | null> {
  for (const segment of segments) {
    if (
      !Number.isInteger(segment.start) ||
      !Number.isInteger(segment.end) ||
      segment.start < 0 ||
      segment.end < segment.start
    ) {
      throw new RangeError('Gantt intervals must use non-negative integer ticks');
    }
  }

  const end = segments.reduce((latest, segment) => Math.max(latest, segment.end), 0);
  const ticks: Array<string | null> = Array(end).fill(null);
  const occupied = Array(end).fill(false) as boolean[];

  for (const segment of segments) {
    for (let tick = segment.start; tick < segment.end; tick += 1) {
      if (occupied[tick]) {
        throw new RangeError(`Overlapping Gantt intervals at tick ${tick}`);
      }
      occupied[tick] = true;
      ticks[tick] = segment.processId;
    }
  }

  return ticks;
}

function intervalsFromTicks(
  ticks: Array<string | null>,
): GanttSegment[] {
  const intervals: GanttSegment[] = [];
  ticks.forEach((processId, tick) => {
    const previous = intervals.at(-1);
    if (previous?.processId === processId && previous.end === tick) {
      previous.end += 1;
    } else {
      intervals.push({ processId, start: tick, end: tick + 1 });
    }
  });
  return intervals;
}

function contextSwitchTicks(ticks: Array<string | null>): number[] {
  return ticks.flatMap((processId, tick) =>
    tick > 0 && processId !== ticks[tick - 1] ? [tick] : [],
  );
}

function equalNumberArrays(
  left: number[] | null | undefined,
  right: number[] | null | undefined,
): boolean {
  return Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((value, index) => value === right[index]);
}

function equalIntervals(
  left: GanttSegment[],
  right: GanttSegment[],
): boolean {
  return left.length === right.length &&
    left.every((segment, index) =>
      segment.processId === right[index].processId &&
      segment.start === right[index].start &&
      segment.end === right[index].end,
    );
}

export function checkCpuAnswer(
  ticket: CpuTicket,
  answer: CpuAnswer,
): CpuCheckResult {
  const fields: FieldStatus[] = [];
  const gradingCandidates: StepCandidate<Map<string, number>>[] = [];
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
      gradingCandidates.push({
        stepIndex: findCpuMismatchTick(ticket.reference, expected.id),
        referenceStepIndex: findCpuMismatchTick(ticket.reference, expected.id),
        field: `${expected.id}.${metric.label}`,
        category: 'metric',
        expected: metric.expected,
        actual: Number.isFinite(metric.actual) ? metric.actual! : null,
        missing: metric.actual === undefined || !Number.isFinite(metric.actual),
        compare: () => {
          if (metric.actual === metric.expected) return 'exact';
          return correct ? 'equivalent' : 'mismatch';
        },
        createsDivergentState: false,
        reason: explanation,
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
    gradingCandidates.push({
      stepIndex: Math.max(0, ticket.reference.trace.length - 1),
      referenceStepIndex: Math.max(0, ticket.reference.trace.length - 1),
      field: average.label,
      category: 'aggregate',
      expected: Number(average.expected.toFixed(2)),
      actual: Number.isFinite(average.actual) ? average.actual! : null,
      missing: average.actual === undefined || !Number.isFinite(average.actual),
      compare: () => {
        if (average.actual === average.expected) return 'exact';
        return correct ? 'equivalent' : 'mismatch';
      },
      createsDivergentState: false,
      reason: correct
        ? `${average.label} рассчитано верно`
        : `${average.label} = ${average.expected.toFixed(2)} с точностью до 0.01`,
    });
  }

  const submittedExecutionOrder =
    answer.executionOrder ??
    (answer.ganttSegments
      ? normalizeGanttToTicks(answer.ganttSegments)
      : undefined);

  if (submittedExecutionOrder) {
    const expectedTicks = normalizeGanttToTicks(ticket.reference.ganttSegments);
    const maxLength = Math.max(
      expectedTicks.length,
      submittedExecutionOrder.length,
    );
    const remainingBefore = new Map(
      ticket.processes.map((process) => [process.id, process.burstTime]),
    );
    let studentStateKnown = true;
    let studentCanonicalPrefix = true;
    const tickStatuses: boolean[] = [];

    for (let tick = 0; tick < maxLength; tick += 1) {
      const expected = expectedTicks[tick];
      const actual = submittedExecutionOrder[tick];
      const hasExpected = tick < expectedTicks.length;
      const hasActual =
        tick < submittedExecutionOrder.length && actual !== undefined;
      const correct = hasExpected && hasActual && actual === expected;
      tickStatuses.push(correct);
      const stateBefore = new Map(remainingBefore);
      const processById = new Map(
        ticket.processes.map((process) => [process.id, process]),
      );
      const actualProcess = actual == null ? undefined : processById.get(actual);
      gradingCandidates.push({
        stepIndex: tick,
        referenceStepIndex: tick,
        field: `Gantt · тик ${tick}`,
        category: 'execution_tick',
        expected: hasExpected ? expected ?? 'IDLE' : null,
        actual: hasActual ? actual ?? 'IDLE' : null,
        missing: !hasActual,
        compare: () =>
          correct
            ? 'exact'
            : 'mismatch',
        stateBefore: studentStateKnown ? stateBefore : null,
        counterfactualCheck: (studentState) => {
          if (!studentState) return 'inconclusive';
          if (actual == null) {
            const runnable = ticket.processes.some(
              (process) =>
                process.arrivalTime <= tick &&
                (studentState.get(process.id) ?? 0) > 0,
            );
            return runnable ? 'failed' : 'passed';
          }
          if (
            !actualProcess ||
            actualProcess.arrivalTime > tick ||
            (studentState.get(actual) ?? 0) <= 0
          ) {
            return 'failed';
          }
          return 'inconclusive';
        },
        createsDivergentState: true,
        stateMatchesReference:
          studentCanonicalPrefix && actual === expected && hasExpected,
        reason: hasExpected
          ? ticket.reference.trace[tick]?.reason ?? 'Тик отсутствует в эталонной трассе'
          : 'Лишний тик после завершения эталонной трассы',
      });
      fields.push({
        field: `Gantt · тик ${tick}`,
        correct,
        expected: hasExpected ? expected ?? 'IDLE' : '—',
        actual: hasActual ? actual ?? 'IDLE' : null,
        explanation: hasExpected
          ? ticket.reference.trace[tick]?.reason ?? 'Тик отсутствует в эталонной трассе'
          : 'Лишний тик после завершения эталонной трассы',
      });

      if (typeof actual === 'string') {
        remainingBefore.set(
          actual,
          (remainingBefore.get(actual) ?? 0) - 1,
        );
      }
      if (!hasActual) studentStateKnown = false;
      if (!correct) studentCanonicalPrefix = false;
    }

    const firstWrongTick = tickStatuses.findIndex((status) => !status);
    if (firstWrongTick >= 0 && firstMismatchTick === null) {
      firstMismatchTick = firstWrongTick;
      reason = ticket.reference.trace[firstWrongTick]?.reason ??
        'В эталонной трассе нет такого тика';
    }
  }

  const gradingReport = gradeStepCandidates(
    'cpu_scheduling',
    gradingCandidates,
  );
  const expectedTicks = normalizeGanttToTicks(ticket.reference.ganttSegments);
  const submittedTicks =
  submittedExecutionOrder?.length === expectedTicks.length &&
  submittedExecutionOrder.every((tick) => tick !== undefined)
    ? submittedExecutionOrder as Array<string | null>
    : null;
  const expectedIntervals = ticket.reference.ganttSegments;
  const submittedIntervals = answer.ganttSegments ??
  (submittedTicks ? intervalsFromTicks(submittedTicks) : []);
  const ganttDiagnostics = submittedExecutionOrder
    ? {
        expectedIntervals,
        submittedIntervals,
        expectedContextSwitchTicks: contextSwitchTicks(expectedTicks),
        submittedContextSwitchTicks: submittedTicks
          ? contextSwitchTicks(submittedTicks)
          : [],
        intervalsMatch: equalIntervals(
          expectedIntervals,
          submittedIntervals,
        ),
      }
    : null;

  const correctFields = fields.filter((field) => field.correct).length;
  return {
    fields,
    correctFields,
    totalFields: fields.length,
    firstMismatchTick,
    reason,
    reference: ticket.reference,
    gradingReport,
    ganttDiagnostics,
  };
}

export function checkPageAnswer(
  ticket: PageTicket,
  answer: PageAnswer,
): PageCheckResult {
  const fields: FieldStatus[] = [];
  const gradingCandidates: StepCandidate<number[]>[] = [];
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
  gradingCandidates.push({
    stepIndex: Math.max(0, ticket.reference.trace.length - 1),
    referenceStepIndex: Math.max(0, ticket.reference.trace.length - 1),
    field: 'Page Faults',
    category: 'aggregate',
    expected: ticket.reference.pageFaults,
    actual: answer.pageFaults ?? null,
    missing: answer.pageFaults === undefined,
    compare: () => (faultCorrect ? 'exact' : 'mismatch'),
    createsDivergentState: false,
    reason: faultCorrect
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
  gradingCandidates.push({
    stepIndex: Math.max(0, ticket.reference.trace.length - 1),
    referenceStepIndex: Math.max(0, ticket.reference.trace.length - 1),
    field: 'Page Hits',
    category: 'aggregate',
    expected: ticket.reference.pageHits,
    actual: answer.pageHits ?? null,
    missing: answer.pageHits === undefined,
    compare: () => (hitCorrect ? 'exact' : 'mismatch'),
    createsDivergentState: false,
    reason: hitCorrect
      ? 'Количество hits рассчитано верно'
      : `Правильное количество page hits: ${ticket.reference.pageHits}`,
  });

  let studentFrames: number[] | null = [];
  let studentStateMatchesReference = true;
  ticket.reference.trace.forEach((step, index) => {
    const expected = step.hit ? 'H' : 'F';
    const actual = answer.steps?.[index];
    const framesAfter = answer.framesAfter?.[index];
    const hasFrameSnapshot = Array.isArray(framesAfter);
    const invalidFrameSnapshot = framesAfter === null;
    const correct = actual === expected &&
      !invalidFrameSnapshot &&
      (!hasFrameSnapshot || equalNumberArrays(framesAfter, step.frames));
    const explanation = correct
      ? `Обращение к странице ${step.page}: ${expected}`
      : `${step.reason} (ожидалось ${expected}, получено ${actual ?? '—'})`;

    fields.push({
      field: `Шаг ${index + 1}`,
      correct,
      expected,
      actual: actual ?? null,
      explanation,
    });

    if (!correct && firstMismatchStep === null) {
      firstMismatchStep = step.step;
      reason = step.reason;
    }

    const stateBefore = studentFrames ? [...studentFrames] : null;
    let stateAfter: number[] | null = null;
    let stateMatchesReference = false;
    if (hasFrameSnapshot) {
      stateAfter = [...framesAfter];
      stateMatchesReference = studentStateMatchesReference &&
        equalNumberArrays(stateAfter, step.frames);
    } else if (invalidFrameSnapshot) {
      stateAfter = null;
    } else if (stateBefore && actual === 'H' && stateBefore.includes(step.page)) {
      stateAfter = [...stateBefore];
      stateMatchesReference = studentStateMatchesReference &&
        equalNumberArrays(stateAfter, step.frames);
    } else if (
      stateBefore &&
      actual === 'F' &&
      !stateBefore.includes(step.page) &&
      stateBefore.length < ticket.frameCount
    ) {
      stateAfter = [...stateBefore, step.page];
      stateMatchesReference = studentStateMatchesReference &&
        equalNumberArrays(stateAfter, step.frames);
    } else if (correct && studentStateMatchesReference) {
      stateAfter = [...step.frames];
      stateMatchesReference = true;
    }

    gradingCandidates.push({
      stepIndex: step.step,
      referenceStepIndex: step.step,
      field: `Шаг ${index + 1}`,
      category: hasFrameSnapshot || invalidFrameSnapshot
        ? 'frame_state'
        : 'page_outcome',
      expected,
      actual: actual ?? null,
      missing: actual === undefined || invalidFrameSnapshot,
      compare: () => (correct ? 'exact' : 'mismatch'),
      stateBefore,
      counterfactualCheck: (previousFrames) => {
        if (!previousFrames) return 'inconclusive';
        const hitFromStudentState = previousFrames.includes(step.page);
        if ((actual === 'H') !== hitFromStudentState) return 'failed';
        if (invalidFrameSnapshot) return 'failed';
        if (!hasFrameSnapshot) {
          return actual === 'H' ||
            previousFrames.length < ticket.frameCount
            ? 'passed'
            : 'inconclusive';
        }
        return checkFrameTransition(
          previousFrames,
          framesAfter,
          step.page,
          actual === 'H',
          ticket.frameCount,
        );
      },
      createsDivergentState: stateAfter
        ? !stateMatchesReference
        : !correct,
      stateMatchesReference,
      reason: explanation,
    });

    if (stateAfter) {
      studentFrames = stateAfter;
      studentStateMatchesReference = stateMatchesReference;
    } else {
      studentFrames = null;
      studentStateMatchesReference = false;
    }
  });

  const correctFields = fields.filter((field) => field.correct).length;
  return {
    fields,
    correctFields,
    totalFields: fields.length,
    firstMismatchStep,
    reason,
    reference: ticket.reference,
    gradingReport: gradeStepCandidates(
      'page_replacement',
      gradingCandidates,
    ),
  };
}

export function checkExerciseAnswer(
  ticket: CpuTicket,
  answer: CpuAnswer,
): CpuCheckResult;
export function checkExerciseAnswer(
  ticket: PageTicket,
  answer: PageAnswer,
): PageCheckResult;
export function checkExerciseAnswer(
  ticket: TrainerTicket,
  answer: CpuAnswer | PageAnswer,
): CpuCheckResult | PageCheckResult {
  if (ticket.topic === 'CPU Scheduling') {
    if (!('metrics' in answer)) {
      throw new TypeError('CPU Scheduling answer must include a metrics array');
    }
    return checkCpuAnswer(ticket, answer);
  }
  if ('metrics' in answer) {
    throw new TypeError('Page Replacement answer cannot contain CPU metrics');
  }
  return checkPageAnswer(ticket, answer);
}

function checkFrameTransition(
  previousFrames: number[],
  framesAfter: number[] | null | undefined,
  page: number,
  hit: boolean,
  frameCount: number,
): 'passed' | 'failed' | 'inconclusive' {
  if (
    !Array.isArray(framesAfter) ||
    framesAfter.length > frameCount ||
    framesAfter.some((frame) => !Number.isInteger(frame) || frame < 0) ||
    new Set(framesAfter).size !== framesAfter.length ||
    !framesAfter.includes(page)
  ) {
    return 'failed';
  }

  const previousHasPage = previousFrames.includes(page);
  if (hit) {
    return previousHasPage &&
      previousFrames.length === framesAfter.length &&
      previousFrames.every((frame, index) => frame === framesAfter[index])
      ? 'passed'
      : 'failed';
  }
  if (previousHasPage) return 'failed';

  if (previousFrames.length < frameCount) {
    return framesAfter.length === previousFrames.length + 1 &&
      previousFrames.every((frame) => framesAfter.includes(frame))
      ? 'passed'
      : 'failed';
  }

  return framesAfter.length === frameCount &&
    previousFrames.filter((frame) => framesAfter.includes(frame)).length ===
      frameCount - 1
    ? 'inconclusive'
    : 'failed';
}
