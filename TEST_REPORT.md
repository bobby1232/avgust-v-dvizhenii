# Test Report

Дата: 2026-11-28. Commit under test: `fe23879`.

| Проверка | Результат |
|---|---|
| Production build (`npm run build`) | PASS |
| Unit/static suite (`npm test`) | FAIL: 58 pass, 1 fail, 2 skipped |
| Lint (`npm run lint`) | FAIL: 11 errors, 10 warnings |
| Public `/api/health` | PASS, HTTP 200 |
| Railway deployments | PASS, app/db/cron SUCCESS |
| Recent cron HTTP calls | PASS, group-feed/reminders 200 |
| Recent Telegram webhook HTTP | PASS, observed 200 |
| Database integration/migration restore | SKIPPED: disposable DB not available |
| Home staging smoke | BLOCKED: no Home access |

Unit failure: test expects old phrase `Добро пожаловать в GOSUP GAMES`, while current Production code intentionally says `Добро пожаловать в «Ноябрь в движении»`. Это stale test либо незадокументированная regression; application code не менялся в рамках аудита.

Lint failures существуют в Production commit и включают React hook/compiler rules, synchronous Telegram SDK script, `any` types и `prefer-const`. Build/TypeScript проходит. Исправлять их следует отдельным безопасным change set с regression testing.

Railway deploy logs содержат несколько `Failed to find Server Action` запросов, вероятно от устаревших/сканирующих клиентов. Массового 5xx не обнаружено.
