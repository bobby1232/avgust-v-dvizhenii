# Database Inventory

## Source database

- Railway PostgreSQL major: 18.
- Persistent volume: 5000 MB; observed used space approximately 0.684 GB.
- Public TCP proxy существует, но credentials не выводились. Railway CLI OAuth успешно настроен. Public proxy port 14270 и `ssh.railway.com:22` возвращают `connection refused` даже при разовом прямом сетевом запуске. Временный SSH key был зарегистрирован для проверки и затем полностью удалён; проблема не связана с отсутствием ключа.
- Реальная schema/row inventory заблокирована до CLI/SQL-доступа.

## Ожидаемая схема по commit `fe23879`

Миграции `0000`–`0009` зарегистрированы в Drizzle journal. Ожидаемые business tables:

`competitions`, `users`, `activities`, `audit_logs`, `activity_types`, `activity_days`, `achievement_definitions`, `user_achievements`, `notification_logs`, `contest_settings`, `weekly_themes`, `group_workouts`, `weekly_reports`, `bot_updates`, `draws`, `draw_participants`, `draw_winners`, `broadcast_runs`, `broadcast_results`, `group_feed_events`, `coin_wallets`, `coin_ledger`, `coin_transfers`, `coin_products`, `coin_orders`, `coin_challenges`, `coin_challenge_members`, `coin_team_funds`, `coin_team_contributions`.

Критичные uniqueness/dedupe constraints включают Telegram user ID, один active competition, activity days, achievement awards, notification sends, draw participants/winners, broadcast results, group feed dedupe keys и coin ledger references.

## Обязательная live-инвентаризация

До восстановления необходимо получить из каждой БД:

- `server_version`, extensions, schemas, roles/owners без password hashes;
- tables, columns, types, defaults, sequences;
- PK/FK/unique/check constraints, indexes;
- views, materialized views, functions, triggers;
- `__drizzle_migrations`/migration journal state;
- counts и min/max timestamps по каждой таблице;
- orphan checks по всем FK;
- sequence last values относительно max PK;
- checksum-пакеты по стабильному порядку PK.

Таблицы с Telegram IDs, display names и другим PII нельзя выгружать в отчёт. Отчёт содержит только агрегаты.
