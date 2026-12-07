import nodemailer from 'nodemailer';
import { config } from '../config/index.js';

let transporter: nodemailer.Transporter | null = null;

export const isMailConfigured = () => Boolean(config.smtp.host && config.smtp.user && config.smtp.pass);

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    });
  }
  return transporter;
}

const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

export interface EnquiryMail {
  sellerEmail: string;
  listingTitle: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail?: string;
  message?: string;
  channel: string;
}

/** Best-effort: never throws, so a mail outage can't lose the enquiry (it is already stored). */
export async function sendEnquiryEmail(d: EnquiryMail): Promise<boolean> {
  if (!isMailConfigured()) {
    console.warn('[mail] SMTP not configured - enquiry stored but email not sent.');
    return false;
  }
  try {
    await getTransporter().sendMail({
      from: config.smtp.from,
      to: d.sellerEmail,
      bcc: config.smtp.adminCopy || undefined,
      replyTo: d.buyerEmail || undefined,
      subject: `New enquiry for "${d.listingTitle}"`,
      text: `${d.buyerName} (${d.buyerPhone}${d.buyerEmail ? ', ' + d.buyerEmail : ''}) sent an enquiry via ${d.channel}.\n\n${d.message || '(no message)'}`,
      html: `<p><b>${esc(d.buyerName)}</b> sent an enquiry for <b>${esc(d.listingTitle)}</b> via ${esc(d.channel)}.</p>
<p>Phone: ${esc(d.buyerPhone)}${d.buyerEmail ? '<br>Email: ' + esc(d.buyerEmail) : ''}</p>
<p>${esc(d.message || '(no message)')}</p>`,
    });
    return true;
  } catch (err) {
    console.error('[mail] failed to send enquiry email:', err);
    return false;
  }
}

/** Generic best-effort mail (alerts, notifications). Never throws. */
export async function sendMail(opts: { to: string; subject: string; text: string; html: string }): Promise<boolean> {
  if (!isMailConfigured()) return false;
  try {
    await getTransporter().sendMail({ from: config.smtp.from, ...opts });
    return true;
  } catch (err) {
    console.error('[mail] failed to send:', err);
    return false;
  }
}

export const escapeHtml = esc;
