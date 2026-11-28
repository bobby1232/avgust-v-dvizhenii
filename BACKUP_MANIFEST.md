# Backup Manifest

Статус: **не выполнено; создание backup заблокировано доступом**.

Ни один dump не объявлен созданным или проверенным. Секреты и персональные данные в Git не помещались.

| Artifact | Status | Required verification |
|---|---|---|
| Railway PostgreSQL custom dump | BLOCKED: outbound connections to Railway ports 14270 and 22 are refused by the execution network | `pg_restore --list`, isolated restore, SHA-256 |
| Railway native volume snapshot | BLOCKED: Railway database/backup tools are not enabled for this account | verify completion, size and retention |
| Railway globals/metadata | BLOCKED | roles/owners inventory without secrets |
| Home PostgreSQL custom dump | BLOCKED: no home access | isolated restore, SHA-256 |
| Home application volumes | BLOCKED | archive listing + SHA-256 |
| Coolify configuration snapshot | BLOCKED | redact secrets, restricted permissions |
| Infrastructure snapshot | partial | Railway inventory captured in audit docs |

## Выполненные безопасные попытки

- Railway CLI OAuth успешно завершён.
- Public PostgreSQL endpoint проверен через PostgreSQL 18 client: TCP connection refused.
- Временный Ed25519 key `codex-migration-20261128` был зарегистрирован и проверен, но `ssh.railway.com:22` также недоступен из execution network.
- Регистрация временного ключа удалена; обе локальные копии private/public key удалены. В Railway остался только исходный `server-access`.
- Запрос штатного manual volume backup отклонён платформой: database tools для аккаунта не включены.

## Storage requirements

- Directory mode `0700`, files `0600`.
- Не хранить dumps внутри Git worktree или публичного web root.
- Имена: UTC timestamp + source + database + commit.
- Manifest должен содержать size, SHA-256, tool versions, source server version, restore-test result и retention date.

## Acceptance gate

Cutover запрещён, пока оба database dumps не восстановлены в изолированные test databases и результат `pg_restore`/integrity checks не задокументирован.
