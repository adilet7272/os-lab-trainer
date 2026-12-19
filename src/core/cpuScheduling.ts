import type {
  AlgorithmType,
  GanttSegment,
  PriorityOrder,
  ProcessInput,
  ProcessMetrics,
  SimulationResult,
  TieBreakingRule,
  TraceStep,
} from './types';

export interface CpuSchedulingConfig {
  algorithm: AlgorithmType;
  quantum?: number;
  preemptive?: boolean;
  tieBreakingRule?: TieBreakingRule;
  priorityOrder?: PriorityOrder;
}

interface ProcessState {
  id: string;
  arrivalTime: number;
  burstTime: number;
  priority: number;
  remaining: number;
  firstStart: number | null;
  completionTime: number | null;
  index: number;
}

function validateProcesses(processes: ProcessInput[]): ProcessState[] {
  const ids = new Set<string>();

  return processes.map((process, index) => {
    if (!process.id) {
      throw new RangeError('Process id must not be empty');
    }
    if (ids.has(process.id)) {
      throw new RangeError(`Duplicate process id: ${process.id}`);
    }
    ids.add(process.id);
    if (!Number.isInteger(process.arrivalTime) || process.arrivalTime < 0) {
      throw new RangeError(
        `Arrival time must be a non-negative integer: ${process.id}`,
      );
    }
    if (!Number.isInteger(process.burstTime) || process.burstTime < 0) {
      throw new RangeError(
        `Burst time must be a non-negative integer: ${process.id}`,
      );
    }
    if (process.priority !== undefined && !Number.isFinite(process.priority)) {
      throw new RangeError(`Priority must be finite: ${process.id}`);
    }

    return {
      id: process.id,
      arrivalTime: process.arrivalTime,
      burstTime: process.burstTime,
      priority: process.priority ?? 0,
      remaining: process.burstTime,
      firstStart: null,
      completionTime: null,
      index,
    };
  });
}

