# OS Lab Trainer

Мобильный тренажёр по операционным системам: пошаговое планирование CPU,
замещение страниц, генерация экзаменационных заданий и печатные лабораторные
отчёты.

**Production:** <https://os-lab-trainer.vercel.app>

## Возможности

- CPU Scheduling: FCFS, SJF, SRTF, Round Robin и приоритетное планирование;
- per-tick trace, интерактивный плеер, диаграмма Ганта и метрики `CT`, `TAT`,
  `WT`, `RT`;
- настройка RR quantum/tie-breaking, порядка приоритетов и сравнение алгоритмов
  Race Mode;
- Page Replacement: FIFO, LRU, Optimal и Clock (Second-Chance), сравнение hit/fault
  и проверка аномалии Белади;
- Exercise Trainer: случайные базовые и экзаменационные билеты с автопроверкой
  и разбором первого неверного шага;
- экспорт отчётов через системную печать браузера в PDF;
- адаптивная навигация и горизонтальная прокрутка диаграмм/таблиц на телефонах.

## Стек

- Next.js 16 App Router, React 19, TypeScript;
- Tailwind CSS 4;
- ESLint 10;
- Vitest 3 для тестов ядра.

Требуются Node.js 20.9 или новее и npm. Импорты из `src/` используют alias
`@/*`.

## Локальный запуск

```powershell
git clone https://github.com/adilet7272/os-lab-trainer.git
cd os-lab-trainer
npm install
npm run dev
```

Откройте <http://localhost:3000>.

Проверки и production-сборка:

```powershell
npm run lint
npm test
npm run build
npm start
```

## Структура проекта

```text
src/
  app/                   App Router, страница, layout и стили
  components/            UI симулятора, плееров, тренажёра и отчётов
  core/
    cpuScheduling.ts     FCFS, SJF, SRTF, RR, Priority
    pageReplacement.ts   FIFO, LRU, Optimal, Clock, Belady
    trainer.ts           генерация билетов и проверка ответов
    __tests__/           unit-тесты чистого ядра
```

Ядра находятся в `src/core/` и не зависят от React. UI использует их результаты,
включая per-tick trace и метрики.

## Деплой

Существующий проект Vercel подключён к GitHub-репозиторию
`adilet7272/os-lab-trainer`; production branch — `main`. Push в `main` запускает
production deployment автоматически. Build command — `npm run build`, Output
Directory — стандартный для Next.js.
