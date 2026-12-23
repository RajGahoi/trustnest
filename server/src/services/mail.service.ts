import nodemailer from 'nodemailer';
import { config } from '../config/index.js';

let transporter: nodemailer.Transporter | null = null;

export const isMailConfigured = () => Boolean(config.resendKey
  ? config.smtp.from && !config.smtp.from.endsWith('.local>')
  : config.smtp.host && config.smtp.user && config.smtp.pass);

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000,
      requireTLS: config.nodeEnv === 'production',
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    });
  }
  return transporter;
}

const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

export interface EnquiryMail {
  sellerEmail: string;
  deliveryKey?: string;
  listingTitle: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail?: string;
  message?: string;
  channel: string;
}

/** Best-effort: never throws, so a mail outage can't lose the enquiry (it is already stored). */
export async function sendEnquiryEmail(d: EnquiryMail): Promise<boolean> {
  return deliver({
      to: d.sellerEmail,
      bcc: config.enquiryInbox ? undefined : config.smtp.adminCopy || undefined,
      replyTo: d.buyerEmail || undefined,
      subject: `New enquiry for "${d.listingTitle.replace(/[\r\n]/g," ")}"`,
      text: `${d.buyerName} (${d.buyerPhone}${d.buyerEmail ? ', ' + d.buyerEmail : ''}) sent an enquiry via ${d.channel}.\n\n${d.message || '(no message)'}`,
      html: `<p><b>${esc(d.buyerName)}</b> sent an enquiry for <b>${esc(d.listingTitle)}</b> via ${esc(d.channel)}.</p>
<p>Phone: ${esc(d.buyerPhone)}${d.buyerEmail ? '<br>Email: ' + esc(d.buyerEmail) : ''}</p>
<p>${esc(d.message || '(no message)')}</p>`,
  },d.deliveryKey);
}

/** Generic best-effort mail (alerts, notifications). Never throws. */
interface Envelope { to:string; subject:string; text:string; html:string; bcc?:string; replyTo?:string }

async function deliver(opts:Envelope,key?:string):Promise<boolean> {
  if (!isMailConfigured()) return false;
  try {
    if (config.resendKey) {
      const {replyTo,...body} = opts;
      const response = await fetch('https://api.resend.com/emails',{
        method:'POST', redirect:'error', signal:AbortSignal.timeout(10000),
        headers:{Authorization:'Bearer '+config.resendKey,'Content-Type':'application/json',
          ...(key ? {'Idempotency-Key':key} : {})},
        body:JSON.stringify({...body,from:config.smtp.from,reply_to:replyTo}),
      });
      return response.ok && !!(await response.json() as {id:string}).id;
    }
    const result = await getTransporter().sendMail({from:config.smtp.from,...opts});
    return result.accepted.length > 0;
  } catch {
    console.error('[mail] Delivery attempt failed.');
    return false;
  }
}

export const sendMail = (opts:Envelope) => deliver(opts);
export const escapeHtml = esc;
