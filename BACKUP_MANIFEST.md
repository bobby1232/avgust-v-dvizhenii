# Backup Manifest

Статус: **не выполнено; создание backup заблокировано доступом**.

Ни один dump не объявлен созданным или проверенным. Секреты и персональные данные в Git не помещались.

| Artifact | Status | Required verification |
|---|---|---|
| Railway PostgreSQL custom dump | BLOCKED: public TCP proxy refuses this runner; Railway SSH has no local private key | `pg_restore --list`, isolated restore, SHA-256 |
| Railway globals/metadata | BLOCKED | roles/owners inventory without secrets |
| Home PostgreSQL custom dump | BLOCKED: no home access | isolated restore, SHA-256 |
| Home application volumes | BLOCKED | archive listing + SHA-256 |
| Coolify configuration snapshot | BLOCKED | redact secrets, restricted permissions |
| Infrastructure snapshot | partial | Railway inventory captured in audit docs |

## Storage requirements

- Directory mode `0700`, files `0600`.
- Не хранить dumps внутри Git worktree или публичного web root.
- Имена: UTC timestamp + source + database + commit.
- Manifest должен содержать size, SHA-256, tool versions, source server version, restore-test result и retention date.

## Acceptance gate

Cutover запрещён, пока оба database dumps не восстановлены в изолированные test databases и результат `pg_restore`/integrity checks не задокументирован.
