import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { config } from '../config.js';
const credentials=config.awsAccessKeyId&&config.awsSecretAccessKey?{accessKeyId:config.awsAccessKeyId,secretAccessKey:config.awsSecretAccessKey}:undefined;
const ses=new SESv2Client({region:config.awsRegion,credentials});
const sns=new SNSClient({region:config.awsRegion,credentials});
export async function sendCampaign({title,message,channel,subscribers}){
 let count=0;
 if((channel==='email'||channel==='both')&&(!config.awsSesFromEmail||!config.siteUrl))throw new Error('Configure SITE_URL and AWS_SES_FROM_EMAIL, and verify the sender in Amazon SES before sending email.');
 if((channel==='sms'||channel==='both')&&!config.awsRegion)throw new Error('Configure AWS_REGION for Amazon SNS.');
 for(const s of subscribers){
  if((channel==='email'||channel==='both')&&s.email&&s.email_consent){const source=s.source==='customer'?'customer':'subscriber';const unsubscribe=`${config.siteUrl}/?unsubscribe=${encodeURIComponent(s.id)}&source=${source}`;const html=`<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#51453e"><h1>${escapeHtml(title)}</h1><p style="line-height:1.7">${escapeHtml(message).replace(/\n/g,'<br>')}</p><hr style="border:0;border-top:1px solid #eee"><p style="font-size:12px;color:#81756c">You received this because you opted in to Lila Trendy Baby Shop updates.</p><a href="${unsubscribe}" style="font-size:12px;color:#9d655c">Unsubscribe from shop updates</a></div>`;await ses.send(new SendEmailCommand({FromEmailAddress:config.awsSesFromEmail,Destination:{ToAddresses:[s.email]},Content:{Simple:{Subject:{Data:title,Charset:'UTF-8'},Body:{Text:{Data:`${message}\n\nYou received this because you opted in to Lila Trendy Baby Shop updates. Unsubscribe: ${unsubscribe}`,Charset:'UTF-8'},Html:{Data:html,Charset:'UTF-8'}},Headers:[{Name:'List-Unsubscribe',Value:`<${unsubscribe}>`}]}}}));count++;}
  if((channel==='sms'||channel==='both')&&s.phone&&s.sms_consent){await sns.send(new PublishCommand({PhoneNumber:s.phone,Message:`${title}: ${message} Reply STOP to opt out.`,MessageAttributes:{'AWS.SNS.SMS.SenderID':{DataType:'String',StringValue:config.awsSnsSenderId},'AWS.SNS.SMS.SMSType':{DataType:'String',StringValue:'Promotional'}}}));count++;}
 }
 return count;
}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))}
