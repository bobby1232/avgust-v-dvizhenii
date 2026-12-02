import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, getPool } from "@/db/client";
import { botUpdates, users } from "@/db/schema";
import { ApiError, jsonError } from "@/lib/api";
import { welcomeBannerDataUrl } from "@/lib/assets/welcome-banner";
import { activeCompetition, userStats } from "@/lib/data";
import { adminGameCommands, handleGameCommand, publicGameCommands } from "@/lib/bot-game-command-router";
import { isAdminTelegramId } from "@/lib/telegram";
import { appUrl, escapeTelegramHtml, sendLongTelegramMessage, sendTelegramMessage, sendTelegramPhotoPost, setTelegramHeartReaction, telegramRequest } from "@/lib/telegram-bot";

const updateSchema = z.object({
  update_id: z.number().int().nonnegative(),
  message: z.object({
    message_id: z.number().int().positive(),
    message_thread_id: z.number().int().positive().optional(),
    text: z.string().max(4096).optional(),
    chat: z.object({ id: z.union([z.number(), z.string()]) }),
    from: z.object({ id: z.union([z.number(), z.string()]) }).optional(),
  }).optional(),
});

const competitionInfo = [
  "❄️ <b>ДЕКАБРЬ В ДВИЖЕНИИ</b>",
  "",
  "🏃 Выполняйте любую осознанную физическую активность от 20 минут.",
  "📸 Подтверждайте её фотографией.",
  "🏆 Открывайте достижения.",
  "🎁 Наберите минимум 20 активных дней и участвуйте в розыгрыше призов.",
  "",
  "Декабрьский этап — с 1 по 31 декабря 2026 года по московскому времени.",
].join("\n");

const welcomeMessage = [
  "👋 <b>Добро пожаловать в «Декабрь в движении»!</b>",
  "",
  "Новый месяц — новый вызов! Продолжаем двигаться, укреплять привычки и отмечать свои достижения.",
  "🏃 Любая осознанная активность от 20 минут — уже шаг вперёд. Добавляйте тренировки, следите за прогрессом и участвуйте в декабрьском соревновании.",
  "",
  "🔥 Не важно, что ты делаешь. Важно — не останавливаться!\n\nВсе игровые команды: /help",
].join("\n");

const rules = [
  "<b>Правила конкурса</b>",
  "",
  "1. Игровой день — с 00:00 до 23:59 по московскому времени.",
  "2. Засчитывается любая осознанная физическая активность длительностью от 20 минут.",
  "3. К активности приложите 1–2 фото: фото из приложения или с часов. Если такой возможности нет — сфотографируйте себя рядом с местом или инвентарём.",
  "4. Можно добавить несколько тренировок, но календарный день и серия увеличиваются только один раз.",
  "5. Пропуск обнуляет текущую серию, но не удаляет уже набранные активные дни.",
  "6. Для допуска к итоговому розыгрышу наберите не менее 20 активных дней за декабрь.",
  "",
  "<b>Не важно, что ты делаешь. Важно — не останавливаться.</b>",
].join("\n");

async function sendStartSequence(chatId: string): Promise<void> {
  try {
    await sendTelegramPhotoPost(chatId, [await welcomeBannerDataUrl()], competitionInfo);
  } catch (error) {
    console.error("[bot.start.banner]", error);
    await sendTelegramMessage(chatId, competitionInfo);
  }
  await sendTelegramMessage(chatId, welcomeMessage);
  await sendTelegramMessage(chatId, rules, {
    buttonText: "Запустить мини-приложение",
    buttonUrl: appUrl(),
  });
}

type WebhookInfo = {
  url: string;
  has_custom_certificate: boolean;
  pending_update_count: number;
  last_error_date?: number;
  last_error_message?: string;
  max_connections?: number;
  allowed_updates?: string[];
};

