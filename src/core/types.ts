export interface ProcessInput {
  id: string;
  arrivalTime: number;
  burstTime: number;
  priority?: number;
}

export type AlgorithmType = 'FCFS' | 'SJF' | 'SRTF' | 'RR' | 'Priority';

export type TieBreakingRule = 'arrival_first' | 'requeue_first';

export type PriorityOrder = 'lower_is_higher' | 'higher_is_higher';

export interface TickEvent {
  tick: number;
  runningProcessId: string | null;
  readyQueue: string[];
  arrivedThisTick: string[];
  completedThisTick: string[];
  preemptedProcessId: string | null;
  reason: string;
}

export interface TraceStep extends TickEvent {}

export interface GanttSegment {
  processId: string | null;
  start: number;
  end: number;
}

export interface ProcessMetrics {
  id: string;
  arrivalTime: number;
  burstTime: number;
  completionTime: number;
  turnaroundTime: number;
  waitingTime: number;
  responseTime: number;
}

export interface SimulationResult {
  ganttSegments: GanttSegment[];
  trace: TraceStep[];
  metrics: ProcessMetrics[];
  averages: {
    avgWaiting: number;
    avgTurnaround: number;
    avgResponse: number;
  };
}

export type PageReplacementAlgorithm =
  | 'FIFO'
  | 'LRU'
  | 'Optimal'
  | 'Clock';

export interface PageReplacementTraceStep {
  step: number;
  page: number;
  frames: number[];
  hit: boolean;
  fault: boolean;
  evictedPage: number | null;
  pointerIndex: number | null;
  reason: string;
}

export interface PageReplacementResult {
  trace: PageReplacementTraceStep[];
  totalRequests: number;
  pageFaults: number;
  pageHits: number;
  hitRatio: number;
  faultRate: number;
}

export interface PageReplacementConfig {
  referenceString: number[];
  frameCount: number;
  algorithm: PageReplacementAlgorithm;
}
