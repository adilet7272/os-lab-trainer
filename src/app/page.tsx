'use client';

import { useEffect, useMemo, useState } from 'react';

import { AlgorithmControls } from '@/components/AlgorithmControls';
import { GanttChart } from '@/components/GanttChart';
import { MetricsTable } from '@/components/MetricsTable';
import { PageReplacementView } from '@/components/PageReplacementView';
import { PdfExportButton } from '@/components/PdfExportButton';
import { ProcessInputPanel } from '@/components/ProcessInputPanel';
import { RaceModeView } from '@/components/RaceModeView';
import { StepPlayer } from '@/components/StepPlayer';
import { TrainerView } from '@/components/TrainerView';
import { simulateCpuScheduling } from '@/core/cpuScheduling';
import type {
  AlgorithmType,
  PriorityOrder,
  ProcessInput,
  SimulationResult,
  TieBreakingRule,
} from '@/core/types';

const initialProcesses: ProcessInput[] = [
  { id: 'P1', arrivalTime: 0, burstTime: 5, priority: 2 },
  { id: 'P2', arrivalTime: 1, burstTime: 3, priority: 1 },
  { id: 'P3', arrivalTime: 2, burstTime: 1, priority: 3 },
];

export default function Home() {
  const [processes, setProcesses] = useState(initialProcesses);
  const [algorithm, setAlgorithm] = useState<AlgorithmType>('FCFS');
  const [quantum, setQuantum] = useState(2);
  const [tieBreakingRule, setTieBreakingRule] =
    useState<TieBreakingRule>('arrival_first');
  const [priorityOrder, setPriorityOrder] =
    useState<PriorityOrder>('lower_is_higher');
  const [raceMode, setRaceMode] = useState(false);
  const [activeTab, setActiveTab] = useState<
    'simulator' | 'memory' | 'race' | 'trainer'
  >('simulator');
  const [playerState, setPlayerState] = useState({
    key: '',
    tick: 0,
    playing: false,
  });
  const simulationKey = JSON.stringify([
    processes,
    algorithm,
    quantum,
    tieBreakingRule,
    priorityOrder,
  ]);
  const currentTick =
    playerState.key === simulationKey ? playerState.tick : 0;

  const { result, error } = useMemo((): {
    result: SimulationResult | null;
    error: string | null;
  } => {
    try {
      return {
        result: simulateCpuScheduling(processes, {
          algorithm,
          quantum,
          preemptive: true,
          tieBreakingRule,
          priorityOrder,
        }),
        error: null,
      };
    } catch (caught) {
      return {
        result: null,
        error:
          caught instanceof Error
            ? caught.message
            : 'Не удалось запустить симуляцию',
      };
    }
  }, [processes, algorithm, quantum, tieBreakingRule, priorityOrder]);

  const isPlaying =
    playerState.key === simulationKey &&
    playerState.playing &&
    result !== null &&
    currentTick < result.trace.length - 1;

  useEffect(() => {
    if (!isPlaying || !result) return;
    const timer = window.setTimeout(() => {
      setPlayerState((current) => {
        if (current.key !== simulationKey || !current.playing) return current;
        return {
          ...current,
          tick: Math.min(current.tick + 1, result.trace.length - 1),
        };
      });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [isPlaying, currentTick, result, simulationKey]);

  const raceResults = useMemo<Partial<Record<AlgorithmType, SimulationResult>>>(() => {
    if (!raceMode) return {};
    const results: Partial<Record<AlgorithmType, SimulationResult>> = {};
    for (const candidate of ['FCFS', 'SJF', 'SRTF', 'RR', 'Priority'] as AlgorithmType[]) {
      try {
        results[candidate] = simulateCpuScheduling(processes, {
          algorithm: candidate,
          quantum,
          preemptive: candidate === 'Priority',
          tieBreakingRule,
          priorityOrder,
        });
      } catch {
        // Invalid process data is reported by the main simulation block.
      }
    }
    return results;
  }, [raceMode, processes, quantum, tieBreakingRule, priorityOrder]);

  return (
    <main className="screen-app min-h-screen px-3 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto max-w-[1180px]">
        <header className="mb-4 flex items-end justify-between gap-3 sm:mb-6">
          <div>
            <p className="eyebrow">OS Lab / CPU Scheduler</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white sm:text-4xl">
              CPU Tact
            </h1>
          </div>
          {result && (
            <div className="hidden text-right sm:block">
              <p className="status-label">Среднее ожидание</p>
              <p className="mt-1 font-mono text-2xl text-[#36c5bd]">
                {result.averages.avgWaiting.toFixed(2)}
              </p>
            </div>
          )}
          {(activeTab === 'simulator' || activeTab === 'race') && result && (
            <PdfExportButton>
              <h1 className="report-title">Лабораторный отчёт · CPU Scheduling</h1>
              <p className="report-subtitle">OS Lab Trainer</p>
              <section className="report-section">
                <h2>Параметры симуляции</h2>
                <p>
                  Алгоритм: <strong>{algorithm}</strong>
                  {' · '}Tie-breaking: <strong>{tieBreakingRule}</strong>
                  {' · '}Priority order: <strong>{priorityOrder}</strong>
                  {' · '}Квант: <strong>{algorithm === 'RR' ? quantum : 'не применяется'}</strong>
                </p>
              </section>
              <section className="report-section">
                <h2>Процессы</h2>
                <table className="report-table">
                  <thead><tr><th>ID</th><th>AT</th><th>BT</th><th>Priority</th></tr></thead>
                  <tbody>
                    {processes.map((process) => (
                      <tr key={process.id}>
                        <td>{process.id}</td>
                        <td>{process.arrivalTime}</td>
                        <td>{process.burstTime}</td>
                        <td>{process.priority ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <section className="report-section">
                <h2>Диаграмма Ганта</h2>
                <div className="report-gantt">
                  {result.ganttSegments.map((segment, index) => (
                    <span key={`${segment.start}-${index}`}>
                      {segment.processId ?? 'IDLE'} [{segment.start}–{segment.end}]
                    </span>
                  ))}
                </div>
              </section>
              <section className="report-section">
                <h2>Метрики</h2>
                <table className="report-table">
                  <thead><tr><th>Процесс</th><th>CT</th><th>TAT</th><th>WT</th><th>RT</th></tr></thead>
                  <tbody>
                    {result.metrics.map((metric) => (
                      <tr key={metric.id}>
                        <td>{metric.id}</td>
                        <td>{metric.completionTime}</td>
                        <td>{metric.turnaroundTime}</td>
                        <td>{metric.waitingTime}</td>
                        <td>{metric.responseTime}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th>Среднее</th><td>—</td>
                      <td>{result.averages.avgTurnaround.toFixed(2)}</td>
                      <td>{result.averages.avgWaiting.toFixed(2)}</td>
                      <td>{result.averages.avgResponse.toFixed(2)}</td>
                    </tr>
                  </tfoot>
                </table>
                <p className="report-formulas">
                  TAT = CT - AT · WT = TAT - BT · RT = FirstStart - AT
                </p>
              </section>
            </PdfExportButton>
          )}
        </header>

        <nav className="mobile-tabs" aria-label="Разделы">
          <button
            type="button"
            className={activeTab === 'simulator' ? 'active' : ''}
            onClick={() => setActiveTab('simulator')}
          >
            CPU
          </button>
          <button
            type="button"
            className={activeTab === 'memory' ? 'active' : ''}
            onClick={() => setActiveTab('memory')}
          >
            Память
          </button>
          <button
            type="button"
            className={activeTab === 'trainer' ? 'active' : ''}
            onClick={() => setActiveTab('trainer')}
          >
            Тренажёр
          </button>
          <button
            type="button"
            className={activeTab === 'race' ? 'active' : ''}
            onClick={() => {
              setActiveTab('race');
              setRaceMode(true);
            }}
          >
            Сравнение
          </button>
        </nav>

        {error && (
          <div className="error-banner" role="alert">
            <strong>Проверка данных:</strong> {error}
          </div>
        )}

        {activeTab === 'memory' ? (
          <PageReplacementView />
        ) : activeTab === 'trainer' ? (
          <TrainerView />
        ) : activeTab === 'race' ? (
          <div className="space-y-4">
            <RaceModeView results={raceResults} />
            <ProcessInputPanel processes={processes} onChange={setProcesses} />
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
            <div className="space-y-4">
              <ProcessInputPanel processes={processes} onChange={setProcesses} />
              <AlgorithmControls
                algorithm={algorithm}
                quantum={quantum}
                tieBreakingRule={tieBreakingRule}
                priorityOrder={priorityOrder}
                raceMode={raceMode}
                onAlgorithmChange={setAlgorithm}
                onQuantumChange={setQuantum}
                onTieBreakingChange={setTieBreakingRule}
                onPriorityOrderChange={setPriorityOrder}
                onRaceModeChange={(enabled) => {
                  setRaceMode(enabled);
                  if (enabled) setActiveTab('race');
                }}
              />
            </div>

            <div className="min-w-0 space-y-4">
              {result && (
                <>
                  <GanttChart segments={result.ganttSegments} currentTick={currentTick} />
                  <StepPlayer
                    trace={result.trace}
                    currentTick={currentTick}
                    isPlaying={isPlaying}
                    onTickChange={(tick) =>
                      setPlayerState({
                        key: simulationKey,
                        tick,
                        playing: false,
                      })
                    }
                    onPlayingChange={(playing) =>
                      setPlayerState({
                        key: simulationKey,
                        tick:
                          playing && result && currentTick >= result.trace.length - 1
                            ? 0
                            : currentTick,
                        playing,
                      })
                    }
                  />
                  <MetricsTable result={result} />
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
