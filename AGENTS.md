# GOSUP GAMES — instructions for development agents

## Mandatory bonus challenge communications

For every bonus challenge, send an advance announcement on the calendar day before the challenge begins, in the contest timezone (Europe/Moscow), through BOTH channels:

1. Publish a themed winter card and announcement in the configured Telegram contest group/topic.
2. Send a personal notification from the existing contest bot to every active registered participant who has enabled notifications, regardless of whether they already logged an activity that day. Respect opt-outs and Telegram delivery restrictions.

Each announcement must include the challenge name, exact date, eligibility rules, Moscow-time deadline, bonus reward in GOSUP Coins and a button opening the Mini App. Participation is automatic unless the explicitly approved rules say otherwise. Use the existing Telegram bot and configured destination; do not hardcode secrets or recipient IDs.

Track group and private delivery independently. Store Telegram message IDs and outcomes; enforce idempotency per challenge, channel and recipient. Never duplicate a confirmed send; treat ambiguous delivery as requiring reconciliation before retry. Report delivered, failed and skipped counts where available, and distinguish a successful deployment from confirmed message delivery. A group post alone is not completion of the announcement task.

At challenge close, calculate rewards from qualifying approved activities, use the existing coin ledger with a unique reference, and publish results. Do not change reward amounts or approved eligibility rules without authorization.

## Release verification

Before declaring a bonus challenge live, verify both announcement channels and the settlement schedule. Preserve historical contests, balances and existing notification settings. Never expose credentials in logs or reports. Do not assume that a Railway SUCCESS deployment proves Telegram delivery.
