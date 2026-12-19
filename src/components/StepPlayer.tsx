'use client';

import type { TraceStep } from '@/core/types';

interface StepPlayerProps {
  trace: TraceStep[];
  currentTick: number;
  isPlaying: boolean;
  onTickChange: (tick: number) => void;
  onPlayingChange: (playing: boolean) => void;
}

export function StepPlayer({
  trace,
  currentTick,
  isPlaying,
  onTickChange,
  onPlayingChange,
}: StepPlayerProps) {
  const step = trace[currentTick];
  const maxTick = Math.max(0, trace.length - 1);

  if (!step) {
    return (
      <section className="panel p-5">
        <p className="empty-state">Нет trace на выбранном наборе данных.</p>
      </section>
    );
  }

  return (
    <section className="panel overflow-hidden">
      <div className="panel-heading">
        <div>
          <p className="panel-kicker">Step debugger</p>
          <h2 className="panel-title">Состояние процессора</h2>
        </div>
        <span className="tick-badge">Тик {step.tick}</span>
      </div>

      <div className="grid gap-3 border-t border-white/8 p-4 lg:grid-cols-[1fr_1fr]">
        <div className="cpu-card">
          <p className="status-label">Выполняется на CPU</p>
          <p className={step.runningProcessId ? 'cpu-process' : 'cpu-process idle'}>
            {step.runningProcessId ?? 'IDLE'}
          </p>
          {step.preemptedProcessId && (
            <p className="preempt-note">Вытеснен: {step.preemptedProcessId}</p>
          )}
        </div>

        <div className="ready-card">
          <p className="status-label">Ready queue</p>
          <div className="mt-3 flex min-h-9 flex-wrap items-center gap-2">
            {step.readyQueue.length > 0 ? (
              step.readyQueue.map((id, index) => (
                <span key={`${id}-${index}`} className="queue-chip">
                  <span>{index + 1}</span>
                  {id}
                </span>
              ))
            ) : (
              <span className="muted">Очередь пуста</span>
            )}
          </div>
        </div>

        <div className="event-grid lg:col-span-2">
          <div>
            <span className="event-dot arrived" />
            Прибыло: {step.arrivedThisTick.join(', ') || '—'}
          </div>
          <div>
            <span className="event-dot completed" />
            Завершено: {step.completedThisTick.join(', ') || '—'}
          </div>
        </div>

        <div className="why-block lg:col-span-2">
          <span className="why-mark">?</span>
          <div>
            <p className="status-label">Почему так?</p>
            <p className="mt-1 text-sm leading-6 text-slate-200">{step.reason}</p>
          </div>
        </div>
      </div>

      <div className="player-controls">
        <button
          type="button"
          className="player-button"
          onClick={() => onTickChange(Math.max(0, currentTick - 1))}
          disabled={currentTick === 0}
        >
          ← Назад
        </button>
        <button
          type="button"
          className="player-button play"
          onClick={() => onPlayingChange(!isPlaying)}
        >
          {isPlaying ? 'Ⅱ Пауза' : '▶ Play'}
        </button>
        <button
          type="button"
          className="player-button"
          onClick={() => onTickChange(Math.min(maxTick, currentTick + 1))}
          disabled={currentTick === maxTick}
        >
          Вперёд →
        </button>
        <input
          className="tick-slider"
          type="range"
          min="0"
          max={maxTick}
          value={currentTick}
          onChange={(event) => onTickChange(Number(event.target.value))}
          aria-label="Слайдер тика"
        />
      </div>
    </section>
  );
}
