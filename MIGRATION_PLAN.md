# План миграции Railway → Home Server

Дата аудита: 2026-11-28 (Europe/Moscow)

Рабочая ветка: `migration/home-server-2026-11-28`

Production-кандидат: Railway project `august-v-dvizhenii`, environment `production`

## Подтверждённая исходная архитектура

- Web/API/Telegram webhook: service `avgust-v-dvizhenii`, branch `November_competition`, commit `fe238799afbbc065560e3dcaab597ba4aaa45acd`.
- PostgreSQL 18: service `Postgres`, volume 5 GB.
- Scheduler: service `november-cron`, каждые 7 минут, вызывает group-feed и reminders; weekly-report добавляется по понедельникам в 09:00 MSK.
- Public entry point: `https://august.irlabs.tech`.
- Object Storage и Redis не обнаружены.
- Старый project `heartfelt-determination` не является текущим Production: один service, branch `master`, commit `7a05c18`, без домена, БД и прикладных variables.

## Стратегия

1. Получить read-only доступ к Coolify/Docker домашнего сервера и инвентаризировать существующие ресурсы.
2. Создать консистентные backups Railway PostgreSQL, домашней БД, volumes и конфигурации. Проверить восстановление.
3. Сравнить Railway и Home по схеме, PK, business keys, counts, временным диапазонам и checksum-пакетам.
4. Развернуть изолированный home staging с commit `fe23879`; не включать cron и не менять Telegram webhook.
5. Восстановить Railway dump в отдельную тестовую БД и выполнить smoke/integration проверки.
6. Выбрать merge или full replace только после подтверждения отсутствия уникальных home-записей.
7. Провести финальную сверку непосредственно перед cutover.
8. После отдельного подтверждения: maintenance/write freeze, финальный dump/sync, DNS/webhook switch, включение единственного scheduler.
9. Наблюдать минимум 72 часа; Railway не удалять.

## Текущая точка остановки

Cutover не разрешён и не выполнялся. Доступ к домашнему серверу и CLI-доступ к Railway PostgreSQL ещё не подтверждены. До устранения этих блокеров запрещено создавать дублирующий Production или изменять DNS/webhook.
