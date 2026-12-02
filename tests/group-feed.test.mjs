import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { welcomeBannerDataUrl } from "../lib/assets/welcome-banner.ts";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("group feed migration provides durable deduplication and locking indexes", async () => {
  const migration = await read("drizzle/0004_group_feed_outbox.sql");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS "group_feed_events"/);
  assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS "group_feed_events_dedupe_idx"/);
  assert.match(migration, /activity_digest_interval_minutes" BETWEEN 1 AND 120/);
});

test("activity and achievement writes enqueue only returned physical rows", async () => {
  const [activity, achievement, outbox] = await Promise.all([
    read("lib/activity-service.ts"), read("lib/achievement-service.ts"), read("lib/group-feed-outbox.ts"),
  ]);
  assert.match(activity, /enqueueActivityEvent\(tx/);
  assert.match(achievement, /const awardedRows = \[\.\.\.inserted, \.\.\.reactivated\]/);
  assert.match(achievement, /for \(const row of awardedRows\)/);
  assert.match(outbox, /activity:\$\{activity\.id\}:approved/);
  assert.match(outbox, /achievement:\$\{input\.id\}:awarded:\$\{eventVersion\}/);
});

test("group feed uses textual bot navigation without inline buttons", async () => {
  const source = await read("lib/group-feed-service.ts");

  assert.doesNotMatch(source, /buttonText|buttonUrl|appUrl/);
  assert.doesNotMatch(source, /sendLongTelegramMessage\([^;]*,\s*\{/);
  assert.equal(source.match(/Открыть приложение: @Gosup_comp_bot/g)?.length, 3);
  assert.match(source, /Открыть таблицу: @Gosup_comp_bot/);
  assert.match(source, /Продолжить в приложении: @Gosup_comp_bot/);
  assert.doesNotMatch(source, /Команда: \/app/);
});

test("bot start sends welcome, banner, rules and mini app button", async () => {
  const [source, banner, expectedImage] = await Promise.all([
    read("app/api/bot/webhook/route.ts"),
    welcomeBannerDataUrl(),
    readFile(new URL("../public/bot/december-2026-welcome.jpg", import.meta.url)),
  ]);

  assert.match(source, /command === "\/start"/);
  assert.match(source, /const welcomeMessage = \[\s*["'][^"'\n]*Добро пожаловать/);
  assert.match(source, /sendTelegramMessage\(chatId, welcomeMessage\)/);
  assert.match(source, /sendTelegramPhotoPost\(chatId, \[await welcomeBannerDataUrl\(\)\], competitionInfo\)/);
  assert.match(source, /Правила конкурса/);
  assert.match(source, /Не важно, что ты делаешь\. Важно — не останавливаться/);
  assert.match(source, /buttonText: "Запустить мини-приложение"/);
  assert.match(source, /buttonUrl: appUrl\(\)/);
  assert.match(source, /\[bot\.start\.banner\]/);
  assert.match(source, /Добро пожаловать в «Декабрь в движении»/);
  assert.match(source, /с 1 по 31 декабря 2026 года/);
  assert.match(source, /20 активных дней за декабрь/);
  assert.doesNotMatch(source, /ноябр/iu);
  assert.equal(banner, `data:image/jpeg;base64,${expectedImage.toString("base64")}`);
  assert.equal(expectedImage.readUInt16BE(0), 0xffd8);
});

test("processor uses leases, skip locked, retry ceiling, escaping and message splitting", async () => {
  const [service, telegram] = await Promise.all([read("lib/group-feed-service.ts"), read("lib/telegram-bot.ts")]);
  assert.match(service, /FOR UPDATE SKIP LOCKED/);
  assert.match(service, /MAX_ATTEMPTS = 5/);
  assert.match(service, /interval '10 minutes'/);
  assert.match(telegram, /escapeTelegramHtml/);
  assert.match(telegram, /splitTelegramHtml/);
  assert.match(telegram, /retry_after/);
  assert.match(telegram, /migrate_to_chat_id/);
  assert.match(telegram, /newChatId.*chat_id/s);
});

test("group messages show a participant's Telegram username in parentheses", async () => {
  const [service, outbox, data] = await Promise.all([
    read("lib/group-feed-service.ts"), read("lib/group-feed-outbox.ts"), read("lib/data.ts"),
  ]);
  assert.match(service, /function participantName/);
  assert.match(service, /`\$\{name\} \(@\$\{h\(username\)\}\)`/);
  assert.equal(service.match(/participantName\(/g)?.length, 5);
  assert.match(outbox, /telegramUsername: user\.telegramUsername/);
  assert.match(data, /telegramUsername: user\.telegramUsername/);
});

test("activities require one or two photo proofs and can publish each proof post", async () => {
  const [validation, migration, service, telegram, settings] = await Promise.all([
    read("lib/validation.ts"), read("drizzle/0005_activity_photo_proofs.sql"),
    read("lib/group-feed-service.ts"), read("lib/telegram-bot.ts"), read("app/api/admin/settings/route.ts"),
  ]);
  assert.match(validation, /evidencePhotos: z\.array/);
  assert.match(validation, /\.min\(1/);
  assert.match(validation, /\.max\(2/);
  assert.match(migration, /publish_each_activity_enabled/);
  assert.match(service, /settings\.publishEachActivityEnabled/);
  assert.match(service, /sendTelegramPhotoPost/);
  assert.match(telegram, /sendMediaGroup/);
  assert.match(settings, /publishEachActivityEnabled: z\.boolean/);
});

test("cron endpoint is bearer protected and has no business payload", async () => {
  const source = await read("app/api/cron/group-feed/route.ts");
  assert.match(source, /authorization/);
  assert.match(source, /CRON_SECRET/);
  assert.match(source, /processGroupFeed\(\)/);
  assert.doesNotMatch(source, /request\.json/);
});
