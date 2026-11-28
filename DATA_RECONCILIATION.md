# Data Reconciliation

Статус: **PENDING — live database access отсутствует**.

## Source of truth

Railway `august-v-dvizhenii/production/Postgres` является кандидатом на источник истины, потому что активные app, cron, domain и webhook traffic используют его. Это будет окончательно подтверждено только после сравнения с home database.

## Матрица

| Категория | Railway | Home | Решение |
|---|---|---|---|
| App commit | `fe23879` | unknown | home должен быть не старее |
| PostgreSQL | 18 | unknown | проверить совместимость restore |
| Schema/migrations | ожидаются 0000–0009 | unknown | live diff обязателен |
| Users/accounts | unknown count | unknown | merge по PK и Telegram business key |
| Activities/history | unknown | unknown | не заменять без conflict report |
| Achievements/draws | unknown | unknown | сохранить immutable history |
| Group feed/notifications | active | unknown | не запускать два dispatcher |
| Coin economy | present in code/migration | unknown | ledger reconciliation обязателен |
| Uploaded files | фото представлены внешними Telegram file IDs/URLs по коду; live check required | unknown | проверить доступность ссылок |

## Per-table result template

Для каждой таблицы должны быть заполнены: Railway count, Home count, missing PK/business keys, conflicting rows, duplicates, min/max timestamps, deterministic checksum, FK integrity. Сравнение только counts не принимается.

## Conflict policy

- Сначала immutable snapshots обеих сторон.
- Не использовать `INSERT ... ON CONFLICT DO UPDATE` без field-level conflict report.
- Ledger/audit/draw results объединять только append-only правилами.
- Для mutable profiles выбирать запись по подтверждённому `updated_at`; если timestamp отсутствует — ручная очередь конфликтов.
- После merge пересчитать sequences и повторить checksum/FK checks.
