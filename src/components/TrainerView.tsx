'use client';

import { useState, type ChangeEvent } from 'react';

import { PdfExportButton } from '@/components/PdfExportButton';
import {
  addUserQuestionTicket,
  checkQuestionAnswer,
  generateSeededQuestionTicket,
  getVerifiedQuestionTickets,
  importQuestionTicketJson,
  materializeQuestionTicket,
} from '@/core/questionBank';
import type {
  CpuAnswer,
  PageAnswer,
  TrainerDifficulty,
  TrainerTopic,
  TrainerTicket,
  CpuCheckResult,
  PageCheckResult,
} from '@/core/trainer';
import type { StepVerdict } from '@/core/gradingTypes';
import type { QuestionBankTicket } from '@/core/questionBank';

const verdictLabels: Record<StepVerdict, string> = {
  exact_match: 'Верно',
  equivalent_match: 'Эквивалентно верно',
  root_cause_error: 'Корневая ошибка · 0 баллов',
  cascading_error: 'Каскад · полный балл',
  independent_error: 'Независимая ошибка · 0 баллов',
  missing_or_incomplete: 'Пропуск · 0 баллов',
  ungraded_downstream: 'Не оценивается из-за предыдущего шага',
};
const DEFAULT_SEED = 'egr6301-demo-001';

function parseFrameInput(value: string): number[] | null | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;

  const tokens = trimmed.split(/[,\s]+/);
  if (tokens.some((token) => !/^\d+$/.test(token))) return null;
  return tokens.map(Number);
}

