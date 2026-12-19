'use client';

import type {
  AlgorithmType,
  PriorityOrder,
  TieBreakingRule,
} from '@/core/types';

interface AlgorithmControlsProps {
  algorithm: AlgorithmType;
  quantum: number;
  tieBreakingRule: TieBreakingRule;
  priorityOrder: PriorityOrder;
  raceMode: boolean;
  onAlgorithmChange: (algorithm: AlgorithmType) => void;
  onQuantumChange: (quantum: number) => void;
  onTieBreakingChange: (rule: TieBreakingRule) => void;
  onPriorityOrderChange: (order: PriorityOrder) => void;
  onRaceModeChange: (enabled: boolean) => void;
}

const algorithms: AlgorithmType[] = ['FCFS', 'SJF', 'SRTF', 'RR', 'Priority'];

export function AlgorithmControls({
  algorithm,
  quantum,
  tieBreakingRule,
  priorityOrder,
  raceMode,
  onAlgorithmChange,
  onQuantumChange,
  onTieBreakingChange,
  onPriorityOrderChange,
  onRaceModeChange,
}: AlgorithmControlsProps) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <p className="panel-kicker">Диспетчеризация</p>
          <h2 className="panel-title">Алгоритм</h2>
        </div>
        <button
          type="button"
          className={raceMode ? 'race-button race-button-active' : 'race-button'}
          onClick={() => onRaceModeChange(!raceMode)}
        >
          <span className="race-dot" />
          Race
        </button>
      </div>

      <div className="space-y-4 border-t border-white/8 p-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {algorithms.map((item) => (
            <button
              key={item}
              type="button"
              className={algorithm === item ? 'algorithm-button active' : 'algorithm-button'}
              onClick={() => onAlgorithmChange(item)}
            >
              {item === 'Priority' ? 'Priority' : item}
            </button>
          ))}
        </div>

        {algorithm === 'RR' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="control-label">
              Квант времени
              <input
                className="number-input mt-2"
                type="number"
                min="1"
                value={quantum}
                onChange={(event) => onQuantumChange(Math.max(1, Number(event.target.value)))}
              />
            </label>
            <label className="control-label">
              Tie-breaking
              <select
                className="number-input mt-2"
                value={tieBreakingRule}
                onChange={(event) =>
                  onTieBreakingChange(event.target.value as TieBreakingRule)
                }
              >
                <option value="arrival_first">arrival_first</option>
                <option value="requeue_first">requeue_first</option>
              </select>
            </label>
          </div>
        )}

        {algorithm === 'Priority' && (
          <label className="control-label">
            Порядок приоритета
            <select
              className="number-input mt-2"
              value={priorityOrder}
              onChange={(event) =>
                onPriorityOrderChange(event.target.value as PriorityOrder)
              }
            >
              <option value="lower_is_higher">Меньшее число — выше</option>
              <option value="higher_is_higher">Большее число — выше</option>
            </select>
          </label>
        )}
      </div>
    </section>
  );
}
