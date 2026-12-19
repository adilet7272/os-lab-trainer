'use client';

import { useEffect, useMemo, useState } from 'react';

import { PageComparisonView } from '@/components/PageComparisonView';
import { PdfExportButton } from '@/components/PdfExportButton';
import { PageReplacementInput } from '@/components/PageReplacementInput';
import { PageStepPlayer } from '@/components/PageStepPlayer';
import { checkBeladyAnomaly } from '@/core/pageReplacement';
import { simulatePageReplacement } from '@/core/pageReplacement';
import type {
  PageReplacementAlgorithm,
  PageReplacementResult,
} from '@/core/types';

const defaultReferences = '7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1';

function parseReferences(value: string): number[] {
  const tokens = value.trim().split(/[\s,]+/).filter(Boolean);
  const parsed = tokens.map(Number);

  if (parsed.some((page) => !Number.isInteger(page) || page < 0)) {
    throw new RangeError('Введите неотрицательные целые номера страниц через запятую или пробел.');
  }

  return parsed;
}

export function PageReplacementView() {
  const [referenceText, setReferenceText] = useState(defaultReferences);
  const [frameCount, setFrameCount] = useState(3);
  const [algorithm, setAlgorithm] = useState<PageReplacementAlgorithm>('FIFO');
  const [playerState, setPlayerState] = useState({
    key: '',
    step: 0,
    playing: false,
  });
  const playbackKey = JSON.stringify([referenceText, frameCount, algorithm]);
  const currentStep =
    playerState.key === playbackKey ? playerState.step : 0;

  const simulation = useMemo<
    | { result: PageReplacementResult; referenceString: number[]; error: null }
    | { result: null; referenceString: null; error: string }
  >(() => {
    try {
      const referenceString = parseReferences(referenceText);
      const result = simulatePageReplacement({
        referenceString,
        frameCount,
        algorithm,
      });
      return { result, referenceString, error: null };
    } catch (caught) {
      return {
        result: null,
        referenceString: null,
        error: caught instanceof Error ? caught.message : 'Не удалось выполнить симуляцию.',
      };
    }
  }, [referenceText, frameCount, algorithm]);
  const belady = useMemo(
    () =>
      simulation.referenceString
        ? checkBeladyAnomaly(simulation.referenceString, frameCount)
        : null,
    [simulation, frameCount],
  );

  const isPlaying =
    playerState.key === playbackKey &&
    playerState.playing &&
    simulation.result !== null &&
    currentStep < simulation.result.trace.length - 1;

  useEffect(() => {
    const result = simulation.result;
    if (!isPlaying || !result) return;
    const timer = window.setTimeout(() => {
      setPlayerState((current) => {
        if (current.key !== playbackKey || !current.playing) return current;
        return {
          ...current,
          step: Math.min(current.step + 1, result.trace.length - 1),
        };
      });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [isPlaying, currentStep, simulation, playbackKey]);
  const lastStep = simulation.result
    ? simulation.result.trace.length - 1
    : 0;

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
      <PageReplacementInput
        referenceText={referenceText}
        frameCount={frameCount}
        algorithm={algorithm}
        error={simulation.error}
        onReferenceTextChange={setReferenceText}
        onFrameCountChange={setFrameCount}
        onAlgorithmChange={setAlgorithm}
      />

      <div className="min-w-0 space-y-4">
        {simulation.result && simulation.referenceString && (
          <>
            <div className="flex justify-end">
              <PdfExportButton>
                <h1 className="report-title">Лабораторный отчёт · Page Replacement</h1>
                <p className="report-subtitle">OS Lab Trainer</p>
                <section className="report-section">
                  <h2>Параметры</h2>
                  <p>
                    Строка обращений: <strong>{simulation.referenceString.join(', ')}</strong>
                  </p>
                  <p>
                    Фреймы: <strong>{frameCount}</strong>
                    {' · '}Алгоритм: <strong>{algorithm}</strong>
                  </p>
                </section>
                <section className="report-section">
                  <h2>Итоги</h2>
                  <p>
                    Запросов: {simulation.result.totalRequests}
                    {' · '}Faults: {simulation.result.pageFaults}
                    {' · '}Hits: {simulation.result.pageHits}
                    {' · '}Hit ratio: {(simulation.result.hitRatio * 100).toFixed(1)}%
                  </p>
                  <p>
                    FIFO: {belady?.faultsAtFrameCount}
                    {' faults при '}{frameCount} фреймах и{' '}
                    {belady?.faultsAtNextFrameCount}
                    {' при '}{frameCount + 1};{' '}
                    {belady?.anomalyDetected
                      ? 'аномалия Белади обнаружена'
                      : 'аномалия Белади не обнаружена'}
                  </p>
                </section>
                <section className="report-section report-trace">
                  <h2>Trace обращений</h2>
                  <table className="report-table">
                    <thead>
                      <tr><th>Шаг</th><th>Страница</th><th>Результат</th><th>Фреймы</th><th>Вытеснена</th><th>Объяснение</th></tr>
                    </thead>
                    <tbody>
                      {simulation.result.trace.map((step) => (
                        <tr key={step.step}>
                          <td>{step.step + 1}</td>
                          <td>{step.page}</td>
                          <td>{step.hit ? 'Hit' : 'Fault'}</td>
                          <td>{step.frames.join(', ')}</td>
                          <td>{step.evictedPage ?? '—'}</td>
                          <td>{step.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              </PdfExportButton>
            </div>
            <div className="page-summary-strip">
              <div><span>Requests</span><strong>{simulation.result.totalRequests}</strong></div>
              <div><span>Faults</span><strong className="fault-text">{simulation.result.pageFaults}</strong></div>
              <div><span>Hits</span><strong className="hit-text">{simulation.result.pageHits}</strong></div>
              <div><span>Hit ratio</span><strong>{(simulation.result.hitRatio * 100).toFixed(1)}%</strong></div>
            </div>
            <PageStepPlayer
              result={simulation.result}
              algorithm={algorithm}
              currentStep={currentStep}
              isPlaying={isPlaying}
              onStepChange={(step) =>
                setPlayerState({
                  key: playbackKey,
                  step,
                  playing: false,
                })
              }
              onPlayingChange={(playing) =>
                setPlayerState((current) => {
                  const step =
                    current.key === playbackKey ? current.step : 0;
                  return {
                    key: playbackKey,
                    step:
                      playing && step >= lastStep
                        ? 0
                        : step,
                    playing,
                  };
                })
              }
            />
            <PageComparisonView
              referenceString={simulation.referenceString}
              frameCount={frameCount}
            />
          </>
        )}
      </div>
    </div>
  );
}
