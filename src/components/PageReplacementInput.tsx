'use client';

import type { PageReplacementAlgorithm } from '@/core/types';

interface PageReplacementInputProps {
  referenceText: string;
  frameCount: number;
  algorithm: PageReplacementAlgorithm;
  error: string | null;
  onReferenceTextChange: (value: string) => void;
  onFrameCountChange: (value: number) => void;
  onAlgorithmChange: (value: PageReplacementAlgorithm) => void;
}

const beladySequence = '3, 2, 1, 0, 3, 2, 4, 3, 2, 1, 0, 4';

export function PageReplacementInput({
  referenceText,
  frameCount,
  algorithm,
  error,
  onReferenceTextChange,
  onFrameCountChange,
  onAlgorithmChange,
}: PageReplacementInputProps) {
  return (
    <section className="panel overflow-hidden">
      <div className="panel-heading">
        <div>
          <p className="panel-kicker">Входные данные</p>
          <h2 className="panel-title">Строка обращений</h2>
        </div>
        <span className="tick-badge">Virtual memory</span>
      </div>

      <div className="space-y-4 border-t border-white/8 p-3 sm:p-4">
        <label className="control-label">
          Номера страниц — через запятую или пробел
          <textarea
            className="page-reference-input mt-2"
            rows={3}
            inputMode="decimal"
            value={referenceText}
            onChange={(event) => onReferenceTextChange(event.target.value)}
            placeholder="Например: 3, 2, 1, 0, 3, 2"
            aria-label="Строка обращений к страницам"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="control-label">
            Физические фреймы
            <input
              className="number-input mt-2"
              type="number"
              inputMode="decimal"
              min="1"
              step="1"
              value={frameCount}
              onChange={(event) => onFrameCountChange(Number(event.target.value))}
            />
          </label>
          <label className="control-label">
            Алгоритм
            <select
              className="number-input mt-2"
              value={algorithm}
              onChange={(event) =>
                onAlgorithmChange(event.target.value as PageReplacementAlgorithm)
              }
            >
              <option value="FIFO">FIFO</option>
              <option value="LRU">LRU</option>
              <option value="Optimal">Optimal</option>
              <option value="Clock">Clock</option>
            </select>
          </label>
        </div>

        <div>
          <p className="status-label">Пресеты EGR6301</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {[3, 4].map((frames) => (
              <button
                key={frames}
                type="button"
                className="preset-button text-left"
                onClick={() => {
                  onReferenceTextChange(beladySequence);
                  onFrameCountChange(frames);
                  onAlgorithmChange('FIFO');
                }}
              >
                Аномалия Белади · {frames} фрейма
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p className="error-banner mb-0" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
