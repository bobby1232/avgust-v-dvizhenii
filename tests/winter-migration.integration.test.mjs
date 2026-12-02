import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { sql } from "drizzle-orm";
import pg from "pg";
import { register } from "tsx/esm/api";

const databaseUrl = process.env.MIGRATION_TEST_DATABASE_URL;

test("December migration preserves November, backfills existing activity and repeats safely", {
  skip: databaseUrl ? false : "Set MIGRATION_TEST_DATABASE_URL to an empty disposable PostgreSQL database",
}, async () => {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  const schema = `winter_test_${process.pid}`;
  const previousUrl = process.env.DATABASE_URL;
  let pool;
  const loader = register({ namespace: "winter-migration-integration" });
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}"`);
    const journal = JSON.parse(await readFile("drizzle/meta/_journal.json", "utf8"));
    const versions = await Promise.all(journal.entries.map(({ tag }) => readFile(`drizzle/${tag}.sql`, "utf8")));
    const transition = versions.pop();
    for (const migration of versions) await client.query(migration);

    await client.query(`
      INSERT INTO users (telegram_id, display_name) VALUES (123, 'Fixture'), (456, 'Control');
      INSERT INTO coin_wallets (user_id, balance) VALUES (1, 125);
      INSERT INTO coin_ledger (user_id, amount, kind, reference) VALUES (1, 125, 'fixture', 'fixture-1');
      INSERT INTO draws (competition_id, run_id, winners_count)
        SELECT id, 'fixture-nov', 1 FROM competitions WHERE start_date = '2026-11-01';
      INSERT INTO draw_winners (draw_id, user_id, position) VALUES (1, 1, 1);
      INSERT INTO activities (competition_id, user_id, activity_date, activity_type)
        SELECT id, 1, '2026-11-27', 'Беговые лыжи' FROM competitions WHERE start_date = '2026-11-01';
      INSERT INTO achievement_definitions (code, name, description, emoji, trigger_type)
        VALUES ('TEST_NOVEMBER', 'История', '', '🧪', 'manual');
      INSERT INTO user_achievements (competition_id, user_id, achievement_id)
        SELECT c.id, 1, d.id FROM competitions c, achievement_definitions d
        WHERE c.start_date = '2026-11-01' AND d.code = 'TEST_NOVEMBER';
      INSERT INTO competitions (name, start_date, end_date, is_active)
        VALUES ('Existing December', '2026-12-01', '2026-12-30', false);
      INSERT INTO activities (competition_id, user_id, activity_date, activity_type, status)
        SELECT id, 1, day::date,
          CASE extract(day FROM day)::int
            WHEN 1 THEN 'Беговые лыжи' WHEN 2 THEN 'Коньки' WHEN 3 THEN 'Сноуборд'
            WHEN 4 THEN 'Горные лыжи' ELSE 'Зимняя прогулка'
          END, 'approved'
        FROM competitions CROSS JOIN generate_series('2026-12-01'::timestamp, '2026-12-26'::timestamp, '1 day') day
        WHERE start_date = '2026-12-01';
      INSERT INTO activities (competition_id, user_id, activity_date, activity_type, status)
        SELECT id, 1, '2026-12-31', 'Бег', 'approved' FROM competitions WHERE start_date = '2026-12-01';
      INSERT INTO activities (competition_id, user_id, activity_date, activity_type, status)
        SELECT id, 2, '2026-12-31', 'Беговые лыжи', 'pending' FROM competitions WHERE start_date = '2026-12-01';
    `);
    const history = () => client.query(`
      SELECT
        (SELECT jsonb_agg(to_jsonb(x) - 'is_outdoor' ORDER BY id) FROM activities x) AS activities,
        (SELECT jsonb_agg(to_jsonb(x) ORDER BY id) FROM users x) AS users,
        (SELECT jsonb_agg(to_jsonb(x) ORDER BY id) FROM draws x) AS draws,
        (SELECT jsonb_agg(to_jsonb(x) ORDER BY id) FROM draw_winners x) AS winners,
        (SELECT jsonb_agg(to_jsonb(x) ORDER BY user_id) FROM coin_wallets x) AS wallets,
        (SELECT jsonb_agg(to_jsonb(x) ORDER BY id) FROM coin_ledger x) AS ledger,
        (SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM user_achievements x JOIN competitions c
          ON c.id = x.competition_id WHERE c.start_date < '2026-12-01') AS historic_awards
    `);
    const original = (await history()).rows;
    const runTransition = async () => {
      await client.query("BEGIN");
      try {
        await client.query(transition);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    };
    await runTransition();
    await runTransition();

    assert.deepEqual((await history()).rows, original);
    const contests = (await client.query(`
      SELECT id::int, name, start_date::text, end_date::text, is_active, timezone
      FROM competitions WHERE start_date >= '2026-11-01' ORDER BY start_date
    `)).rows;
    assert.equal(contests.length, 2);
    const [nov, dec] = contests;
    assert.deepEqual([nov.end_date, nov.is_active], ["2026-11-27", false]);
    assert.deepEqual([dec.name, dec.end_date, dec.is_active, dec.timezone],
      ["Декабрь в движении", "2026-12-31", true, "Europe/Moscow"]);
    const awarded = () => client.query(`
      SELECT DISTINCT code FROM user_achievements ua JOIN achievement_definitions d ON d.id = ua.achievement_id
      WHERE competition_id = $1 AND user_id = 1 AND revoked_at IS NULL ORDER BY code
    `, [dec.id]).then(({ rows }) => rows.map(({ code }) => code));
    const allCodes = [
      "winter_king", "winter_mountain", "winter_new_year", "winter_skater", "winter_skier", "winter_snowman",
    ];
    assert.deepEqual(await awarded(), allCodes);
    assert.equal((await client.query("SELECT count(*)::int AS n FROM user_achievements WHERE competition_id = $1", [dec.id])).rows[0].n, 6);
    assert.equal((await client.query("SELECT count(*)::int AS n FROM audit_logs WHERE action = 'achievement.awarded'")).rows[0].n, 6);

    const outboxBackfill = await readFile("scripts/backfill-december-achievement-events.sql", "utf8");
    const awardId = async (code) => (await client.query(`
      SELECT ua.id FROM user_achievements ua JOIN achievement_definitions d ON d.id = ua.achievement_id
      WHERE ua.competition_id = $1 AND d.code = $2
    `, [dec.id, code])).rows[0].id;
    const insertEvent = async (code, status, version, telegramMessageId = null) => {
      const id = await awardId(code);
      await client.query(`
        INSERT INTO group_feed_events (competition_id, event_type, entity_type, entity_id, dedupe_key,
          payload, status, telegram_message_id)
        VALUES ($1, 'achievement', 'user_achievement', $2, $3, jsonb_build_object('eventVersion', $4::text), $5, $6)
      `, [dec.id, id, `fixture:${id}:${version}`, version, status, telegramMessageId]);
    };
    await insertEvent("winter_skater", "sent", null, 123);
    await insertEvent("winter_mountain", "failed", "2026-12-01T00:00:00.000Z", 124);
    await insertEvent("winter_snowman", "pending", null);
    await client.query(`
      INSERT INTO audit_logs (action, payload)
      VALUES ('GROUP_ACHIEVEMENT_SENT', jsonb_build_object('competitionId', $1::int, 'entityIds', jsonb_build_array($2::text)))
    `, [dec.id, await awardId("winter_new_year")]);
    const kingId = await awardId("winter_king");
    await client.query("UPDATE user_achievements SET revoked_at = now() WHERE id = $1", [kingId]);
    const beforeBackfill = (await history()).rows;
    assert.equal((await client.query(outboxBackfill)).rows[0].events_inserted, 1);
    assert.equal((await client.query(outboxBackfill)).rows[0].events_inserted, 0);
    assert.deepEqual((await history()).rows, beforeBackfill);
    assert.equal((await client.query(`
      SELECT count(*)::int AS events FROM group_feed_events WHERE entity_id = $1 AND dedupe_key LIKE 'achievement:%'
    `, [await awardId("winter_skier")])).rows[0].events, 1);
    await client.query("UPDATE user_achievements SET revoked_at = null WHERE id = $1", [kingId]);
    await insertEvent("winter_king", "pending", "2026-12-01T00:00:00.000Z");

    const scopedUrl = new URL(databaseUrl);
    scopedUrl.searchParams.set("options", `-csearch_path=${schema}`);
    process.env.DATABASE_URL = scopedUrl.toString();
    const { db, getPool } = await loader.import("../db/client.ts", import.meta.url);
    const { reconcileWinterAchievements } = await loader.import("../lib/achievement-service.ts", import.meta.url);
    const { userStats } = await loader.import("../lib/data.ts", import.meta.url);
    pool = getPool();
    const competition = { id: dec.id, startDate: dec.start_date, endDate: dec.end_date };
    const reconcile = () => db.transaction((tx) => reconcileWinterAchievements(tx, competition, 1));
    assert.deepEqual(await reconcile(), []);
    assert.deepEqual(await reconcile(), []);

    await db.transaction(async (tx) => {
      await tx.execute(sql`DELETE FROM activities WHERE competition_id = ${dec.id} AND user_id = 1 AND activity_date = '2026-12-31'`);
      assert.deepEqual(await reconcileWinterAchievements(tx, competition, 1), []);
    });
    assert.deepEqual(await awarded(), allCodes.filter((code) => !["winter_king", "winter_new_year"].includes(code)));
    const stats = await userStats(1, dec.id);
    assert.equal(stats.seasonCollection.earnedCount, 4);
    assert.equal(stats.seasonCollection.achievements.find(({ code }) => code === "winter_king").current, 26);
    assert.equal((await userStats(1, nov.id)).seasonCollection, null);

    const reawarded = await db.transaction(async (tx) => {
      await tx.execute(sql`INSERT INTO activities (competition_id, user_id, activity_date, activity_type)
        VALUES (${dec.id}, 1, '2026-12-31', 'Бег')`);
      return reconcileWinterAchievements(tx, competition, 1);
    });
    assert.deepEqual(reawarded.map(({ code }) => code).sort(), ["winter_king", "winter_new_year"]);
    assert.deepEqual(await reconcile(), []);
    const { rows: latestEvents } = await client.query(`
      SELECT d.code, e.payload->>'eventVersion' AS version, e.dedupe_key, ua.id, ua.awarded_at
      FROM group_feed_events e JOIN user_achievements ua ON ua.id = e.entity_id
      JOIN achievement_definitions d ON d.id = ua.achievement_id
      WHERE e.dedupe_key LIKE 'achievement:%' AND d.code IN ('winter_king','winter_new_year')
      ORDER BY d.code
    `);
    assert.equal(latestEvents.length, 2);
    for (const event of latestEvents) {
      assert.equal(event.version, event.awarded_at.toISOString());
      assert.equal(event.dedupe_key, `achievement:${event.id}:awarded:${event.version}`);
    }
    await client.query(`
      UPDATE contest_settings SET report_chat_id = -12345, leaderboard_announcements_enabled = false,
        daily_summary_enabled = false WHERE competition_id = $1
    `, [dec.id]);
    const { processGroupFeed } = await loader.import("../lib/group-feed-service.ts", import.meta.url);
    const messages = [];
    const originalFetch = globalThis.fetch;
    const previousToken = process.env.TELEGRAM_BOT_TOKEN;
    process.env.TELEGRAM_BOT_TOKEN = "test-token";
    globalThis.fetch = async (url, init) => {
      assert.ok(url.endsWith("/sendPhoto"), "winter achievements require photo delivery");
      const photo = init.body.get("photo");
      assert.equal(photo.type, "image/jpeg");
      assert.ok(photo.size > 0);
      messages.push(String(init.body.get("caption")));
      return Response.json({ ok: true, result: { message_id: 500 + messages.length } });
    };
    try {
      const now = new Date("2026-12-31T12:00:00Z");
      const first = await processGroupFeed(now);
      assert.equal(first.achievementsPublished, 4);
      assert.equal(first.skipped, 1);
      assert.equal((await processGroupFeed(now)).achievementsPublished, 0);
      assert.equal(messages.length, 4);
      for (const caption of messages) {
        assert.match(caption, /Fixture/);
        assert.match(caption, /Поздравим/);
      }
      assert.ok(messages.some((caption) => caption.includes("Покоритель лыжни") && caption.includes("Тренировка на беговых лыжах")));
    } finally {
      globalThis.fetch = originalFetch;
      if (previousToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
      else process.env.TELEGRAM_BOT_TOKEN = previousToken;
    }
    await db.transaction(async (tx) => {
      await tx.execute(sql`UPDATE activities SET status = 'rejected'
        WHERE competition_id = ${dec.id} AND user_id = 1 AND activity_type = 'Беговые лыжи'`);
      await reconcileWinterAchievements(tx, competition, 1);
    });
    assert.ok(!(await awarded()).includes("winter_skier"));
    assert.ok(!(await awarded()).includes("winter_king"));
  } finally {
    await pool?.end();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    await client.query("SET search_path TO public");
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await client.end();
    await loader.unregister();
  }
});
