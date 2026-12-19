'use client';

import { useEffect, useMemo, useState } from 'react';

import { PageComparisonView } from '@/components/PageComparisonView';
import { PageReplacementInput } from '@/components/PageReplacementInput';
import { PageStepPlayer } from '@/components/PageStepPlayer';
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
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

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

  useEffect(() => {
    setCurrentStep(0);
    setIsPlaying(false);
  }, [referenceText, frameCount, algorithm]);

  useEffect(() => {
    if (!isPlaying || !simulation.result) return;
    if (currentStep >= simulation.result.trace.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(
      () => setCurrentStep((step) => step + 1),
      650,
    );
    return () => window.clearTimeout(timer);
  }, [isPlaying, currentStep, simulation]);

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
              onStepChange={setCurrentStep}
              onPlayingChange={setIsPlaying}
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
