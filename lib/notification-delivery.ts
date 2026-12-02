import { getPool } from "@/db/client";
import { TelegramApiError, telegramRequest } from "./telegram-bot";
import { deliveryFailure, safeDeliveryError } from "./notification-policy";

type Notification = { competitionId: number; userId: number; telegramId: string; type: string; date: string; text: string; buttonText: string; buttonUrl: string; photoUrl?: string };
export async function deliverNotification(n: Notification): Promise<"sent"|"skipped"|"failed"> {
 const pool=getPool();
 await pool.query("INSERT INTO notification_logs(competition_id,user_id,notification_type,notification_date,status) VALUES($1,$2,$3,$4,'pending') ON CONFLICT DO NOTHING",[n.competitionId,n.userId,n.type,n.date]);
 const claimed=await pool.query(`UPDATE notification_logs SET status='processing',attempt_count=attempt_count+1,last_attempt_at=now(),error_message=NULL
 WHERE competition_id=$1 AND user_id=$2 AND notification_type=$3 AND notification_date=$4
 AND sent_at IS NULL AND telegram_message_id IS NULL AND attempt_count<5
 AND ((status='pending' AND attempt_count=0) OR (status='retry' AND last_attempt_at<=now()))
 AND EXISTS(SELECT 1 FROM users WHERE id=$2 AND is_active AND notifications_enabled)
 RETURNING id`,[n.competitionId,n.userId,n.type,n.date]);
 if(!claimed.rowCount)return "skipped";
 const id=claimed.rows[0].id;
 const base={chat_id:n.telegramId,parse_mode:"HTML",reply_markup:{inline_keyboard:[[{text:n.buttonText,url:n.buttonUrl}]]}};
 let message:{message_id:number};
 try {
  if(n.photoUrl){
   try { message=await telegramRequest("sendPhoto",{...base,photo:n.photoUrl,caption:n.text}); }
   catch(e){if(!(e instanceof TelegramApiError)||e.status!==400)throw e;message=await telegramRequest("sendMessage",{...base,text:n.text});}
  }else message=await telegramRequest("sendMessage",{...base,text:n.text});
 }catch(e){
  const policy=deliveryFailure(e instanceof TelegramApiError?e.status:undefined,e instanceof TelegramApiError?e.retryAfter:undefined);
  await pool.query("UPDATE notification_logs SET status=$2,error_message=$3,last_attempt_at=now()+($4::int*interval '1 second') WHERE id=$1",[id,policy.status,safeDeliveryError(e),policy.delaySeconds]);
  return "failed";
 }
 // Never turn a confirmed Telegram send into an automatically retryable error.
 await pool.query("UPDATE notification_logs SET status='sent',sent_at=now(),telegram_message_id=$2,error_message=NULL WHERE id=$1",[id,String(message.message_id)]);
 return "sent";
}
