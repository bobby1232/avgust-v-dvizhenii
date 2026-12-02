-- Drizzle executes this migration in a transaction.
SELECT pg_advisory_xact_lock(8122026);
--> statement-breakpoint
LOCK TABLE competitions IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
DO $$
BEGIN
  IF (SELECT count(*) FROM competitions WHERE start_date = DATE '2026-11-01') <> 1
     OR (SELECT count(*) FROM competitions WHERE start_date = DATE '2026-12-01') > 1
     OR EXISTS (
       SELECT 1 FROM competitions WHERE is_active
         AND start_date NOT IN (DATE '2026-11-01', DATE '2026-12-01')
     ) THEN
    RAISE EXCEPTION 'Unexpected competition state for December 2026 transition';
  END IF;
END $$;
--> statement-breakpoint
UPDATE competitions SET end_date = DATE '2026-11-27', is_active = false, updated_at = now()
WHERE start_date = DATE '2026-11-01'
  AND (is_active OR end_date IS DISTINCT FROM DATE '2026-11-27');
--> statement-breakpoint
INSERT INTO competitions (name, start_date, end_date, timezone, is_active)
SELECT 'Декабрь в движении', DATE '2026-12-01', DATE '2026-12-31', 'Europe/Moscow', true
WHERE NOT EXISTS (SELECT 1 FROM competitions WHERE start_date = DATE '2026-12-01');
--> statement-breakpoint
UPDATE competitions SET
  name = 'Декабрь в движении', end_date = DATE '2026-12-31',
  timezone = 'Europe/Moscow', is_active = true, updated_at = now()
WHERE start_date = DATE '2026-12-01'
  AND (name, end_date, timezone, is_active) IS DISTINCT FROM
      ('Декабрь в движении', DATE '2026-12-31', 'Europe/Moscow', true);
--> statement-breakpoint
INSERT INTO contest_settings (
  competition_id, minimum_duration_minutes, reminder_time, report_chat_id,
  reminders_enabled, weekly_report_enabled, group_feed_enabled, activity_digest_enabled,
  publish_each_activity_enabled, activity_digest_interval_minutes, achievement_announcements_enabled,
  leaderboard_announcements_enabled, leaderboard_day_time, leaderboard_evening_time,
  daily_summary_enabled, daily_summary_time
)
SELECT december.id, november.minimum_duration_minutes, november.reminder_time, november.report_chat_id,
  november.reminders_enabled, november.weekly_report_enabled, november.group_feed_enabled, november.activity_digest_enabled,
  november.publish_each_activity_enabled, november.activity_digest_interval_minutes, november.achievement_announcements_enabled,
  november.leaderboard_announcements_enabled, november.leaderboard_day_time, november.leaderboard_evening_time,
  november.daily_summary_enabled, november.daily_summary_time
FROM competitions december
JOIN competitions prior ON prior.start_date = DATE '2026-11-01'
JOIN contest_settings november ON november.competition_id = prior.id
WHERE december.start_date = DATE '2026-12-01'
ON CONFLICT (competition_id) DO NOTHING;
--> statement-breakpoint
INSERT INTO contest_settings (competition_id)
SELECT id FROM competitions WHERE start_date = DATE '2026-12-01'
ON CONFLICT (competition_id) DO NOTHING;
--> statement-breakpoint
ALTER TABLE activities ADD COLUMN IF NOT EXISTS is_outdoor boolean;
--> statement-breakpoint
INSERT INTO activity_types (code, name, sort_order) VALUES
  ('cross_country_skiing', 'Беговые лыжи', 140),
  ('ice_skating', 'Коньки', 141),
  ('alpine_skiing', 'Горные лыжи', 142),
  ('snowboarding', 'Сноуборд', 143),
  ('winter_walk', 'Зимняя прогулка', 144)
ON CONFLICT DO NOTHING;
--> statement-breakpoint
DO $$
BEGIN
  IF (SELECT count(*) FROM activity_types WHERE is_active AND name IN (
    'Беговые лыжи', 'Коньки', 'Горные лыжи', 'Сноуборд', 'Зимняя прогулка'
  )) <> 5 THEN
    RAISE EXCEPTION 'Winter activity types conflict with the current catalog';
  END IF;
END $$;
--> statement-breakpoint
INSERT INTO achievement_definitions (code, name, description, emoji, category, trigger_type, trigger_value) VALUES
  ('winter_skier', 'Покоритель лыжни', 'Тренировка на беговых лыжах', '🎿', 'winter_2026', 'seasonal', 1),
  ('winter_skater', 'Ледовый мастер', 'Тренировка на коньках', '⛸️', 'winter_2026', 'seasonal', 1),
  ('winter_snowman', 'Снежный человек', 'Пять разных дней тренировок на улице', '⛄', 'winter_2026', 'seasonal', 5),
  ('winter_mountain', 'Покоритель склонов', 'Тренировка на горных лыжах или сноуборде', '🏂', 'winter_2026', 'seasonal', 1),
  ('winter_new_year', 'Новогодний герой', 'Активность 31 декабря', '🎄', 'winter_2026', 'seasonal', 1),
  ('winter_king', 'Король зимы', '27 разных дней с зачтённой активностью', '👑', 'winter_2026', 'seasonal', 27)
ON CONFLICT (code) DO NOTHING;
--> statement-breakpoint
-- Backfill matching approved activities already attached to December.
WITH counts AS (
  SELECT a.competition_id, a.user_id,
    bool_or(a.activity_type = 'Беговые лыжи') AS skier,
    bool_or(a.activity_type = 'Коньки') AS skater,
    count(DISTINCT a.activity_date) FILTER (WHERE coalesce(a.is_outdoor,
      a.activity_type IN ('Беговые лыжи', 'Горные лыжи', 'Сноуборд', 'Зимняя прогулка'))) >= 5 AS snowman,
    bool_or(a.activity_type IN ('Горные лыжи', 'Сноуборд')) AS mountain,
    bool_or(a.activity_date = DATE '2026-12-31') AS new_year,
    count(DISTINCT a.activity_date) >= 27 AS king
  FROM activities a JOIN competitions c ON c.id = a.competition_id
  WHERE c.start_date = DATE '2026-12-01' AND a.status = 'approved'
    AND a.activity_date BETWEEN DATE '2026-12-01' AND DATE '2026-12-31'
  GROUP BY a.competition_id, a.user_id
), inserted AS (
  INSERT INTO user_achievements (competition_id, user_id, achievement_id, source)
  SELECT counts.competition_id, counts.user_id, def.id, 'automatic'
  FROM counts
  CROSS JOIN LATERAL (VALUES
    ('winter_skier', skier), ('winter_skater', skater), ('winter_snowman', snowman),
    ('winter_mountain', mountain), ('winter_new_year', new_year), ('winter_king', king)
  ) AS eligible(code, earned)
  JOIN achievement_definitions def ON def.code = eligible.code
  WHERE eligible.earned AND def.is_automatic AND def.is_active
  ON CONFLICT (competition_id, user_id, achievement_id) DO NOTHING
  RETURNING id, competition_id, user_id, achievement_id
)
INSERT INTO audit_logs (action, entity_type, entity_id, payload)
SELECT 'achievement.awarded', 'user_achievement', inserted.id::text, jsonb_build_object(
  'competitionId', inserted.competition_id, 'userId', inserted.user_id,
  'achievementCode', def.code, 'source', 'automatic', 'migration', '0010_december_2026'
)
FROM inserted JOIN achievement_definitions def ON def.id = inserted.achievement_id;
