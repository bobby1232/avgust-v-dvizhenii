# Infrastructure Audit

Дата: 2026-11-28 (Europe/Moscow)

## Railway: актуальный Production

| Объект | Значение | Состояние |
|---|---|---|
| Project | `august-v-dvizhenii` (`5cf33a54-810c-46f6-b8cc-7e0e7d447629`) | active |
| Environment | `production` (`d404900d-8dcd-49a7-899b-4d2a6bc5da01`) | no staged changes |
| App | `avgust-v-dvizhenii` | SUCCESS, 1 replica, `us-west2` |
| App source | `bobby1232/avgust-v-dvizhenii@November_competition` | commit `fe23879` |
| Database | PostgreSQL 18, service `Postgres` | SUCCESS |
| Volume | `postgres-volume`, 5000 MB | mounted at `/var/lib/postgresql/data` |
| Cron | `november-cron` | SUCCESS; last checked run succeeded |
| Domain | `august.irlabs.tech` | target port 8080 |
| Buckets | none | — |
| Redis | not found | — |
| Project webhooks | none | — |

За последние 168 часов: app memory 0.067–0.372 GB; PostgreSQL disk вырос примерно с 0.656 до 0.684 GB; критических deployment failures не обнаружено. У PostgreSQL есть одно предупреждение платформы, но database audit API для аккаунта недоступен. В логах PostgreSQL обычные checkpoints размечены платформой как `error`; это не является само по себе аварией.

Проверка `GET https://august.irlabs.tech/api/health` вернула HTTP 200 и `{"status":"ok"}`. Заголовки `x-railway-*` подтверждают, что домен сейчас обслуживается Railway. В HTTP-логах 2026-11-28 cron endpoints и Telegram webhook отвечали 200. Обнаружены внешние сканирования `.env`, `.git` и WordPress-путей; ответы 404.

## Railway: старый/неактуальный project

`heartfelt-determination` (`08bad4a0-b31b-4e17-a125-782a81004d1a`) содержит только `avgust-v-dvizhenii` на branch `master`, commit `7a05c18`. Нет custom domain, прикладных variables, volume, database, cron или bucket. Сервис online, но не является пользовательской точкой входа.

## Секреты и интеграции

Подтверждены имена требуемых variables: `DATABASE_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `ADMIN_TELEGRAM_IDS`, `SESSION_SECRET`, `APP_URL`, `CRON_SECRET`, Telegram report IDs, schedule overrides и database pool settings. Значения не считывались и в репозиторий не записывались. Также есть legacy/неописанные `BOT_TOKEN` и `publishEachActivityEnabled`; перед переносом следует проверить, используются ли они.

## Home Server

Текущее execution environment не является домашним сервером: локальный Docker пуст, Coolify отсутствует, Tailscale CLI отсутствует, SSH key/config отсутствуют. Поэтому существующие Coolify applications, databases, volumes, backups, reverse proxy и SSL пока не проверены.

Для продолжения нужен один из вариантов:

1. Выполнять эту ветку в Codex-сессии непосредственно на домашнем сервере; либо
2. Предоставить этой сессии SSH-доступ к Tailscale host с ключом только для пользователя без повышения до root; либо
3. Предоставить read-only Coolify API token и URL, а для Docker/backup операций — ограниченный SSH-доступ.

Административные панели Coolify, PostgreSQL и SSH нельзя публиковать в интернет.
