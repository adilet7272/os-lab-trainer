'use client';

import type { ProcessInput } from '@/core/types';

interface ProcessInputPanelProps {
  processes: ProcessInput[];
  onChange: (processes: ProcessInput[]) => void;
}

const presets: Record<string, ProcessInput[]> = {
  EGR6301: [
    { id: 'P1', arrivalTime: 0, burstTime: 5, priority: 2 },
    { id: 'P2', arrivalTime: 1, burstTime: 3, priority: 1 },
    { id: 'P3', arrivalTime: 2, burstTime: 1, priority: 3 },
  ],
  RR: [
    { id: 'A', arrivalTime: 0, burstTime: 2, priority: 1 },
    { id: 'B', arrivalTime: 1, burstTime: 3, priority: 2 },
  ],
};

export function ProcessInputPanel({
  processes,
  onChange,
}: ProcessInputPanelProps) {
  const update = (index: number, patch: Partial<ProcessInput>) => {
    onChange(processes.map((process, position) =>
      position === index ? { ...process, ...patch } : process,
    ));
  };

  const addProcess = () => {
    const nextNumber = processes.length + 1;
    onChange([
      ...processes,
      { id: `P${nextNumber}`, arrivalTime: 0, burstTime: 1, priority: 1 },
    ]);
  };

  return (
    <section className="panel overflow-hidden">
      <div className="panel-heading">
        <div>
          <p className="panel-kicker">Входные данные</p>
          <h2 className="panel-title">Процессы</h2>
        </div>
        <button type="button" className="button-secondary" onClick={addProcess}>
          + Добавить
        </button>
      </div>

      <div className="border-t border-white/8 px-3 py-3 sm:px-4">
        <div className="mb-3 flex flex-wrap gap-2">
          {Object.entries(presets).map(([name, preset]) => (
            <button
              key={name}
              type="button"
              className="preset-button"
              onClick={() => onChange(preset.map((process) => ({ ...process })))}
            >
              Пресет {name}
            </button>
          ))}
        </div>

        {processes.length === 0 ? (
          <div className="empty-state">
            Нет процессов. Добавьте процесс или загрузите пресет.
          </div>
        ) : (
          <div className="space-y-2">
            {processes.map((process, index) => (
              <div
                key={`${index}-${process.id}`}
                className="grid grid-cols-[minmax(58px,1fr)_repeat(3,minmax(54px,0.75fr))_36px] gap-1.5 sm:gap-2"
              >
                <label className="field-label">
                  <span>ID</span>
                  <input
                    className="number-input"
                    value={process.id}
                    onChange={(event) => update(index, { id: event.target.value })}
                  />
                </label>
                <label className="field-label">
                  <span>AT</span>
                  <input
                    className="number-input"
                    type="number"
                    min="0"
                    value={process.arrivalTime}
                    onChange={(event) =>
                      update(index, { arrivalTime: Number(event.target.value) })
                    }
                  />
                </label>
                <label className="field-label">
                  <span>BT</span>
                  <input
                    className="number-input"
                    type="number"
                    min="0"
                    value={process.burstTime}
                    onChange={(event) =>
                      update(index, { burstTime: Number(event.target.value) })
                    }
                  />
                </label>
                <label className="field-label">
                  <span>PRI</span>
                  <input
                    className="number-input"
                    type="number"
                    value={process.priority ?? 0}
                    onChange={(event) =>
                      update(index, { priority: Number(event.target.value) })
                    }
                  />
                </label>
                <button
                  type="button"
                  className="delete-button"
                  aria-label={`Удалить ${process.id}`}
                  onClick={() =>
                    onChange(processes.filter((_, position) => position !== index))
                  }
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
