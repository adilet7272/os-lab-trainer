'use client';

import type { GanttSegment } from '@/core/types';

interface GanttChartProps {
  segments: GanttSegment[];
  currentTick: number;
}

const palette = [
  '#36c5bd',
  '#ff9f43',
  '#8b7cf6',
  '#ef6a8a',
  '#67b7ff',
  '#b6d66a',
];

export function GanttChart({ segments, currentTick }: GanttChartProps) {
  if (segments.length === 0) {
    return (
      <section className="panel p-5">
        <p className="empty-state">Добавьте процессы для построения диаграммы.</p>
      </section>
    );
  }

  const uniqueIds = Array.from(
    new Set(segments.map((segment) => segment.processId).filter(Boolean)),
  ) as string[];
  const colorById = new Map(
    uniqueIds.map((id, index) => [id, palette[index % palette.length]]),
  );
  const finalTick = Math.max(...segments.map((segment) => segment.end), currentTick + 1);

  return (
    <section className="panel p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <p className="panel-kicker">Timeline</p>
          <h2 className="panel-title">Диаграмма Ганта</h2>
        </div>
        <span className="tick-badge">t = {currentTick}</span>
      </div>

      <div className="gantt-scroll">
        <div
          className="relative grid h-16 items-stretch"
          style={{
            gridTemplateColumns: `repeat(${finalTick}, minmax(38px, 38px))`,
            width: `${finalTick * 38}px`,
          }}
        >
          {Array.from({ length: finalTick }, (_, tick) => (
            <div
              key={tick}
              className={tick === currentTick ? 'gantt-column current' : 'gantt-column'}
            >
              {segments
                .filter((segment) => segment.start <= tick && segment.end > tick)
                .map((segment) => (
                  <div
                    key={`${segment.processId}-${segment.start}`}
                    className={
                      segment.processId
                        ? 'gantt-block'
                        : 'gantt-block gantt-block-idle'
                    }
                    style={
                      segment.processId
                        ? { backgroundColor: colorById.get(segment.processId) }
                        : undefined
                    }
                  >
                    {segment.processId ?? 'IDLE'}
                  </div>
                ))}
              <span className="gantt-tick">{tick}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
