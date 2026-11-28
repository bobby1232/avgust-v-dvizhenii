# Production Cutover Runbook

Выполнять только после явного подтверждения пользователя и заполненного DATA_RECONCILIATION.md.

## Preconditions

- Проверенные backups Railway и Home, плюс restore test.
- Home staging на commit `fe23879` или явно утверждённом более новом commit.
- Все smoke/integration tests пройдены; реальные Telegram notifications отключены в staging.
- DNS TTL заранее снижен; текущие DNS records сохранены.
- Известен и протестирован публичный ingress. Tailscale Serve не подходит обычным пользователям; допустим Coolify reverse proxy/public IP, Cloudflare Tunnel или согласованный Funnel с учётом ограничений.
- Rollback owner и окно работ согласованы.

## Sequence

1. Зафиксировать start time, DNS, webhook info, Railway deployment IDs и home deployment ID.
2. Включить maintenance/write freeze на Railway; остановить только Railway cron/dispatch after confirmation.
3. Убедиться в отсутствии долгих write transactions.
4. Снять финальный consistent custom dump и checksum.
5. Применить финальный restore/sync в home target; migrations отдельно не запускать, если dump уже содержит итоговую schema.
6. Выполнить counts, PK/business-key diff, checksum batches, FK/orphan и sequence checks.
7. Запустить home app с cron/worker выключенными; проверить `/api/health`, auth, read-only business flows.
8. Переключить DNS/public ingress на Home и дождаться внешнего HTTP 200 + valid TLS.
9. Перенастроить Telegram webhook на тот же public domain/secret; проверить `getWebhookInfo` без отправки пользователям.
10. Включить ровно один home scheduler. Railway scheduler оставить выключенным.
11. Проверить отсутствие egress к `*.railway.internal`, Railway proxy hostname и Railway database.
12. Наблюдать errors, latency, database connections, disk, cron idempotency и Telegram pending updates.

## Go/no-go

No-go при checksum/FK расхождениях, невалидном TLS, failed auth, Telegram backlog/error, отсутствии проверенного rollback или уникальных несогласованных home-записях.
