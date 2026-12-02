import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import {
  activityDays,
  contestSettings,
  users,
} from "@/db/schema";
import { activeCompetition } from "./data";
import { competitionPhase, getCompetitionDate, getCompetitionDateTime } from "./competition-time";
import { appUrl } from "./telegram-bot";
import { deliverNotification } from "./notification-delivery";

export async function sendEveningReminders(now = new Date()) {
  const competition = await activeCompetition();
  if (competitionPhase(competition, now) !== "active") return { sent: 0, skipped: 0, failed: 0 };
  const today = getCompetitionDate(now, competition.timezone);
  const [settings] = await db.select().from(contestSettings)
    .where(eq(contestSettings.competitionId, competition.id)).limit(1);
  if (settings && !settings.remindersEnabled) return { sent: 0, skipped: 0, failed: 0 };
  const localTime = getCompetitionDateTime(now, competition.timezone).toISOString().slice(11, 16);
  const reminderTime = (settings?.reminderTime ?? "20:00:00").slice(0, 5);
  if (localTime < reminderTime) return { sent: 0, skipped: 0, failed: 0, notDue: true };
  const recipients = await db.select({
    id: users.id,
    telegramId: users.telegramId,
  }).from(users).leftJoin(activityDays, and(
    eq(activityDays.competitionId, competition.id),
    eq(activityDays.userId, users.id),
    eq(activityDays.activityDate, today),
  )).where(and(
    eq(users.isActive, true),
    eq(users.notificationsEnabled, true),
    isNull(activityDays.id),
  ));

  const result = { sent: 0, skipped: 0, failed: 0 };
  for (const recipient of recipients) {
    const status = await deliverNotification({ competitionId: competition.id, userId: recipient.id, telegramId: recipient.telegramId, type:"evening_reminder", date:today, text:"Сегодня ещё нет отметки активности.\nДо завершения игрового дня осталось несколько часов.\nНе важно, что ты делаешь. Важно — не останавливаться.", buttonText:"Отметить активность", buttonUrl:appUrl() });
    result[status] += 1;
  }
  return result;
}
