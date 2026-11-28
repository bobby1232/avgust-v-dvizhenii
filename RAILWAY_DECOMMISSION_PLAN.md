# Railway Decommission Plan

Railway не останавливался и не удалялся.

## Observation window

Минимум 72 часа после успешного cutover, предпочтительно 7 дней для Telegram/weekly job. В это время Railway database/volume/backups сохраняются, app и scheduler не должны выполнять Production writes.

## Dependency exit criteria

- DNS и Telegram webhook указывают на Home.
- Home variables не содержат Railway database/proxy/internal URLs.
- Network/log checks не показывают обращений к Railway.
- Scheduler/cron работает только на Home.
- Финальные Railway и Home backups проверены.
- Rollback с post-cutover data handling протестирован документально.

## Ресурсы-кандидаты после отдельного подтверждения

1. `november-cron` deployment.
2. `avgust-v-dvizhenii` deployment и custom domain binding.
3. Старый `heartfelt-determination` app.
4. PostgreSQL TCP proxy.
5. PostgreSQL service/volume — последними, только после retention window и финального backup.
6. Projects — только после удаления/архивации всех зависимостей.

Текущая стоимость и прогноз экономии недоступны через использованные read APIs; получить billing export перед decommission.
