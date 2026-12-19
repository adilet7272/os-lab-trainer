import type {
  PageReplacementAlgorithm,
  PageReplacementConfig,
  PageReplacementResult,
  PageReplacementTraceStep,
} from './types';

export interface BeladyAnomalyResult {
  frameCount: number;
  nextFrameCount: number;
  faultsAtFrameCount: number;
  faultsAtNextFrameCount: number;
  anomalyDetected: boolean;
}

function validateInput(referenceString: number[], frameCount: number): void {
  if (!Number.isInteger(frameCount) || frameCount <= 0) {
    throw new RangeError('Frame count must be a positive integer');
  }

  for (const page of referenceString) {
    if (!Number.isInteger(page) || page < 0) {
      throw new RangeError('Page numbers must be non-negative integers');
    }
  }
}

function buildMetrics(
  trace: PageReplacementTraceStep[],
): PageReplacementResult {
  const totalRequests = trace.length;
  const pageFaults = trace.filter((step) => step.fault).length;
  const pageHits = trace.filter((step) => step.hit).length;

  return {
    trace,
    totalRequests,
    pageFaults,
    pageHits,
    hitRatio: totalRequests === 0 ? 0 : pageHits / totalRequests,
    faultRate: totalRequests === 0 ? 0 : pageFaults / totalRequests,
  };
}

function fifo(
  referenceString: number[],
  frameCount: number,
): PageReplacementResult {
  const frames: number[] = [];
  const queue: number[] = [];
  const trace: PageReplacementTraceStep[] = [];

  referenceString.forEach((page, step) => {
    const hit = frames.includes(page);
    let evictedPage: number | null = null;
    let reason: string;

    if (hit) {
      reason = `Страница ${page} найдена во фрейме: обращение является попаданием (hit)`;
    } else if (frames.length < frameCount) {
      frames.push(page);
      queue.push(page);
      reason = `Страница ${page} отсутствует: свободный фрейм заполнен, без вытеснения`;
    } else {
      evictedPage = queue.shift()!;
      const evictedIndex = frames.indexOf(evictedPage);
      frames[evictedIndex] = page;
      queue.push(page);
      reason =
        `Страница ${page} отсутствует: произошёл fault; ` +
        `вытеснена самая старая страница ${evictedPage} по FIFO`;
    }

    trace.push({
      step,
      page,
      frames: [...frames],
      hit,
      fault: !hit,
      evictedPage,
      pointerIndex: null,
      reason,
    });
  });

  return buildMetrics(trace);
}

function lru(
  referenceString: number[],
  frameCount: number,
): PageReplacementResult {
  const frames: number[] = [];
  const lastUsed = new Map<number, number>();
  const trace: PageReplacementTraceStep[] = [];

  referenceString.forEach((page, step) => {
    const hit = frames.includes(page);
    let evictedPage: number | null = null;
    let reason: string;

    if (hit) {
      lastUsed.set(page, step);
      reason =
        `Страница ${page} найдена во фрейме: обращение является попаданием (hit), ` +
        'её давность обновлена';
    } else if (frames.length < frameCount) {
      frames.push(page);
      lastUsed.set(page, step);
      reason = `Страница ${page} отсутствует: свободный фрейм заполнен, без вытеснения`;
    } else {
      evictedPage = frames.reduce((oldest, candidate) =>
        (lastUsed.get(candidate) ?? -1) < (lastUsed.get(oldest) ?? -1)
          ? candidate
          : oldest,
      );
      const evictedIndex = frames.indexOf(evictedPage);
      frames[evictedIndex] = page;
      lastUsed.delete(evictedPage);
      lastUsed.set(page, step);
      reason =
        `Страница ${page} отсутствует: произошёл fault; ` +
        `вытеснена давно не использовавшаяся страница ${evictedPage} по LRU`;
    }

    trace.push({
      step,
      page,
      frames: [...frames],
      hit,
      fault: !hit,
      evictedPage,
      pointerIndex: null,
      reason,
    });
  });

  return buildMetrics(trace);
}

function optimal(
  referenceString: number[],
  frameCount: number,
): PageReplacementResult {
  const frames: number[] = [];
  const trace: PageReplacementTraceStep[] = [];

  referenceString.forEach((page, step) => {
    const hit = frames.includes(page);
    let evictedPage: number | null = null;
    let reason: string;

    if (hit) {
      reason = `Страница ${page} найдена во фрейме: обращение является попаданием (hit)`;
    } else if (frames.length < frameCount) {
      frames.push(page);
      reason = `Страница ${page} отсутствует: свободный фрейм заполнен, без вытеснения`;
    } else {
      let evictIndex = 0;
      let farthestUse = -1;

      frames.forEach((framePage, index) => {
        const nextUse = referenceString.indexOf(framePage, step + 1);
        const distance = nextUse === -1 ? Number.POSITIVE_INFINITY : nextUse;
        if (
          distance > farthestUse ||
          (distance === Number.POSITIVE_INFINITY &&
            farthestUse === Number.POSITIVE_INFINITY &&
            index < evictIndex)
        ) {
          farthestUse = distance;
          evictIndex = index;
        }
      });

      evictedPage = frames[evictIndex];
      frames[evictIndex] = page;
      reason =
        `Страница ${page} отсутствует: произошёл fault; ` +
        `вытеснена Optimal-страница ${evictedPage}, которая используется дальше всего`;
    }

    trace.push({
      step,
      page,
      frames: [...frames],
      hit,
      fault: !hit,
      evictedPage,
      pointerIndex: null,
      reason,
    });
  });

  return buildMetrics(trace);
}

