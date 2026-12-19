'use client';

import type {
  PageReplacementAlgorithm,
  PageReplacementResult,
} from '@/core/types';

interface PageStepPlayerProps {
  result: PageReplacementResult;
  algorithm: PageReplacementAlgorithm;
  currentStep: number;
  isPlaying: boolean;
  onStepChange: (step: number) => void;
  onPlayingChange: (playing: boolean) => void;
}

export function PageStepPlayer({
  result,
  algorithm,
  currentStep,
  isPlaying,
  onStepChange,
  onPlayingChange,
}: PageStepPlayerProps) {
  const step = result.trace[currentStep];
  const maxStep = Math.max(0, result.trace.length - 1);

  if (!step) {
    return (
      <section className="panel p-5">
        <p className="empty-state">Введите строку обращений, чтобы увидеть шаги.</p>
      </section>
    );
  }

  return (
    <section className="panel overflow-hidden">
      <div className="panel-heading">
        <div>
          <p className="panel-kicker">Step debugger / {algorithm}</p>
          <h2 className="panel-title">Состояние памяти</h2>
        </div>
        <span className="tick-badge">
          Шаг {step.step + 1} / {result.totalRequests}
        </span>
      </div>

      <div className="grid gap-3 border-t border-white/8 p-3 sm:grid-cols-[1fr_1.5fr] sm:p-4">
        <div className="page-current-card">
          <p className="status-label">Текущий запрос</p>
          <div className="mt-2 flex items-center gap-3">
            <span className="page-current-number">{step.page}</span>
            <span className={step.hit ? 'page-outcome hit' : 'page-outcome fault'}>
              {step.hit ? 'HIT' : 'FAULT'}
            </span>
          </div>
          {step.evictedPage !== null && (
            <p className="evicted-label">Вытеснена страница {step.evictedPage}</p>
          )}
        </div>

        <div className="page-frames-card">
          <div className="flex items-center justify-between gap-2">
            <p className="status-label">Физические фреймы</p>
            {algorithm === 'Clock' && step.pointerIndex !== null && (
              <span className="clock-pointer">Указатель → F{step.pointerIndex}</span>
            )}
          </div>
          <div className="mt-3 grid gap-2" style={{
            gridTemplateColumns: `repeat(${Math.max(1, step.frames.length)}, minmax(0, 1fr))`,
          }}>
            {step.frames.map((page, index) => (
              <div
                key={`${step.step}-${index}`}
                className={
                  algorithm === 'Clock' && step.pointerIndex === index
                    ? 'frame-cell pointer'
                    : 'frame-cell'
                }
              >
                <span>F{index}</span>
                <strong>{page}</strong>
                {algorithm === 'Clock' && step.pointerIndex === index && (
                  <small>next</small>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="why-block sm:col-span-2">
          <span className="why-mark">?</span>
          <div>
            <p className="status-label">Почему так?</p>
            <p className="mt-1 text-sm leading-6 text-slate-200">{step.reason}</p>
          </div>
        </div>
      </div>

      <div className="page-player-controls">
        <button
          type="button"
          className="player-button"
          onClick={() => {
            onStepChange(Math.max(0, currentStep - 1));
            onPlayingChange(false);
          }}
          disabled={currentStep === 0}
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
          onClick={() => {
            onStepChange(Math.min(maxStep, currentStep + 1));
            onPlayingChange(false);
          }}
          disabled={currentStep === maxStep}
        >
          Вперёд →
        </button>
        <input
          className="tick-slider"
          type="range"
          min="0"
          max={maxStep}
          value={currentStep}
          onChange={(event) => {
            onStepChange(Number(event.target.value));
            onPlayingChange(false);
          }}
          aria-label="Слайдер шага обращения"
        />
      </div>
    </section>
  );
}