function average(values: number[]): number {
  return values.length === 0
    ? 0
    : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function buildResult(
  processes: ProcessState[],
  ganttSegments: GanttSegment[],
  trace: TraceStep[],
): SimulationResult {
  const metrics: ProcessMetrics[] = processes.map((process) => {
    if (process.completionTime === null) {
      throw new Error(`Process did not complete: ${process.id}`);
    }

    const turnaroundTime = process.completionTime - process.arrivalTime;
    const responseTime =
      process.firstStart === null ? 0 : process.firstStart - process.arrivalTime;

    return {
      id: process.id,
      arrivalTime: process.arrivalTime,
      burstTime: process.burstTime,
      completionTime: process.completionTime,
      turnaroundTime,
      waitingTime: turnaroundTime - process.burstTime,
      responseTime,
    };
  });

  return {
    ganttSegments,
    trace,
    metrics,
    averages: {
      avgWaiting: average(metrics.map((metric) => metric.waitingTime)),
      avgTurnaround: average(metrics.map((metric) => metric.turnaroundTime)),
      avgResponse: average(metrics.map((metric) => metric.responseTime)),
    },
  };
}

function appendSegment(
  segments: GanttSegment[],
  processId: string | null,
  tick: number,
): void {
  const previous = segments.at(-1);
  if (previous?.processId === processId && previous.end === tick) {
    previous.end = tick + 1;
  } else {
    segments.push({ processId, start: tick, end: tick + 1 });
  }
}

function arrivalsAt(states: ProcessState[], tick: number): ProcessState[] {
  return states
    .filter((process) => process.arrivalTime === tick)
    .sort((a, b) => a.index - b.index);
}

function readyIds(readyQueue: ProcessState[]): string[] {
  return readyQueue.map((process) => process.id);
}

function selectShortest(states: ProcessState[]): number {
  let selectedIndex = 0;
  for (let index = 1; index < states.length; index += 1) {
    const candidate = states[index];
    const selected = states[selectedIndex];
    if (
      candidate.remaining < selected.remaining ||
      (candidate.remaining === selected.remaining &&
        (candidate.arrivalTime < selected.arrivalTime ||
          (candidate.arrivalTime === selected.arrivalTime &&
            candidate.index < selected.index)))
    ) {
      selectedIndex = index;
    }
  }
  return selectedIndex;
}

function selectPriority(
  states: ProcessState[],
  priorityOrder: PriorityOrder,
): number {
  let selectedIndex = 0;
  for (let index = 1; index < states.length; index += 1) {
    const candidate = states[index];
    const selected = states[selectedIndex];
    const stronger =
      priorityOrder === 'lower_is_higher'
        ? candidate.priority < selected.priority
        : candidate.priority > selected.priority;
    const equalPriority = candidate.priority === selected.priority;
    if (
      stronger ||
      (equalPriority &&
        (candidate.arrivalTime < selected.arrivalTime ||
          (candidate.arrivalTime === selected.arrivalTime &&
            candidate.index < selected.index)))
    ) {
      selectedIndex = index;
    }
  }
  return selectedIndex;
}

function shouldPreemptPriority(
  running: ProcessState,
  candidate: ProcessState,
  priorityOrder: PriorityOrder,
): boolean {
  return priorityOrder === 'lower_is_higher'
    ? candidate.priority < running.priority
    : candidate.priority > running.priority;
}

function runSimulation(
  processes: ProcessInput[],
  algorithm: AlgorithmType,
  options: {
    quantum: number;
    preemptive: boolean;
    tieBreakingRule: TieBreakingRule;
    priorityOrder: PriorityOrder;
  },
): SimulationResult {
  if (!Number.isInteger(options.quantum) || options.quantum < 1) {
    throw new RangeError('Quantum must be a positive integer');
  }

  if (processes.length === 0) {
    return buildResult([], [], []);
  }

  const states = validateProcesses(processes);
  const ganttSegments: GanttSegment[] = [];
  const trace: TraceStep[] = [];
  const readyQueue: ProcessState[] = [];
  let running: ProcessState | null = null;
  let quantumUsed = 0;
  let pendingRequeue: ProcessState | null = null;
  let completedCount = 0;
  let tick = 0;
  const maxTick = Math.max(...states.map((process) => process.arrivalTime)) +
    states.reduce((sum, process) => sum + process.burstTime, 0) +
    states.length;

  while (completedCount < states.length) {
    if (tick > maxTick) {
      throw new Error('Simulation could not reach completion');
    }

    const arrivedThisTick: string[] = [];
    const completedThisTick: string[] = [];
    let preemptedProcessId: string | null = null;
    let reason = '';

    if (algorithm === 'RR' && pendingRequeue !== null) {
      const requeued = pendingRequeue;
      pendingRequeue = null;

      const arrivals = arrivalsAt(states, tick);
      if (options.tieBreakingRule === 'arrival_first') {
        for (const process of arrivals) {
          arrivedThisTick.push(process.id);
          if (process.burstTime === 0) {
            process.firstStart ??= tick;
            process.completionTime = tick;
            completedCount += 1;
            completedThisTick.push(process.id);
          } else {
            readyQueue.push(process);
          }
        }
        readyQueue.push(requeued);
      } else {
        readyQueue.push(requeued);
        for (const process of arrivals) {
          arrivedThisTick.push(process.id);
          if (process.burstTime === 0) {
            process.firstStart ??= tick;
            process.completionTime = tick;
            completedCount += 1;
            completedThisTick.push(process.id);
          } else {
            readyQueue.push(process);
          }
        }
      }
    } else {
      for (const process of arrivalsAt(states, tick)) {
        arrivedThisTick.push(process.id);
        if (process.burstTime === 0) {
          process.firstStart ??= tick;
          process.completionTime = tick;
          completedCount += 1;
          completedThisTick.push(process.id);
        } else {
          readyQueue.push(process);
        }
      }
    }

    if (algorithm === 'FCFS') {
      if (running === null && readyQueue.length > 0) {
        running = readyQueue.shift() ?? null;
        reason = `FCFS: выбран процесс ${running?.id ?? ''} — он первым поступил в Ready`;
      } else if (running !== null) {
        reason = `FCFS: продолжает выполняться процесс ${running.id}`;
      }
    } else if (algorithm === 'SJF') {
      if (running === null && readyQueue.length > 0) {
        const selected = selectShortest(readyQueue);
        running = readyQueue.splice(selected, 1)[0];
        reason = `SJF: выбран процесс ${running.id} с кратчайшим burst ${running.remaining}`;
      } else if (running !== null) {
        reason = `SJF: продолжает выполняться процесс ${running.id} до завершения`;
      }
    } else if (algorithm === 'SRTF') {
      if (running !== null && readyQueue.length > 0) {
        const selected = selectShortest(readyQueue);
        const candidate = readyQueue[selected];
        if (candidate.remaining < running.remaining) {
          const oldRunning = running;
          running = readyQueue.splice(selected, 1)[0];
          readyQueue.push(oldRunning);
          preemptedProcessId = oldRunning.id;
          reason =
            `SRTF: вытеснен процесс ${oldRunning.id}; выбран ${running.id}, ` +
            `у которого осталось меньше времени (${running.remaining})`;
        } else {
          reason = `SRTF: продолжает выполняться процесс ${running.id}, его остаток (${running.remaining}) не больше остальных`;
        }
      } else if (running === null && readyQueue.length > 0) {
        const selected = selectShortest(readyQueue);
        running = readyQueue.splice(selected, 1)[0];
        reason = `SRTF: выбран процесс ${running.id} с минимальным остатком ${running.remaining}`;
      }
    } else if (algorithm === 'RR') {
      if (running === null && readyQueue.length > 0) {
        running = readyQueue.shift() ?? null;
        quantumUsed = 0;
        reason = `RR: выбран процесс ${running?.id ?? ''} из начала Ready; квант ${options.quantum}`;
      } else if (running !== null) {
        reason = `RR: продолжает выполняться процесс ${running.id}; использовано квантовых тиков ${quantumUsed + 1}/${options.quantum}`;
      }
    } else if (algorithm === 'Priority') {
      if (running !== null && options.preemptive && readyQueue.length > 0) {
        const selected = selectPriority(readyQueue, options.priorityOrder);
        const candidate = readyQueue[selected];
        if (shouldPreemptPriority(running, candidate, options.priorityOrder)) {
          const oldRunning = running;
          running = readyQueue.splice(selected, 1)[0];
          readyQueue.push(oldRunning);
          preemptedProcessId = oldRunning.id;
          reason =
            `Priority: вытеснен процесс ${oldRunning.id}; выбран ${running.id} ` +
            `с более высоким приоритетом (${running.priority})`;
        } else {
          reason = `Priority: продолжает выполняться процесс ${running.id} с текущим приоритетом ${running.priority}`;
        }
      } else if (running === null && readyQueue.length > 0) {
        const selected = selectPriority(readyQueue, options.priorityOrder);
        running = readyQueue.splice(selected, 1)[0];
        reason =
          `Priority: выбран процесс ${running.id} с приоритетом ${running.priority} ` +
          `(${options.priorityOrder})`;
      } else if (running !== null) {
        reason =
          `Priority: продолжает выполняться процесс ${running.id} до завершения ` +
          '(невытекающий режим)';
      }
    }

    if (running === null && arrivedThisTick.length === 0 && readyQueue.length === 0) {
      reason = 'Нет готовых процессов: процессор простаивает';
    } else if (running === null && readyQueue.length === 0) {
      reason = 'Процессор простаивает: процесс поступил, но burstTime равен нулю';
    }

    const completedWithoutCpuTime =
      running === null &&
      readyQueue.length === 0 &&
      completedCount === states.length;
    if (!completedWithoutCpuTime) {
      appendSegment(ganttSegments, running?.id ?? null, tick);
    }

    trace.push({
      tick,
      runningProcessId: running?.id ?? null,
      readyQueue: readyIds(readyQueue),
      arrivedThisTick,
      completedThisTick,
      preemptedProcessId,
      reason,
    });

    if (completedWithoutCpuTime) {
      break;
    }

    if (running !== null) {
      if (running.firstStart === null) {
        running.firstStart = tick;
      }
      running.remaining -= 1;

      if (algorithm === 'RR') {
        quantumUsed += 1;
      }

      if (running.remaining === 0) {
        running.completionTime = tick + 1;
        completedCount += 1;
        completedThisTick.push(running.id);
        trace[trace.length - 1].completedThisTick = [...completedThisTick];
        running = null;
        quantumUsed = 0;
      } else if (algorithm === 'RR' && quantumUsed === options.quantum) {
        pendingRequeue = running;
        running = null;
        quantumUsed = 0;
      }
    }

    tick += 1;
  }

  return buildResult(states, ganttSegments, trace);
}

export function fcfs(processes: ProcessInput[]): SimulationResult {
  return runSimulation(processes, 'FCFS', {
    quantum: 1,
    preemptive: false,
    tieBreakingRule: 'arrival_first',
    priorityOrder: 'lower_is_higher',
  });
}

export function sjf(processes: ProcessInput[]): SimulationResult {
  return runSimulation(processes, 'SJF', {
    quantum: 1,
    preemptive: false,
    tieBreakingRule: 'arrival_first',
    priorityOrder: 'lower_is_higher',
  });
}

export function srtf(processes: ProcessInput[]): SimulationResult {
  return runSimulation(processes, 'SRTF', {
    quantum: 1,
    preemptive: true,
    tieBreakingRule: 'arrival_first',
    priorityOrder: 'lower_is_higher',
  });
}

export function roundRobin(
  processes: ProcessInput[],
  quantumOrConfig: number | Partial<CpuSchedulingConfig> = 1,
  tieBreakingRule: TieBreakingRule = 'arrival_first',
): SimulationResult {
  const quantum =
    typeof quantumOrConfig === 'number'
      ? quantumOrConfig
      : quantumOrConfig.quantum ?? 1;
  const rule =
    typeof quantumOrConfig === 'number'
      ? tieBreakingRule
      : quantumOrConfig.tieBreakingRule ?? 'arrival_first';

  return runSimulation(processes, 'RR', {
    quantum,
    preemptive: true,
    tieBreakingRule: rule,
    priorityOrder: 'lower_is_higher',
  });
}

export function priorityScheduling(
  processes: ProcessInput[],
  preemptiveOrConfig:
    | boolean
    | Partial<CpuSchedulingConfig> = false,
  priorityOrder: PriorityOrder = 'lower_is_higher',
): SimulationResult {
  const preemptive =
    typeof preemptiveOrConfig === 'boolean'
      ? preemptiveOrConfig
      : preemptiveOrConfig.preemptive ?? false;
  const order =
    typeof preemptiveOrConfig === 'boolean'
      ? priorityOrder
      : preemptiveOrConfig.priorityOrder ?? 'lower_is_higher';

  return runSimulation(processes, 'Priority', {
    quantum: 1,
    preemptive,
    tieBreakingRule: 'arrival_first',
    priorityOrder: order,
  });
}

export const scheduleFCFS = fcfs;
export const scheduleSJF = sjf;
export const scheduleSRTF = srtf;
export const scheduleRoundRobin = roundRobin;
export const schedulePriority = priorityScheduling;

export function simulateCpuScheduling(
  processes: ProcessInput[],
  config: CpuSchedulingConfig,
): SimulationResult {
  switch (config.algorithm) {
    case 'FCFS':
      return fcfs(processes);
    case 'SJF':
      return sjf(processes);
    case 'SRTF':
      return srtf(processes);
    case 'RR':
      return roundRobin(processes, config);
    case 'Priority':
      return priorityScheduling(processes, config);
  }
}
