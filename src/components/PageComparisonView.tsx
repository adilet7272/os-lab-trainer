'use client';

import {
  checkBeladyAnomaly,
  simulatePageReplacement,
} from '@/core/pageReplacement';
import type { PageReplacementAlgorithm } from '@/core/types';

interface PageComparisonViewProps {
  referenceString: number[];
  frameCount: number;
}

const algorithms: PageReplacementAlgorithm[] = [
  'FIFO',
  'LRU',
  'Optimal',
  'Clock',
];

export function PageComparisonView({
  referenceString,
  frameCount,
}: PageComparisonViewProps) {
  const results = algorithms.map((algorithm) => ({
    algorithm,
    result: simulatePageReplacement({
      referenceString,
      frameCount,
      algorithm,
    }),
  }));
  const belady = checkBeladyAnomaly(referenceString, frameCount);

  return (
    <section className="space-y-3">
      <div className="panel overflow-hidden">
        <div className="panel-heading">
          <div>
            <p className="panel-kicker">Алгоритмы памяти</p>
            <h2 className="panel-title">Сравнение на одном вводе</h2>
          </div>
          <span className="tick-badge">{frameCount} фрейма</span>
        </div>
        <div className="overflow-x-auto border-t border-white/8">
          <table className="race-table page-comparison-table">
            <thead>
              <tr>
                <th>Алгоритм</th>
                <th>Faults</th>
                <th>Hits</th>
                <th>Hit ratio</th>
              </tr>
            </thead>
            <tbody>
              {results.map(({ algorithm, result }) => (
                <tr key={algorithm}>
                  <td><strong>{algorithm}</strong></td>
                  <td>{result.pageFaults}</td>
                  <td>{result.pageHits}</td>
                  <td>{(result.hitRatio * 100).toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="belady-card">
        <div>
          <p className="panel-kicker">Проверка FIFO</p>
          <h3 className="mt-1 text-base font-semibold text-slate-100">
            Аномалия Белади
          </h3>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            {belady.faultsAtFrameCount} faults при {belady.frameCount} фреймах
            {' · '}
            {belady.faultsAtNextFrameCount} при {belady.nextFrameCount}
          </p>
        </div>
        <span className={belady.anomalyDetected ? 'belady-result detected' : 'belady-result'}>
          {belady.anomalyDetected ? 'Обнаружена' : 'Не обнаружена'}
        </span>
      </div>
    </section>
  );
}
