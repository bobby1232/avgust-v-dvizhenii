import { getPool } from "@/db/client";
import { deliverNotification } from "./notification-delivery";
import { appUrl, sendTelegramMessage, telegramRequest, TelegramApiError } from "./telegram-bot";
import { activeCompetition } from "./data";
export type BonusAnnouncement = { code:string; date:string; opensAt:string; deadline:string; text:string; photoPath?:string; groupOnly?:boolean };
// Approved challenges only. Future challenges are added here without creating Railway services.
// The first challenge is owned by the legacy job until explicitly migrated: do not resend ambiguous legacy failures.
export const bonusAnnouncements: readonly BonusAnnouncement[] = [{
 code:"frost_morning",date:"2026-12-03",opensAt:"2026-12-02T18:00:00+03:00",deadline:"2026-12-03T09:00:00+03:00",
 text:"❄️ <b>ТВОЁ БОНУСНОЕ ИСПЫТАНИЕ</b>\n\n🌅 <b>МОРОЗНОЕ УТРО</b>\n\n3 декабря зарегистрируй любую зачтённую тренировку с 00:00 до 09:00 МСК.\n\n🪙 <b>+10 GOSUP Coins</b> сверх обычной награды.\n⏰ Дедлайн — 09:00 МСК.\nУчастие автоматическое.",
 photoPath:"/achievements/winter/early_start.jpg"
}, {
 code:"evening_rush",date:"2026-12-07",opensAt:"2026-12-06T00:00:00+03:00",deadline:"2026-12-07T00:00:00+03:00",
 text:"🌙 <b>БОНУСНОЕ ИСПЫТАНИЕ №2 — ВЕЧЕРНИЙ РЫВОК</b>\n\nУтро мы уже покорили. Теперь покорим вечер!\n\n📅 7 декабря\n⏰ 18:00–23:59 МСК\n🎯 Пройти не менее 5 000 шагов за указанный период.\n\n📲 Опубликуй в ветке конкурса скриншот из любого приложения физической активности, подтверждающий шаги за этот период. Если приложение показывает только итог за день, приложи два скриншота — до и после активности.\n\n🎁 Награда: <b>+15 GOSUP Coins</b> и достижение «Вечерний рывок».\nНаграда начисляется после ручной проверки публикаций.\n\n❄️ GOSUP — зима в движении!"
}, {
 code:"comfort_zone",date:"2026-12-12",opensAt:"2026-12-11T00:00:00+03:00",deadline:"2026-12-12T00:00:00+03:00",
 text:"🏆 <b>БОНУСНОЕ ИСПЫТАНИЕ №3</b>\n\n🔥 <b>ВЫХОД ИЗ ЗОНЫ КОМФОРТА</b>\n\nЗавтра, 12 декабря, новое испытание!\n\nПопробуй вид активности, который ещё не отмечал в GOSUP в этом декабре. Например, если до этого отмечал только бег, попробуй прогулку или йогу.\n\n📲 Отметь активность в мини-приложении до 23:59 МСК 12 декабря. Если это твоя первая активность за месяц, она тоже считается!\n\n🪙 <b>+15 GOSUP Coins</b> за выполнение. Бонус начислим один раз после ручной проверки.\n\n❄️ GOSUP GAMES | Декабрь в движении",
 photoPath:"/achievements/winter/new_activity.jpg",
}, {
 code:"comfort_zone_morning",date:"2026-12-12",opensAt:"2026-12-12T09:00:00+03:00",deadline:"2026-12-12T12:00:00+03:00",
 text:"🏆 <b>БОНУСНОЕ ИСПЫТАНИЕ №3</b>\n\n🔥 <b>ВЫХОД ИЗ ЗОНЫ КОМФОРТА</b>\n\nСегодня, 12 декабря, испытание уже началось!\n\nПопробуй вид активности, который ещё не отмечал в GOSUP в этом декабре. Например, если до этого отмечал только бег, попробуй прогулку или йогу.\n\n📲 Отметь активность в мини-приложении до 23:59 МСК 12 декабря. Если это твоя первая активность за месяц, она тоже считается!\n\n🪙 <b>+15 GOSUP Coins</b> за выполнение. Бонус начислим один раз после ручной проверки.\n\n❄️ GOSUP GAMES | Декабрь в движении",
 photoPath:"/achievements/winter/new_activity.jpg",
}];
// Claim a group announcement once. An ambiguous Telegram result is never auto-retried.
async function sendBonusGroup(competitionId:number, challenge:BonusAnnouncement) {
 const pool=getPool();
 const key="bonus:"+challenge.code+":"+challenge.date+":announcement";
 const settings=await pool.query("SELECT report_chat_id,group_feed_enabled FROM contest_settings WHERE competition_id=$1",[competitionId]);
 const config=settings.rows[0];
 const chat=String(config?.report_chat_id||process.env.TELEGRAM_REPORT_CHAT_ID||"");
 if(!config?.group_feed_enabled||!chat.startsWith("-")||!Number.isInteger(Number(process.env.TELEGRAM_REPORT_THREAD_ID))||Number(process.env.TELEGRAM_REPORT_THREAD_ID)<=0)return "failed";
 const c=await pool.connect();
 let claimed=false;
 try {
  await c.query("BEGIN");
  await c.query("SELECT pg_advisory_xact_lock(hashtext($1))",[key]);
  const existing=await c.query("SELECT result FROM audit_logs WHERE action='bonus.challenge.publication' AND entity_id=$1",[key]);
  if(!existing.rowCount){
   await c.query("INSERT INTO audit_logs(action,entity_type,entity_id,result) VALUES('bonus.challenge.publication','bonus_challenge',$1,'pending')",[key]);
   claimed=true;
  }
  await c.query("COMMIT");
  if(!claimed)return existing.rows[0]?.result==="success"?"skipped":"failed";
 } catch(e){await c.query("ROLLBACK");throw e;} finally {c.release();}
 try {
  let m:{message_id:number};
  if(challenge.photoPath){
   try {m=await telegramRequest<{message_id:number}>("sendPhoto",{chat_id:chat,message_thread_id:Number(process.env.TELEGRAM_REPORT_THREAD_ID),photo:appUrl()+challenge.photoPath,caption:challenge.text,parse_mode:"HTML",reply_markup:{inline_keyboard:[[{text:"Открыть GOSUP",url:appUrl()}]]}});}
   catch(e){if(!(e instanceof TelegramApiError)||e.status!==400)throw e;m=await sendTelegramMessage(chat,challenge.text,{buttonText:"Открыть GOSUP",buttonUrl:appUrl()});}
  }else m=await sendTelegramMessage(chat,challenge.text,{buttonText:"Открыть GOSUP",buttonUrl:appUrl()});
  await pool.query("UPDATE audit_logs SET result='success',payload=jsonb_build_object('messageId',$2::text) WHERE action='bonus.challenge.publication' AND entity_id=$1",[key,String(m.message_id)]);
  if(challenge.code.startsWith("comfort_zone")) console.info("GOSUP bonus group announcement sent",challenge.code,challenge.date,m.message_id);
  return "sent";
 }catch{
  await pool.query("UPDATE audit_logs SET result='failed' WHERE action='bonus.challenge.publication' AND entity_id=$1",[key]);
  return "failed";
 }
}
export async function sendBonusAnnouncements(now=new Date()){
 const result={sent:0,skipped:0,failed:0,group:"not_due"};
 const competition=await activeCompetition();
 if(competition.startDate!=="2026-12-01"||competition.endDate!=="2026-12-31")return result;
 for(const challenge of bonusAnnouncements){
  if(now.getTime()<Date.parse(challenge.opensAt)||now.getTime()>=Date.parse(challenge.deadline))continue;
  if(challenge.code==="evening_rush"||challenge.code.startsWith("comfort_zone")||challenge.groupOnly){try{result.group=await sendBonusGroup(competition.id,challenge);}catch{result.group="failed";}}
  if(challenge.groupOnly) continue;
  const recipients=await getPool().query("SELECT id,telegram_id FROM users WHERE is_active AND notifications_enabled ORDER BY id");
  for(const u of recipients.rows){
   const status=await deliverNotification({competitionId:competition.id,userId:Number(u.id),telegramId:String(u.telegram_id),type:"bonus_"+challenge.code,date:challenge.date,text:challenge.text,buttonText:"Отметить активность",buttonUrl:appUrl(),photoUrl:challenge.photoPath?appUrl()+challenge.photoPath:undefined});
   result[status]++;
  }
 }
 return result;
}
