'use client';

import type { SimulationResult } from '@/core/types';

export function MetricsTable({ result }: { result: SimulationResult }) {
  return (
    <section className="panel overflow-hidden">
      <div className="panel-heading">
        <div>
          <p className="panel-kicker">Результаты</p>
          <h2 className="panel-title">Метрики процессов</h2>
        </div>
      </div>

      <div className="overflow-x-auto border-t border-white/8">
        <table className="metrics-table">
          <thead>
            <tr>
              <th>Process</th>
              <th>CT</th>
              <th>TAT</th>
              <th>WT</th>
              <th>RT</th>
            </tr>
          </thead>
          <tbody>
            {result.metrics.map((metric) => (
              <tr key={metric.id}>
                <td>
                  <strong>{metric.id}</strong>
                </td>
                <td>{metric.completionTime}</td>
                <td>{metric.turnaroundTime}</td>
                <td>{metric.waitingTime}</td>
                <td>{metric.responseTime}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Среднее</td>
              <td>—</td>
              <td>{result.averages.avgTurnaround.toFixed(2)}</td>
              <td>{result.averages.avgWaiting.toFixed(2)}</td>
              <td>{result.averages.avgResponse.toFixed(2)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="formula-grid">
        <span>TAT = CT − AT</span>
        <span>WT = TAT − BT</span>
        <span>RT = FirstStart − AT</span>
      </div>
    </section>
  );
}