export async function GET() {
  let telegramWebhook: WebhookInfo | { error: string } | null = null;
  try {
    telegramWebhook = await telegramRequest<WebhookInfo>("getWebhookInfo", {});
  } catch (error) {
    telegramWebhook = { error: error instanceof Error ? error.message : "Unknown Telegram error" };
  }

  return NextResponse.json({
    ok: true,
    service: "telegram-webhook",
    commands: [...publicGameCommands, "/balance", ...adminGameCommands, "/admin_balances"],
    ratingCommand: "/rating_minutes",
    commit: process.env.RAILWAY_GIT_COMMIT_SHA ?? null,
    telegramWebhook,
  }, {
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

export async function POST(request: Request) {
  let acceptedUpdateId: string | null = null;

  try {
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (!secret || request.headers.get("x-telegram-bot-api-secret-token") !== secret) {
      throw new ApiError(401, "Неверный секрет webhook", "UNAUTHORIZED");
    }

    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) throw new ApiError(400, "Некорректное обновление Telegram", "VALIDATION_ERROR");

    acceptedUpdateId = String(parsed.data.update_id);
    const [accepted] = await db.insert(botUpdates).values({ updateId: acceptedUpdateId })
      .onConflictDoNothing().returning();
    if (!accepted) return NextResponse.json({ ok: true, duplicate: true });

    const message = parsed.data.message;
    if (message?.message_thread_id === Number(process.env.TELEGRAM_REPORT_THREAD_ID)) {
      try {
        await setTelegramHeartReaction(String(message.chat.id), message.message_id);
      } catch (error) {
        console.error("[bot.thread-reaction]", error);
      }
    }

    if (!message?.text || !message.from) return NextResponse.json({ ok: true });

    const messageText = message.text.trim();
    if (!messageText.startsWith("/")) return NextResponse.json({ ok: true, ignored: "non-command" });

    const chatId = String(message.chat.id);
    const telegramId = String(message.from.id);
    const command = messageText.split(/\s+/)[0].split("@")[0].toLowerCase();
    if (command === "/admin_balances") {
      if (!isAdminTelegramId(telegramId)) {
        await sendTelegramMessage(chatId, "Команда доступна только администраторам.");
      } else if (chatId !== telegramId) {
        await sendTelegramMessage(chatId, "Отправьте /admin_balances боту в личном чате.");
      } else {
        const { rows: balances } = await getPool().query<{ display_name: string; balance: number }>(`
          SELECT u.display_name, COALESCE(w.balance, 0) AS balance
          FROM users AS u
          LEFT JOIN coin_wallets AS w ON w.user_id = u.id
          ORDER BY balance DESC, u.display_name, u.id
        `);
        const lines = balances.map(({ display_name, balance }) =>
          `${escapeTelegramHtml(display_name.replace(/\s+/g, " "))} — ${balance}`,
        );
        await sendLongTelegramMessage(chatId, [
          "<b>Балансы участников · GOSUP Coin</b>",
          ...(lines.length ? lines : ["Участников пока нет."]),
        ].join("\n"));
      }
      return NextResponse.json({ ok: true });
    }
    if (command === "/balance" && chatId !== telegramId) {
      await sendTelegramMessage(chatId, "Чтобы узнать баланс, отправьте /balance боту в личном чате.");
      return NextResponse.json({ ok: true });
    }
    const [user] = await db.select().from(users).where(eq(users.telegramId, telegramId)).limit(1);

    if (await handleGameCommand(command, chatId, user ?? null)) {
      return NextResponse.json({ ok: true });
    }

    if (command === "/start") {
      if (user) await db.update(users).set({ botStartedAt: new Date() }).where(eq(users.id, user.id));
      await sendStartSequence(chatId);
    } else if (command === "/rules") {
      await sendTelegramMessage(chatId, rules, {
        buttonText: "Запустить мини-приложение",
        buttonUrl: appUrl(),
      });
    } else if (command === "/app") {
      await sendTelegramMessage(chatId, "Откройте GOSUP GAMES:", {
        buttonText: "Открыть приложение", buttonUrl: appUrl(),
      });
    } else if (!user) {
      await sendTelegramMessage(chatId, "Сначала зарегистрируйтесь в приложении. Доступные команды: /help", {
        buttonText: "Открыть приложение", buttonUrl: appUrl(),
      });
    } else if (command === "/balance") {
      const { rows: [wallet] } = await getPool().query<{ balance: number }>(
        "SELECT balance FROM coin_wallets WHERE user_id = $1",
        [user.id],
      );
      await sendTelegramMessage(chatId, `Ваш баланс: <b>${wallet?.balance ?? 0} GOSUP Coin</b>.`);
    } else if (command === "/progress") {
      const competition = await activeCompetition();
      const stats = await userStats(user.id, competition.id);
      await sendTelegramMessage(chatId, [
        "<b>Ваш прогресс</b>",
        `Активных дней: ${stats.activeDays}`,
        `Текущая серия: ${stats.currentStreak}`,
        `Максимальная серия: ${stats.maxStreak}`,
        `Пропущено дней: ${stats.missedDays}`,
        stats.remainingToDraw ? `До розыгрыша: ${stats.remainingToDraw}` : "Условие розыгрыша выполнено!",
      ].join("\n"));
    } else if (command === "/notifications") {
      const enabled = !user.notificationsEnabled;
      await db.update(users).set({ notificationsEnabled: enabled }).where(eq(users.id, user.id));
      await sendTelegramMessage(chatId, enabled ? "Вечерние напоминания включены." : "Вечерние напоминания выключены.");
    } else {
      await sendTelegramMessage(chatId, "Неизвестная команда. Откройте список: /help");
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (acceptedUpdateId) {
      try {
        await db.delete(botUpdates).where(eq(botUpdates.updateId, acceptedUpdateId));
      } catch (cleanupError) {
        console.error("[bot.webhook.cleanup]", cleanupError);
      }
    }
    return jsonError(error, "bot.webhook");
  }
}
