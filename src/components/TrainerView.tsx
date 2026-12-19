'use client';

import { useState } from 'react';

import {
  checkCpuAnswer,
  checkPageAnswer,
  generateTrainerTicket,
} from '@/core/trainer';
import { PdfExportButton } from '@/components/PdfExportButton';
import type {
  CpuAnswer,
  CpuCheckResult,
  CpuTicket,
  PageAnswer,
  PageCheckResult,
  PageTicket,
  TrainerDifficulty,
  TrainerTopic,
  TrainerTicket,
} from '@/core/trainer';

export function TrainerView() {
  const [topic, setTopic] = useState<TrainerTopic>('CPU Scheduling');
  const [difficulty, setDifficulty] = useState<TrainerDifficulty>('base');
  const [ticket, setTicket] = useState<TrainerTicket>(() =>
    generateTrainerTicket('CPU Scheduling', 'base'),
  );
  const [cpuAnswers, setCpuAnswers] = useState<Record<string, Record<string, number>>>({});
  const [avgWaiting, setAvgWaiting] = useState('');
  const [avgTurnaround, setAvgTurnaround] = useState('');
  const [pageFaults, setPageFaults] = useState('');
  const [pageHits, setPageHits] = useState('');
  const [pageSteps, setPageSteps] = useState<Array<'H' | 'F'>>([]);
  const [checkResult, setCheckResult] = useState<
    CpuCheckResult | PageCheckResult | null
  >(null);
  const [showReference, setShowReference] = useState(false);

  const newTicket = () => {
    const next = generateTrainerTicket(topic, difficulty);
    setTicket(next);
    setCpuAnswers({});
    setAvgWaiting('');
    setAvgTurnaround('');
    setPageFaults('');
    setPageHits('');
    setPageSteps([]);
    setCheckResult(null);
    setShowReference(false);
  };

  const setNewTopic = (nextTopic: TrainerTopic) => {
    setTopic(nextTopic);
    setTicket(generateTrainerTicket(nextTopic, difficulty));
    setCpuAnswers({});
    setAvgWaiting('');
    setAvgTurnaround('');
    setPageFaults('');
    setPageHits('');
    setPageSteps([]);
    setCheckResult(null);
    setShowReference(false);
  };

  const setNewDifficulty = (nextDifficulty: TrainerDifficulty) => {
    setDifficulty(nextDifficulty);
    setTicket(generateTrainerTicket(topic, nextDifficulty));
    setCheckResult(null);
    setShowReference(false);
  };

  const updateCpuMetric = (
    id: string,
    field: 'completionTime' | 'turnaroundTime' | 'waitingTime' | 'responseTime',
    value: string,
  ) => {
    setCpuAnswers((current) => ({
      ...current,
      [id]: {
        ...current[id],
        [field]: value === '' ? Number.NaN : Number(value),
      },
    }));
  };

  const checkAnswer = () => {
    if (ticket.topic === 'CPU Scheduling') {
      const answer: CpuAnswer = {
        metrics: ticket.reference.metrics.map((metric) => ({
          id: metric.id,
          completionTime: cpuAnswers[metric.id]?.completionTime,
          turnaroundTime: cpuAnswers[metric.id]?.turnaroundTime,
          waitingTime: cpuAnswers[metric.id]?.waitingTime,
          responseTime: cpuAnswers[metric.id]?.responseTime,
        })),
        avgWaiting: avgWaiting === '' ? undefined : Number(avgWaiting),
        avgTurnaround: avgTurnaround === '' ? undefined : Number(avgTurnaround),
      };
      setCheckResult(checkCpuAnswer(ticket as CpuTicket, answer));
    } else {
      const answer: PageAnswer = {
        pageFaults: pageFaults === '' ? undefined : Number(pageFaults),
        pageHits: pageHits === '' ? undefined : Number(pageHits),
        steps: pageSteps.length
          ? pageSteps
          : undefined,
      };
      setCheckResult(checkPageAnswer(ticket as PageTicket, answer));
    }
  };

  const getFieldState = (field: string) => {
    if (!checkResult) return '';
    const status = checkResult.fields.find((item) => item.field === field);
    return status?.correct ? 'field-correct' : 'field-error';
  };

  const mismatchText =
    checkResult && 'firstMismatchTick' in checkResult
      ? checkResult.firstMismatchTick !== null
        ? `Тик ${checkResult.firstMismatchTick}`
        : null
      : checkResult && 'firstMismatchStep' in checkResult
        ? checkResult.firstMismatchStep !== null
          ? `Шаг ${checkResult.firstMismatchStep + 1}`
          : null
        : null;

  return (
    <section className="space-y-4">
      <div className="flex justify-end">
        <PdfExportButton>
          <h1 className="report-title">Лабораторный отчёт · Тренажёр</h1>
          <p className="report-subtitle">OS Lab Trainer</p>
          <section className="report-section">
            <h2>Текущий билет</h2>
            {ticket.topic === 'CPU Scheduling' ? (
              <>
                <p>
                  Тема: CPU Scheduling · Сложность: {ticket.difficulty === 'base' ? 'Базовый' : 'Экзамен EGR6301'}
                </p>
                <p>
                  Алгоритм: {ticket.algorithm}
                  {ticket.algorithm === 'RR' && ` · квант ${ticket.quantum} · ${ticket.tieBreakingRule}`}
                </p>
                <p>
                  Процессы: {ticket.processes.map((process) =>
                    `${process.id}(AT ${process.arrivalTime}, BT ${process.burstTime}, PRI ${process.priority ?? '—'})`,
                  ).join('; ')}
                </p>
              </>
            ) : (
              <>
                <p>
                  Тема: Page Replacement · Сложность: {ticket.difficulty === 'base' ? 'Базовый' : 'Экзамен EGR6301'}
                </p>
                <p>
                  Алгоритм: {ticket.algorithm} · Фреймы: {ticket.frameCount}
                </p>
                <p>Строка обращений: {ticket.referenceString.join(', ')}</p>
              </>
            )}
          </section>
          <section className="report-section">
            <h2>Проверка</h2>
            <p>
              {checkResult
                ? `Счёт: ${checkResult.correctFields}/${checkResult.totalFields} полей верно`
                : 'Ответ ещё не проверен'}
            </p>
            {mismatchText && checkResult?.reason && (
              <p>
                Последний разбор ошибки ({mismatchText}): {checkResult.reason}
              </p>
            )}
          </section>
        </PdfExportButton>
      </div>
      <div className="panel p-3 sm:p-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <label className="control-label">
            Тема
            <select
              className="number-input mt-2"
              value={topic}
              onChange={(event) => setNewTopic(event.target.value as TrainerTopic)}
            >
              <option value="CPU Scheduling">CPU Scheduling</option>
              <option value="Page Replacement">Page Replacement</option>
            </select>
          </label>
          <label className="control-label">
            Сложность
            <select
              className="number-input mt-2"
              value={difficulty}
              onChange={(event) =>
                setNewDifficulty(event.target.value as TrainerDifficulty)
              }
            >
              <option value="base">Базовый</option>
              <option value="exam">Экзамен EGR6301</option>
            </select>
          </label>
          <button type="button" className="new-task-button" onClick={newTicket}>
            + Новая задача
          </button>
        </div>
      </div>

      <div className="panel overflow-hidden">
        <div className="panel-heading">
          <div>
            <p className="panel-kicker">Билет</p>
            <h2 className="panel-title">
              {ticket.topic === 'CPU Scheduling'
                ? ticket.algorithm
                : `${ticket.algorithm} · ${ticket.frameCount} фрейма`}
            </h2>
          </div>
          {ticket.topic === 'CPU Scheduling' && ticket.algorithm === 'RR' && (
            <span className="tick-badge">
              квант {ticket.quantum} · {ticket.tieBreakingRule}
            </span>
          )}
        </div>

        {ticket.topic === 'CPU Scheduling' ? (
          <div className="space-y-4 border-t border-white/8 p-3 sm:p-4">
            <div className="overflow-x-auto">
              <table className="metrics-table min-w-[460px]">
                <thead>
                  <tr>
                    <th>Процесс</th>
                    <th>AT</th>
                    <th>BT</th>
                    <th>Priority</th>
                    <th>CT</th>
                    <th>TAT</th>
                    <th>WT</th>
                    <th>RT</th>
                  </tr>
                </thead>
                <tbody>
                  {ticket.processes.map((process) => (
                    <tr key={process.id}>
                      <td><strong>{process.id}</strong></td>
                      <td>{process.arrivalTime}</td>
                      <td>{process.burstTime}</td>
                      <td>{process.priority ?? '—'}</td>
                      {([
                        ['completionTime', 'CT'],
                        ['turnaroundTime', 'TAT'],
                        ['waitingTime', 'WT'],
                        ['responseTime', 'RT'],
                      ] as const).map(([field, label]) => (
                        <td key={field}>
                          <input
                            className={`answer-input ${getFieldState(`${process.id}.${label}`)}`}
                            type="number"
                            inputMode="decimal"
                            value={
                              Number.isNaN(cpuAnswers[process.id]?.[field])
                                ? ''
                                : cpuAnswers[process.id]?.[field] ?? ''
                            }
                            onChange={(event) =>
                              updateCpuMetric(process.id, field, event.target.value)
                            }
                            aria-label={`${process.id} ${label}`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="control-label">
                Среднее WT
                <input
                  className={`number-input mt-2 ${getFieldState('Avg WT')}`}
                  type="number"
                  inputMode="decimal"
                  value={avgWaiting}
                  onChange={(event) => setAvgWaiting(event.target.value)}
                />
              </label>
              <label className="control-label">
                Среднее TAT
                <input
                  className={`number-input mt-2 ${getFieldState('Avg TAT')}`}
                  type="number"
                  inputMode="decimal"
                  value={avgTurnaround}
                  onChange={(event) => setAvgTurnaround(event.target.value)}
                />
              </label>
            </div>
          </div>
        ) : (
          <div className="space-y-4 border-t border-white/8 p-3 sm:p-4">
            <div>
              <p className="status-label">Строка обращений</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {ticket.referenceString.map((page, index) => (
                  <span key={`${page}-${index}`} className="page-token">
                    {page}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="control-label">
                Page faults
                <input
                  className={`number-input mt-2 ${getFieldState('Page Faults')}`}
                  type="number"
                  inputMode="decimal"
                  value={pageFaults}
                  onChange={(event) => setPageFaults(event.target.value)}
                />
              </label>
              <label className="control-label">
                Page hits
                <input
                  className={`number-input mt-2 ${getFieldState('Page Hits')}`}
                  type="number"
                  inputMode="decimal"
                  value={pageHits}
                  onChange={(event) => setPageHits(event.target.value)}
                />
              </label>
            </div>

            <div>
              <p className="status-label">Hit / Fault по каждому шагу</p>
              <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">
                {ticket.referenceString.map((page, index) => (
                  <button
                    key={`${page}-${index}-answer`}
                    type="button"
                    className={
                      pageSteps[index]
                        ? `hit-fault-button ${pageSteps[index] === 'H' ? 'hit' : 'fault'} ${checkResult && 'fields' in checkResult ? getFieldState(`Шаг ${index + 1}`) : ''}`
                        : 'hit-fault-button'
                    }
                    onClick={() =>
                      setPageSteps((current) => {
                        const next = [...current];
                        while (next.length <= index) next.push('H');
                        if (current[index] === undefined) {
                          next[index] = 'H';
                        } else {
                          next[index] = next[index] === 'H' ? 'F' : 'H';
                        }
                        return next;
                      })
                    }
                  >
                    <span>{page}</span>
                    {pageSteps[index] ?? '—'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <button type="button" className="check-button" onClick={checkAnswer}>
          Проверить ответ
        </button>
        <button
          type="button"
          className="reference-button"
          onClick={() => setShowReference((visible) => !visible)}
        >
          {showReference ? 'Скрыть эталон' : 'Показать эталон'}
        </button>
      </div>

      {checkResult && (
        <div className="score-grid">
          <div className="score-card">
            <p className="status-label">Результат</p>
            <p className="score-value">
              {checkResult.correctFields}/{checkResult.totalFields}
            </p>
            <p className="muted">полей верно</p>
          </div>
          {mismatchText && (
            <div className="breakdown-card">
              <p className="status-label">Разбор ошибки · {mismatchText}</p>
              <p className="mt-2 text-sm leading-6 text-slate-200">
                {checkResult.reason}
              </p>
            </div>
          )}
        </div>
      )}

      {showReference && (
        <div className="panel overflow-hidden">
          <div className="panel-heading">
            <div>
              <p className="panel-kicker">Эталон</p>
              <h2 className="panel-title">Правильный ответ</h2>
            </div>
          </div>
          {ticket.topic === 'CPU Scheduling' ? (
            <div className="overflow-x-auto border-t border-white/8">
              <table className="metrics-table min-w-[480px]">
                <thead>
                  <tr><th>ID</th><th>CT</th><th>TAT</th><th>WT</th><th>RT</th></tr>
                </thead>
                <tbody>
                  {ticket.reference.metrics.map((metric) => (
                    <tr key={metric.id}>
                      <td><strong>{metric.id}</strong></td>
                      <td>{metric.completionTime}</td>
                      <td>{metric.turnaroundTime}</td>
                      <td>{metric.waitingTime}</td>
                      <td>{metric.responseTime}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto border-t border-white/8 p-3">
              <div className="reference-steps">
                {ticket.reference.trace.map((step) => (
                  <div key={step.step} className={step.hit ? 'reference-hit' : 'reference-fault'}>
                    <strong>{step.step + 1}. {step.page}</strong>
                    <span>{step.hit ? 'H' : 'F'}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-sm text-slate-300">
                Faults: {ticket.reference.pageFaults} · Hits: {ticket.reference.pageHits}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
