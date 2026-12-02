import { getPool } from "@/db/client";
import { deliverNotification } from "./notification-delivery";
import { appUrl } from "./telegram-bot";
import { activeCompetition } from "./data";
export type BonusAnnouncement = { code:string; date:string; opensAt:string; deadline:string; text:string; photoPath?:string };
// Approved challenges only. Future challenges are added here without creating Railway services.
// The first challenge is owned by the legacy job until explicitly migrated: do not resend ambiguous legacy failures.
export const bonusAnnouncements: readonly BonusAnnouncement[] = [{
 code:"frost_morning",date:"2026-12-03",opensAt:"2026-12-02T18:00:00+03:00",deadline:"2026-12-03T09:00:00+03:00",
 text:"❄️ <b>ТВОЁ БОНУСНОЕ ИСПЫТАНИЕ</b>\n\n🌅 <b>МОРОЗНОЕ УТРО</b>\n\n3 декабря зарегистрируй любую зачтённую тренировку с 00:00 до 09:00 МСК.\n\n🪙 <b>+10 GOSUP Coins</b> сверх обычной награды.\n⏰ Дедлайн — 09:00 МСК.\nУчастие автоматическое.",
 photoPath:"/achievements/winter/early_start.jpg"
}];
export async function sendBonusAnnouncements(now=new Date()){
 const result={sent:0,skipped:0,failed:0};
 const competition=await activeCompetition();
 if(competition.startDate!=="2026-12-01"||competition.endDate!=="2026-12-31")return result;
 for(const challenge of bonusAnnouncements){
  if(now.getTime()<Date.parse(challenge.opensAt)||now.getTime()>=Date.parse(challenge.deadline))continue;
  const recipients=await getPool().query("SELECT id,telegram_id FROM users WHERE is_active AND notifications_enabled ORDER BY id");
  for(const u of recipients.rows){
   const status=await deliverNotification({competitionId:competition.id,userId:Number(u.id),telegramId:String(u.telegram_id),type:"bonus_"+challenge.code,date:challenge.date,text:challenge.text,buttonText:"Отметить активность",buttonUrl:appUrl(),photoUrl:challenge.photoPath?appUrl()+challenge.photoPath:undefined});
   result[status]++;
  }
 }
 return result;
}