function clock(
  referenceString: number[],
  frameCount: number,
): PageReplacementResult {
  const frames: number[] = [];
  const referenceBits = new Map<number, boolean>();
  let pointerIndex = 0;
  const trace: PageReplacementTraceStep[] = [];

  referenceString.forEach((page, step) => {
    const hit = frames.includes(page);
    let evictedPage: number | null = null;
    let reason: string;

    if (hit) {
      referenceBits.set(page, true);
      reason =
        `Страница ${page} найдена во фрейме: hit; reference bit установлен в 1`;
    } else if (frames.length < frameCount) {
      frames.push(page);
      referenceBits.set(page, true);
      pointerIndex = frames.length % frameCount;
      reason =
        `Страница ${page} отсутствует: выделен свободный фрейм; ` +
        'reference bit установлен в 1';
    } else {
      while (true) {
        const candidate = frames[pointerIndex];
        if (!referenceBits.get(candidate)) {
          evictedPage = candidate;
          frames[pointerIndex] = page;
          referenceBits.delete(candidate);
          referenceBits.set(page, true);
          pointerIndex = (pointerIndex + 1) % frameCount;
          break;
        }

        referenceBits.set(candidate, false);
        pointerIndex = (pointerIndex + 1) % frameCount;
      }

      reason =
        `Страница ${page} отсутствует: fault; Clock обнулил биты second-chance ` +
        `и вытеснил страницу ${evictedPage}`;
    }

    trace.push({
      step,
      page,
      frames: [...frames],
      hit,
      fault: !hit,
      evictedPage,
      pointerIndex: frames.length === 0 ? null : pointerIndex,
      reason,
    });
  });

  return buildMetrics(trace);
}

export function simulatePageReplacement(
  config: PageReplacementConfig,
): PageReplacementResult;
export function simulatePageReplacement(
  referenceString: number[],
  frameCount: number,
  algorithm: PageReplacementAlgorithm,
): PageReplacementResult;
export function simulatePageReplacement(
  configOrReference: PageReplacementConfig | number[],
  frameCount?: number,
  algorithm?: PageReplacementAlgorithm,
): PageReplacementResult {
  const config =
    Array.isArray(configOrReference)
      ? {
          referenceString: configOrReference,
          frameCount: frameCount!,
          algorithm: algorithm!,
        }
      : configOrReference;

  validateInput(config.referenceString, config.frameCount);

  switch (config.algorithm) {
    case 'FIFO':
      return fifo(config.referenceString, config.frameCount);
    case 'LRU':
      return lru(config.referenceString, config.frameCount);
    case 'Optimal':
      return optimal(config.referenceString, config.frameCount);
    case 'Clock':
      return clock(config.referenceString, config.frameCount);
  }
}

export function fifoPageReplacement(
  referenceString: number[],
  frameCount: number,
): PageReplacementResult {
  validateInput(referenceString, frameCount);
  return fifo(referenceString, frameCount);
}

export function lruPageReplacement(
  referenceString: number[],
  frameCount: number,
): PageReplacementResult {
  validateInput(referenceString, frameCount);
  return lru(referenceString, frameCount);
}

export function optimalPageReplacement(
  referenceString: number[],
  frameCount: number,
): PageReplacementResult {
  validateInput(referenceString, frameCount);
  return optimal(referenceString, frameCount);
}

export function clockPageReplacement(
  referenceString: number[],
  frameCount: number,
): PageReplacementResult {
  validateInput(referenceString, frameCount);
  return clock(referenceString, frameCount);
}

export function checkBeladyAnomaly(
  referenceString: number[],
  frameCount = 3,
): BeladyAnomalyResult {
  const faultsAtFrameCount = fifoPageReplacement(
    referenceString,
    frameCount,
  ).pageFaults;
  const nextFrameCount = frameCount + 1;
  const faultsAtNextFrameCount = fifoPageReplacement(
    referenceString,
    nextFrameCount,
  ).pageFaults;

  return {
    frameCount,
    nextFrameCount,
    faultsAtFrameCount,
    faultsAtNextFrameCount,
    anomalyDetected: faultsAtNextFrameCount > faultsAtFrameCount,
  };
}

export const detectBeladyAnomaly = checkBeladyAnomaly;
