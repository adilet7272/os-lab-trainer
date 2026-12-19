import type { QuestionBankTicket } from './types';

const verifiedTickets: QuestionBankTicket[] = [
  {
    schemaVersion: 1,
    id: 'EGR6301-CPU-FCFS-001',
    title: 'FCFS: очередь с разным временем поступления',
    category: 'CPU Scheduling',
    difficulty: 'base',
    seed: 'egr6301-cpu-fcfs-001',
    generatorVersion: 'curated-v1',
    source: 'verified-bank',
    verification: 'verified',
    tags: ['cpu', 'fcfs', 'arrival-time', 'metrics'],
    input: {
      algorithm: 'FCFS',
      processes: [
        { id: 'P1', arrivalTime: 0, burstTime: 5, priority: 2 },
        { id: 'P2', arrivalTime: 1, burstTime: 3, priority: 1 },
        { id: 'P3', arrivalTime: 2, burstTime: 1, priority: 3 },
      ],
    },
  },
  {
    schemaVersion: 1,
    id: 'EGR6301-CPU-RR-002',
    title: 'Round Robin: arrival и возврат в Ready',
    category: 'CPU Scheduling',
    difficulty: 'exam',
    seed: 'egr6301-cpu-rr-002',
    generatorVersion: 'curated-v1',
    source: 'verified-bank',
    verification: 'verified',
    tags: ['cpu', 'round-robin', 'tie-breaking', 'ready-queue'],
    input: {
      algorithm: 'RR',
      quantum: 2,
      tieBreakingRule: 'requeue_first',
      priorityOrder: 'lower_is_higher',
      preemptive: true,
      processes: [
        { id: 'P1', arrivalTime: 0, burstTime: 5, priority: 2 },
        { id: 'P2', arrivalTime: 2, burstTime: 3, priority: 1 },
        { id: 'P3', arrivalTime: 4, burstTime: 2, priority: 3 },
      ],
    },
  },
  {
    schemaVersion: 1,
    id: 'EGR6301-MEM-FIFO-003',
    title: "FIFO: классическая аномалия Белади",
    category: 'Page Replacement',
    difficulty: 'exam',
    seed: 'egr6301-memory-belady-003',
    generatorVersion: 'curated-v1',
    source: 'verified-bank',
    verification: 'verified',
    tags: ['memory', 'fifo', 'belady-anomaly'],
    input: {
      algorithm: 'FIFO',
      frameCount: 3,
      referenceString: [3, 2, 1, 0, 3, 2, 4, 3, 2, 1, 0, 4],
    },
  },
  {
    schemaVersion: 1,
    id: 'EGR6301-MEM-CLOCK-004',
    title: 'Clock: попадания и second chance',
    category: 'Page Replacement',
    difficulty: 'base',
    seed: 'egr6301-memory-clock-004',
    generatorVersion: 'curated-v1',
    source: 'verified-bank',
    verification: 'verified',
    tags: ['memory', 'clock', 'reference-bit'],
    input: {
      algorithm: 'Clock',
      frameCount: 3,
      referenceString: [1, 2, 3, 2, 4, 1, 2],
    },
  },
];

export function getVerifiedQuestionTickets(): QuestionBankTicket[] {
  return verifiedTickets.map((ticket) =>
    ticket.category === 'CPU Scheduling'
      ? {
          ...ticket,
          tags: [...ticket.tags],
          input: {
            ...ticket.input,
            processes: ticket.input.processes.map((process) => ({ ...process })),
          },
        }
      : {
          ...ticket,
          tags: [...ticket.tags],
          input: {
            ...ticket.input,
            referenceString: [...ticket.input.referenceString],
          },
        },
  );
}
