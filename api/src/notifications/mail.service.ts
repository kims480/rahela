import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { SettingsService } from '../settings/settings.service';

export interface Mail { to: string; subject: string; html: string; text?: string; attachments?: { filename: string; content: Buffer | string; contentType?: string }[] }

/** Sends email through the SMTP account saved in Ops > Settings > Email and invoices. */
@Injectable()
export class MailService {
  private log = new Logger('Mail');
  constructor(private settings: SettingsService) {}

  async ready() {
    const s = (k: string) => this.settings.get(k);
    return !!((await s('SMTP_HOST')) && (await s('SMTP_USER')) && (await s('SMTP_PASS')) && (await s('MAIL_FROM')));
  }

  async send(m: Mail) {
    const s = (k: string) => this.settings.get(k);
    if (!(await this.ready())) throw new BadRequestException('Email is not set up yet. An admin can add the mail account in Settings > Email and invoices.');
    const port = Number((await s('SMTP_PORT')) ?? 587);
    const t = nodemailer.createTransport({
      host: await s('SMTP_HOST'), port, secure: port === 465,
      auth: { user: await s('SMTP_USER'), pass: await s('SMTP_PASS') },
      connectionTimeout: 15_000, greetingTimeout: 15_000,
    });
    const bcc = await s('MAIL_BCC');
    try {
      const r = await t.sendMail({ from: await s('MAIL_FROM'), to: m.to, ...(bcc ? { bcc } : {}), subject: m.subject, html: m.html, text: m.text, attachments: m.attachments });
      this.log.log(`sent "${m.subject}" to ${m.to}`);
      return { ok: true, id: r.messageId };
    } catch (e: any) {
      this.log.warn(`failed "${m.subject}" to ${m.to}: ${e.message}`);
      throw new BadRequestException(`The mail server refused the message: ${e.message}`);
    }
  }
}
