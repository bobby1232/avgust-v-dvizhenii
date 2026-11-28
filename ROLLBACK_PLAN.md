# Rollback Plan

## Триггеры

- sustained 5xx/health failure;
- auth/session incompatibility;
- missing/corrupt data или FK/checksum mismatch;
- Telegram webhook failures/backlog;
- duplicate cron/business operations;
- неприемлемая внешняя доступность/latency.

## Процедура

1. Остановить home cron/worker и перевести home app в maintenance/read-only.
2. Зафиксировать отдельный dump Home после cutover — он содержит новые записи и не должен быть потерян.
3. Сравнить post-cutover записи с cutover watermark по PK/created_at/audit/ledger keys.
4. Если новых записей нет, вернуть DNS и Telegram webhook на сохранённую Railway точку, затем возобновить Railway app/cron.
5. Если новые записи есть, сначала применить одобренный reverse sync/merge в Railway test copy, проверить conflicts/checksums, затем в Railway Production.
6. Никогда не разрешать одновременно два scheduler или два writable Production.
7. После возврата проверить health, auth, webhook, cron и бизнес-метрики.

Railway resources, database, volume и deployment должны сохраняться весь observation window. Их удаление не является частью rollback и требует отдельного согласования.
