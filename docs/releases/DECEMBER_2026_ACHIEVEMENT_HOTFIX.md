# December 2026 achievement publication hotfix

The Railway production branch is `November_competition`. The active December contest was identified by its exact start and end dates. The hotfix publishes winter badges from the same transactional outbox used for ordinary badges.

## Changes

- Winter reconciliation adds an outbox event only when its insert or reactivation returns a row. Its dedupe key uses the returned `awarded_at` timestamp. Reactivation advances the timestamp by at least one millisecond, preserving distinct versions even for rapid re-awards.
- Winter cards share the six achievement-to-image mappings with the season collection. The publisher requires a winter image and sends a Telegram photo with the participant, badge, description and congratulations. It skips revoked awards and stale winter versions.
- An acknowledged Telegram send is marked as sent before the audit write. A subsequent audit failure leaves the event in the sent state. Telegram does not accept a client idempotency key, so transport ambiguity between Telegram acceptance and recording the receipt must be checked before manual retries.

## Production recovery

1. Save a full read-only `pg_dump` and validate its checksum and recoverability before the release.
2. Confirm `group_feed_enabled`, `achievement_announcements_enabled`, the effective report chat, the cron app URL, and matching cron credentials. Read-only diagnostics use booleans for secrets and configuration presence.
3. Deploy the new worker and verify its production commit. Backfill is deliberately separate from database migrations so an older worker cannot send recovered winter events before photo support is live.
4. Execute [scripts/backfill-december-achievement-events.sql](../../scripts/backfill-december-achievement-events.sql) in one transaction on the intended production database. It inserts only outbox rows for current, unrevoked December awards. Existing matching or unversioned events, Telegram receipts and prior successful audit evidence suppress recovery. A repeated run should insert zero rows.
5. Check receipt IDs for the recovered events. Run the production cron a second time and confirm the same events and message IDs remain. Verify the earned profile and season badges and compare the November history and Coins with the pre-release state.

The SQL writes to `group_feed_events` only. Production verification records, commit and CI links, and the private archive path belong in the PR and ai-dev handoff.
