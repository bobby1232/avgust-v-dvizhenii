-- Run after the December group-feed worker with winter card support is live.
-- Restore only missing publication events. Keep awards, Coins and prior deliveries intact.
WITH awards AS (
  SELECT ua.id, ua.competition_id, ua.user_id, ua.achievement_id, ua.source,
    to_char(ua.awarded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS version
  FROM user_achievements ua
  JOIN competitions c ON c.id = ua.competition_id
  WHERE c.is_active AND c.start_date = DATE '2026-12-01' AND c.end_date = DATE '2026-12-31'
    AND ua.revoked_at IS NULL
  FOR UPDATE OF ua
), inserted AS (
  INSERT INTO group_feed_events (competition_id, event_type, entity_type, entity_id, dedupe_key, payload)
  SELECT a.competition_id, 'achievement', 'user_achievement', a.id,
    'achievement:' || a.id || ':awarded:' || a.version,
    jsonb_build_object('id', a.id, 'competitionId', a.competition_id, 'userId', a.user_id,
      'achievementId', a.achievement_id, 'source', a.source, 'eventVersion', a.version)
  FROM awards a
  WHERE NOT EXISTS (
    SELECT 1 FROM group_feed_events e
    WHERE e.competition_id = a.competition_id AND e.event_type = 'achievement'
      AND e.entity_type = 'user_achievement' AND e.entity_id = a.id
      AND (e.status = 'sent' OR e.sent_at IS NOT NULL OR e.telegram_message_id IS NOT NULL
        OR e.payload->>'eventVersion' IS NULL OR e.payload->>'eventVersion' = a.version)
  )
  AND NOT EXISTS (
    SELECT 1 FROM audit_logs log
    WHERE log.action = 'GROUP_ACHIEVEMENT_SENT'
      AND log.payload->>'competitionId' = a.competition_id::text
      AND (log.payload->'entityIds') ? a.id::text
  )
  ON CONFLICT (dedupe_key) DO NOTHING
  RETURNING 1
)
SELECT count(*)::int AS events_inserted FROM inserted;
