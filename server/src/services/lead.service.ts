import { getDatabase } from '../db/connection.js';
import { AppError } from '../middlewares/error.js';
import { randomUUID } from 'node:crypto';
import { config } from '../config/index.js';
import { indianMobile } from './phone.service.js';
import { isMailConfigured, sendEnquiryEmail } from './mail.service.js';

export interface CreateLeadDTO {
  listingId: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail?: string;
  message?: string;
  channel?: 'CHAT' | 'CALL_INTENT' | 'WHATSAPP' | 'EMAIL';
  buyerId?: string;
}

export class LeadService {
  public static async processMail(leadId:string) {
    const db = getDatabase();
    const now = Date.now();
    const job = db.prepare(`UPDATE enquiry_outbox SET next_try=?, attempts=attempts+1
      WHERE lead_id=? AND state='queued' AND next_try<=? RETURNING destination,attempts`)
      .get(now+120000,leadId,now) as {destination:string;attempts:number}|undefined;
    if (!job) return 'queued';
    const lead = db.prepare('SELECT * FROM leads WHERE id=?').get(leadId) as Record<string,string>;
    const accepted = await sendEnquiryEmail({
      deliveryKey:'lead/'+leadId, sellerEmail:job.destination, listingTitle:lead.listing_title,
      buyerName:lead.buyer_name,buyerEmail:lead.buyer_email,buyerPhone:lead.buyer_phone,message:lead.message,channel:lead.channel,
    });
    const state = accepted ? 'accepted' : job.attempts >= 6 ? 'failed' : 'queued';
    db.prepare('UPDATE enquiry_outbox SET state=?,next_try=? WHERE lead_id=?').run(state,now+60000*4**(job.attempts-1),leadId);
    if (state === 'failed') console.error('[mail] Enquiry needs manual follow-up',leadId);
    return state;
  }

  public static async retryMail() {
    if (!isMailConfigured()) return;
    const due = getDatabase().prepare("SELECT lead_id FROM enquiry_outbox WHERE state='queued' AND next_try<=? LIMIT 10").all(Date.now());
    for (const row of due) await this.processMail(String(row.lead_id));
  }

  public static async createLead(data: CreateLeadDTO) {
    const db = getDatabase();

    if (typeof data.listingId !== 'string' || typeof data.buyerName !== 'string' ||
        typeof (data.buyerEmail ?? '') !== 'string' || typeof (data.message ?? '') !== 'string') throw new AppError('Invalid enquiry.');
    const listing = db.prepare("SELECT id, title, seller_id FROM listings WHERE id = ? AND status='PUBLISHED'").get(data.listingId) as any;
    if (!listing) {
      throw new AppError('Listing not found.', 404, 'LISTING_NOT_FOUND');
    }

    const id = 'lead-' + randomUUID();
    const now = new Date().toISOString();
    const cleanName = (data.buyerName || '').trim().slice(0, 60);
    const cleanPhone = indianMobile(data.buyerPhone);
    const cleanEmail = (data.buyerEmail || '').trim().slice(0, 80);
    const cleanMsg = (data.message || '').trim().slice(0, 500);
    if (!cleanName || !cleanPhone) {
      throw new AppError('Your name and phone number are required to send an enquiry.', 400, 'LEAD_CONTACT_REQUIRED');
    }
    const channel = data.channel || 'CHAT';
    if (cleanEmail && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(cleanEmail)) throw new AppError('Enter a valid reply email.');
    if (!['CHAT','CALL_INTENT','WHATSAPP','EMAIL'].includes(channel)) throw new AppError('Invalid enquiry channel.');
    // Send only to the configured office inbox, never to a sample listing address.
    const destination = config.enquiryInbox;
    const queue = Boolean(destination && isMailConfigured());
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(`
        INSERT INTO leads (id, listing_id, listing_title, buyer_id, buyer_name, buyer_phone, buyer_email, message, channel, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'NEW', ?)
      `).run(
        id,
        data.listingId,
        listing.title,
        data.buyerId || null,
        cleanName,
        cleanPhone,
        cleanEmail,
        cleanMsg,
        channel,
        now
      );

      // Increment leads count on the listing
      db.prepare('UPDATE listings SET leads_count = leads_count + 1 WHERE id = ?').run(data.listingId);

      if (queue) db.prepare('INSERT INTO enquiry_outbox(lead_id,destination) VALUES(?,?)').run(id,destination);
      db.exec('COMMIT');
    } catch (err) { db.exec('ROLLBACK'); throw err; }
    const emailStatus = queue ? await this.processMail(id) : 'unconfigured';

    return {
      id,
      emailStatus, listingId: data.listingId,
      listingTitle: listing.title,
      buyerName: cleanName,
      buyerPhone: cleanPhone,
      buyerEmail: cleanEmail,
      message: cleanMsg,
      channel,
      status: 'NEW',
      createdAt: now
    };
  }

  public static getLeads(sellerId?: string) {
    const db = getDatabase();
    if (sellerId) {
      return db.prepare(`
        SELECT l.*, o.state AS email_status
        FROM leads l
        LEFT JOIN enquiry_outbox o ON l.id=o.lead_id
        JOIN listings lst ON l.listing_id = lst.id
        WHERE lst.seller_id = ?
        ORDER BY l.created_at DESC
      `).all(sellerId);
    }
    return db.prepare('SELECT l.*,o.state AS email_status FROM leads l LEFT JOIN enquiry_outbox o ON l.id=o.lead_id ORDER BY l.created_at DESC LIMIT 100').all();
  }

  public static updateLeadStatus(id: string, status: 'NEW' | 'CONTACTED' | 'CLOSED') {
    const db = getDatabase();
    db.prepare('UPDATE leads SET status = ? WHERE id = ?').run(status, id);
    return true;
  }
}