export function TrainerView() {
  const [topic, setTopic] = useState<TrainerTopic>('CPU Scheduling');
  const [difficulty, setDifficulty] = useState<TrainerDifficulty>('base');
  const [activeQuestion, setActiveQuestion] = useState<QuestionBankTicket>(() =>
    generateSeededQuestionTicket('CPU Scheduling', 'base', DEFAULT_SEED),
  );
  const [ticket, setTicket] = useState<TrainerTicket>(() =>
    materializeQuestionTicket(
      generateSeededQuestionTicket('CPU Scheduling', 'base', DEFAULT_SEED),
    ),
  );
  const [seed, setSeed] = useState(DEFAULT_SEED);
  const [verifiedTickets] = useState(() => getVerifiedQuestionTickets());
  const [userTickets, setUserTickets] = useState<QuestionBankTicket[]>([]);
  const [selectedQuestionId, setSelectedQuestionId] = useState(
    () => verifiedTickets[0]?.id ?? '',
  );
  const [questionBankMessage, setQuestionBankMessage] = useState('');
  const [cpuAnswers, setCpuAnswers] = useState<Record<string, Record<string, number>>>({});
  const [cpuExecutionOrder, setCpuExecutionOrder] = useState<
    Array<string | null | undefined>
  >([]);
  const [avgWaiting, setAvgWaiting] = useState('');
  const [avgTurnaround, setAvgTurnaround] = useState('');
  const [pageFaults, setPageFaults] = useState('');
  const [pageHits, setPageHits] = useState('');
  const [pageSteps, setPageSteps] = useState<Array<'H' | 'F'>>([]);
  const [pageFramesAfter, setPageFramesAfter] = useState<string[]>([]);
  const [checkResult, setCheckResult] = useState<
    CpuCheckResult | PageCheckResult | null
  >(null);
  const [showReference, setShowReference] = useState(false);

  const resetAnswers = () => {
    setCpuAnswers({});
    setCpuExecutionOrder([]);
    setAvgWaiting('');
    setAvgTurnaround('');
    setPageFaults('');
    setPageHits('');
    setPageSteps([]);
    setPageFramesAfter([]);
    setCheckResult(null);
    setShowReference(false);
  };

  const installQuestion = (question: QuestionBankTicket) => {
    setActiveQuestion(question);
    setTicket(materializeQuestionTicket(question));
    setTopic(question.category);
    setDifficulty(question.difficulty);
    setSeed(question.seed);
    setSelectedQuestionId(
      question.source === 'seeded' ? '' : question.id,
    );
    resetAnswers();
  };

  const newTicket = () => {
    if (!seed.trim()) {
      setQuestionBankMessage('Введите seed, чтобы создать воспроизводимый билет.');
      return;
    }
    const next = generateSeededQuestionTicket(topic, difficulty, seed);
    installQuestion(next);
    setQuestionBankMessage(`Билет создан. Seed: ${next.seed}`);
  };

  const setNewTopic = (nextTopic: TrainerTopic) => {
    if (!seed.trim()) {
      setQuestionBankMessage('Введите seed перед выбором нового билета.');
      return;
    }
    installQuestion(
      generateSeededQuestionTicket(nextTopic, difficulty, seed),
    );
    setQuestionBankMessage('');
  };

  const setNewDifficulty = (nextDifficulty: TrainerDifficulty) => {
    if (!seed.trim()) {
      setQuestionBankMessage('Введите seed перед выбором нового билета.');
      return;
    }
    installQuestion(
      generateSeededQuestionTicket(topic, nextDifficulty, seed),
    );
    setQuestionBankMessage('');
  };

  const loadSelectedQuestion = () => {
    const selected = [...verifiedTickets, ...userTickets].find(
      (question) => question.id === selectedQuestionId,
    );
    if (!selected) {
      setQuestionBankMessage('Выберите билет из банка.');
      return;
    }
    installQuestion(selected);
    setQuestionBankMessage(
      selected.verification === 'verified'
        ? `Загружен проверенный билет ${selected.id}.`
        : `Загружен пользовательский билет ${selected.id}; он не проверен.`,
    );
  };

  const importQuestionFile = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    let text: string;
    try {
      text = await file.text();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      setQuestionBankMessage(`Не удалось прочитать файл: ${message}`);
      input.value = '';
      return;
    }

    const imported = importQuestionTicketJson(text);
    if (!imported.valid) {
      setQuestionBankMessage(
        `Импорт отклонён: ${imported.errors.join('; ')}`,
      );
      input.value = '';
      return;
    }

    const addition = addUserQuestionTicket(
      [...verifiedTickets, ...userTickets],
      imported.ticket,
    );
    if (!addition.valid) {
      setQuestionBankMessage(
        `Билет не добавлен: ${addition.errors.join('; ')}`,
      );
      input.value = '';
      return;
    }

    setUserTickets((current) => [...current, addition.ticket]);
    setSelectedQuestionId(addition.ticket.id);
    installQuestion(addition.ticket);
    setQuestionBankMessage(
      `Билет добавлен как непроверенный пользовательский материал: ${addition.ticket.id}.`,
    );
    input.value = '';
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

  const updateCpuExecution = (
    tick: number,
    value: string,
    traceLength: number,
  ) => {
    setCpuExecutionOrder((current) => {
      const next = Array.from(
        { length: traceLength },
        (_, index) => current[index],
      );
      next[tick] = value === ''
        ? undefined
        : value === '__idle'
          ? null
          : value;
      return next;
    });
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
        executionOrder: cpuExecutionOrder.some((tick) => tick !== undefined)
          ? cpuExecutionOrder
          : undefined,
      };
      setCheckResult(checkQuestionAnswer(activeQuestion, answer));
    } else {
      const answer: PageAnswer = {
        pageFaults: pageFaults === '' ? undefined : Number(pageFaults),
        pageHits: pageHits === '' ? undefined : Number(pageHits),
        steps: pageSteps.length
          ? pageSteps
          : undefined,
        framesAfter: pageFramesAfter.some((value) => value.trim() !== '')
          ? ticket.referenceString.map((_, index) =>
              parseFrameInput(pageFramesAfter[index] ?? ''),
            )
          : undefined,
      };
      setCheckResult(checkQuestionAnswer(activeQuestion, answer));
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

  const gradingReport = checkResult?.gradingReport;

  return (
    <section className="space-y-4">
      <div className="flex justify-end">
        <PdfExportButton>
          <h1 className="report-title">Лабораторный отчёт · Тренажёр</h1>
          <p className="report-subtitle">OS Lab Trainer</p>
          <section className="report-section">
            <h2>Текущий билет</h2>
            <p>
              Ticket ID: {activeQuestion.id} · Seed: {activeQuestion.seed} ·
              {' '}{activeQuestion.generatorVersion}
            </p>
            <p>
              Статус: {activeQuestion.verification === 'verified'
                ? 'проверенный'
                : 'непроверенный пользовательский/генерируемый'}
            </p>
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
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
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
          <label className="control-label">
            Seed
            <input
              className="number-input mt-2"
              type="text"
              value={seed}
              onChange={(event) => setSeed(event.target.value)}
              aria-label="Seed билета"
            />
          </label>
          <button type="button" className="new-task-button" onClick={newTicket}>
            Новая по seed
          </button>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className="control-label">
            Проверенные и пользовательские билеты
            <select
              className="number-input mt-2"
              value={selectedQuestionId}
              onChange={(event) => setSelectedQuestionId(event.target.value)}
            >
              <option value="">Выберите билет из банка</option>
              {[...verifiedTickets, ...userTickets].map((question) => (
                <option key={question.id} value={question.id}>
                  {question.title}
                  {question.verification === 'verified'
                    ? ' · проверен'
                    : ' · пользовательский, непроверен'}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="reference-button"
            onClick={loadSelectedQuestion}
          >
            Загрузить билет
          </button>
        </div>
        <details className="mt-3">
          <summary className="control-label cursor-pointer">
            Импорт пользовательского билета (.json)
          </summary>
          <div className="mt-2 space-y-2">
            <input
              type="file"
              accept="application/json,.json"
              onChange={importQuestionFile}
              aria-label="Импортировать JSON-билет"
            />
            <p className="muted text-xs">
              Schema v1: schemaVersion, id, title, category, difficulty, seed,
              generatorVersion, source, verification, tags и input.
              Импортированные билеты всегда помечаются как непроверенные.
            </p>
            <details>
              <summary className="control-label cursor-pointer">
                Пример JSON-билета
              </summary>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-black/20 p-3 text-xs">
{`{
  "schemaVersion": 1,
  "id": "my-cpu-001",
  "title": "FCFS practice",
  "category": "CPU Scheduling",
  "difficulty": "base",
  "seed": "my-seed-001",
  "generatorVersion": "user-v1",
  "source": "user-authored",
  "verification": "unverified",
  "tags": ["cpu", "fcfs"],
  "input": {
    "algorithm": "FCFS",
    "processes": [
      { "id": "P1", "arrivalTime": 0, "burstTime": 3 }
    ]
  }
}`}
              </pre>
            </details>
          </div>
        </details>
        {questionBankMessage && (
          <p className="muted mt-2 text-sm" role="status">
            {questionBankMessage}
          </p>
        )}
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
            <p className="muted mt-1 text-xs">
              {activeQuestion.id} · seed {activeQuestion.seed} ·{' '}
              {activeQuestion.verification === 'verified'
                ? 'проверенный билет'
                : 'непроверенный материал'}
            </p>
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
            <div>
              <p className="status-label">Диаграмма по тикам (включая IDLE)</p>
              <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {ticket.reference.trace.map((step, index) => {
                  const selected = cpuExecutionOrder[index];
                  const selectValue = selected === null
                    ? '__idle'
                    : selected ?? '';
                  return (
                    <label className="control-label" key={step.tick}>
                      Тик {step.tick}
                      <select
                        className={`number-input mt-1 ${
                          checkResult && 'gradingReport' in checkResult
                            ? getFieldState(`Gantt · тик ${step.tick}`)
                            : ''
                        }`}
                        value={selectValue}
                        onChange={(event) =>
                          updateCpuExecution(
                            index,
                            event.target.value,
                            ticket.reference.trace.length,
                          )
                        }
                        aria-label={`Процесс на тике ${step.tick}`}
                      >
                        <option value="">—</option>
                        <option value="__idle">IDLE</option>
                        {ticket.processes.map((process) => (
                          <option key={process.id} value={process.id}>
                            {process.id}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                })}
              </div>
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
              <p className="muted mt-1 text-xs">
                Для проверки продолжения от своего состояния укажите фреймы
                после шага.
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {ticket.referenceString.map((page, index) => (
                  <div
                    key={`${page}-${index}-answer`}
                    className="min-w-0"
                  >
                    <button
                      type="button"
                      className={
                        pageSteps[index]
                          ? `hit-fault-button w-full ${pageSteps[index] === 'H' ? 'hit' : 'fault'} ${checkResult && 'fields' in checkResult ? getFieldState(`Шаг ${index + 1}`) : ''}`
                          : 'hit-fault-button w-full'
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
                    <input
                      className={`answer-input mt-2 w-full ${
                        parseFrameInput(pageFramesAfter[index] ?? '') === null
                          ? 'field-error'
                          : ''
                      }`}
                      type="text"
                      inputMode="text"
                      placeholder="Фреймы после шага"
                      value={pageFramesAfter[index] ?? ''}
                      aria-label={`Фреймы после шага ${index + 1}`}
                      aria-invalid={
                        parseFrameInput(pageFramesAfter[index] ?? '') === null
                      }
                      onChange={(event) =>
                        setPageFramesAfter((current) => {
                          const next = [...current];
                          next[index] = event.target.value;
                          return next;
                        })
                      }
                    />
                    {parseFrameInput(pageFramesAfter[index] ?? '') === null && (
                      <span className="muted text-xs">
                        Используйте номера страниц через запятую
                      </span>
                    )}
                  </div>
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
        <>
          <div className="score-grid">
            <div className="score-card">
              <p className="status-label">Баллы</p>
              <p className="score-value">
                {gradingReport?.earnedScore ?? checkResult.correctFields}/
                {gradingReport?.possibleScore ?? checkResult.totalFields}
              </p>
              <p className="muted">
                {checkResult.correctFields}/{checkResult.totalFields} полей верно
              </p>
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

          {gradingReport && (
            <section className="panel space-y-3 p-3 sm:p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="panel-title">Разбор по шагам</h2>
                <p className="muted text-sm">
                  {gradingReport.earnedScore}/{gradingReport.possibleScore} баллов
                  {gradingReport.excludedScoreWeight > 0 &&
                    ` · вне оценки: ${gradingReport.excludedScoreWeight}`}
                </p>
              </div>
              {gradingReport.steps.map((step, index) => (
                <article
                  className="breakdown-card"
                  key={`${step.field}-${step.stepIndex}-${index}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm">{step.field}</strong>
                    <span className="tick-badge">
                      {verdictLabels[step.verdict]} · {step.earnedScore}/{step.scoreWeight}
                    </span>
                  </div>
                  {step.rootCauseStepIndex !== null && (
                    <p className="muted mt-2 text-xs">
                      {step.verdict === 'cascading_error'
                        ? `Причина: шаг ${step.rootCauseStepIndex + 1} · глубина каскада ${step.cascadeDepth}`
                        : `Корневая точка: шаг ${step.rootCauseStepIndex + 1}`}
                    </p>
                  )}
                  {step.counterfactualStepCheck !== 'not_applicable' && (
                    <p className="muted mt-1 text-xs">
                      Counterfactual: {step.counterfactualStepCheck}
                    </p>
                  )}
                  <p className="muted mt-1 text-xs">
                    Ответ: {step.actual ?? '—'} · эталон: {step.expected ?? '—'}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-slate-200">
                    {step.reason}
                  </p>
                </article>
              ))}
              {checkResult && 'ganttDiagnostics' in checkResult &&
                checkResult.ganttDiagnostics && (
                  <p className="muted text-xs">
                    Интервалы/переключения: отдельно от per-tick score —{' '}
                    {checkResult.ganttDiagnostics.intervalsMatch
                      ? 'совпадают'
                      : 'различаются или ответ неполный'}
                  </p>
                )}
            </section>
          )}
        </>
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
