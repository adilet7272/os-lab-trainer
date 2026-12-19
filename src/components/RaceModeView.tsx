'use client';

import type { AlgorithmType, SimulationResult } from '@/core/types';

interface RaceModeViewProps {
  results: Partial<Record<AlgorithmType, SimulationResult>>;
}

const algorithms: AlgorithmType[] = ['FCFS', 'SJF', 'SRTF', 'RR', 'Priority'];

export function RaceModeView({ results }: RaceModeViewProps) {
  const available = algorithms
    .map((algorithm) => ({ algorithm, result: results[algorithm] }))
    .filter((item): item is { algorithm: AlgorithmType; result: SimulationResult } =>
      Boolean(item.result),
    );

  const bestWaiting = available.length
    ? Math.min(...available.map(({ result }) => result.averages.avgWaiting))
    : null;
  const bestTurnaround = available.length
    ? Math.min(...available.map(({ result }) => result.averages.avgTurnaround))
    : null;

  return (
    <section className="panel overflow-hidden">
      <div className="panel-heading">
        <div>
          <p className="panel-kicker">Race mode</p>
          <h2 className="panel-title">Сравнение алгоритмов</h2>
        </div>
        <span className="tick-badge">{available.length} / 5</span>
      </div>

      <div className="overflow-x-auto border-t border-white/8">
        <table className="race-table">
          <thead>
            <tr>
              <th>Алгоритм</th>
              <th>Avg WT</th>
              <th>Avg TAT</th>
              <th>Avg RT</th>
            </tr>
          </thead>
          <tbody>
            {available.map(({ algorithm, result }) => (
              <tr key={algorithm}>
                <td><strong>{algorithm}</strong></td>
                <td className={
                  result.averages.avgWaiting === bestWaiting ? 'best-cell' : ''
                }>
                  {result.averages.avgWaiting.toFixed(2)}
                  {result.averages.avgWaiting === bestWaiting && <span> Лучш.</span>}
                </td>
                <td className={
                  result.averages.avgTurnaround === bestTurnaround ? 'best-cell' : ''
                }>
                  {result.averages.avgTurnaround.toFixed(2)}
                  {result.averages.avgTurnaround === bestTurnaround && <span> Лучш.</span>}
                </td>
                <td>{result.averages.avgResponse.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
