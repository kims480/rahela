import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { SettingsService } from '../settings/settings.service';

/**
 * Outbound SMS and WhatsApp.
 *
 * Settings come from the admin console (SettingsService), falling back to env.
 * MESSAGING_PROVIDER=twilio sends for real; anything else ("log", the default) only
 * logs, so development and tests never send. Each message tries the channels in
 * MESSAGING_CHANNELS order (default "whatsapp,sms") and stops at the first that
 * the provider accepts. Every attempt is written to MessageLog for operations.
 *
 * WhatsApp rule (Meta): messages a business starts must use an approved template.
 * Set TWILIO_WA_OTP_SID / TWILIO_WA_UPDATE_SID (and the _AR variants) to the
 * Content SIDs of those templates. Without a template SID, WhatsApp sends free
 * text, which only works in the Twilio sandbox or inside a 24-hour reply window.
 */
export type Channel = 'whatsapp' | 'sms';
export type Kind = 'otp' | 'update';

export interface OutMessage {
  phone: string; // E.164, e.g. +96891234567
  kind: Kind;
  text: string; // full text, used for SMS and free-form WhatsApp
  vars: Record<string, string>; // template variables for WhatsApp
  lang?: string;
}

export interface SendResult { ok: boolean; id?: string; error?: string }

export interface MessagingProvider {
  name: string;
  supports(channel: Channel, m: OutMessage): boolean;
  send(channel: Channel, m: OutMessage): Promise<SendResult>;
}

class LogProvider implements MessagingProvider {
  name = 'log';
  private log = new Logger('Messaging');
  supports() { return true; }
  async send(channel: Channel, m: OutMessage): Promise<SendResult> {
    this.log.log(`[${channel}] ${m.phone}: ${m.kind === 'otp' ? m.text.replace(/\d{6}/, '******') : m.text}`);
    return { ok: true, id: 'log' };
  }
}

export class TwilioProvider implements MessagingProvider {
  name = 'twilio';
  constructor(private env: NodeJS.ProcessEnv = process.env, private http: typeof fetch = fetch) {}

  private template(m: OutMessage) {
    const ar = m.lang === 'ar';
    const key = m.kind === 'otp' ? 'TWILIO_WA_OTP_SID' : 'TWILIO_WA_UPDATE_SID';
    return (ar && this.env[`${key}_AR`]) || this.env[key];
  }

  supports(channel: Channel) {
    if (!this.env.TWILIO_ACCOUNT_SID || !this.env.TWILIO_AUTH_TOKEN) return false;
    if (channel === 'whatsapp') return !!this.env.TWILIO_WHATSAPP_FROM;
    return !!(this.env.TWILIO_SMS_FROM || this.env.TWILIO_MESSAGING_SERVICE_SID);
  }

  async send(channel: Channel, m: OutMessage): Promise<SendResult> {
    const e = this.env;
    const form = new URLSearchParams();
    if (channel === 'whatsapp') {
      form.set('To', `whatsapp:${m.phone}`);
      form.set('From', e.TWILIO_WHATSAPP_FROM!.startsWith('whatsapp:') ? e.TWILIO_WHATSAPP_FROM! : `whatsapp:${e.TWILIO_WHATSAPP_FROM}`);
      const sid = this.template(m);
      if (sid) {
        form.set('ContentSid', sid);
        form.set('ContentVariables', JSON.stringify(m.vars));
      } else form.set('Body', m.text);
    } else {
      form.set('To', m.phone);
      if (e.TWILIO_MESSAGING_SERVICE_SID) form.set('MessagingServiceSid', e.TWILIO_MESSAGING_SERVICE_SID);
      else form.set('From', e.TWILIO_SMS_FROM!);
      form.set('Body', m.text);
    }
    const auth = Buffer.from(`${e.TWILIO_ACCOUNT_SID}:${e.TWILIO_AUTH_TOKEN}`).toString('base64');
    try {
      const r = await this.http(`https://api.twilio.com/2010-04-01/Accounts/${e.TWILIO_ACCOUNT_SID}/Messages.json`, {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        signal: AbortSignal.timeout(10_000),
      });
      const j: any = await r.json().catch(() => ({}));
      return r.ok ? { ok: true, id: j.sid } : { ok: false, error: `${r.status} ${j.code ?? ''} ${j.message ?? ''}`.trim() };
    } catch (err: any) {
      return { ok: false, error: String(err?.message ?? err) };
    }
  }
}

const KEYS = ['MESSAGING_PROVIDER', 'MESSAGING_CHANNELS', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_SMS_FROM',
  'TWILIO_MESSAGING_SERVICE_SID', 'TWILIO_WHATSAPP_FROM', 'TWILIO_WA_OTP_SID', 'TWILIO_WA_OTP_SID_AR', 'TWILIO_WA_UPDATE_SID', 'TWILIO_WA_UPDATE_SID_AR'];
const logProvider = new LogProvider();

@Injectable()
export class MessagingService {
  private log = new Logger('Messaging');

  constructor(private prisma: PrismaService, private settings: SettingsService) {}

  /** Provider and channel order from the current settings (cached ~15 s). */
  async current(): Promise<{ provider: MessagingProvider; channels: Channel[] }> {
    const cfg = await this.settings.snapshot(KEYS);
    const provider = cfg.MESSAGING_PROVIDER === 'twilio' ? new TwilioProvider(cfg as NodeJS.ProcessEnv) : logProvider;
    const channels = (cfg.MESSAGING_CHANNELS ?? 'whatsapp,sms')
      .split(',').map((c) => c.trim()).filter((c): c is Channel => c === 'whatsapp' || c === 'sms');
    return { provider, channels };
  }

  /** Try each channel in order; returns the channel that delivered, or null. */
  async send(m: OutMessage, only?: Channel): Promise<Channel | null> {
    return (await this.attempt(m, only)).channel;
  }

  private async attempt(m: OutMessage, only?: Channel) {
    const { provider, channels } = await this.current();
    let lastError: string | undefined = 'No channel is configured';
    for (const ch of only ? [only] : channels) {
      if (!provider.supports(ch, m)) { lastError = `${ch} is not configured`; continue; }
      const r = await provider.send(ch, m);
      await this.prisma.messageLog.create({ data: {
        phone: m.phone, channel: ch, kind: m.kind, provider: provider.name,
        status: r.ok ? 'SENT' : 'FAILED', providerId: r.id, error: r.error?.slice(0, 300),
      } }).catch(() => undefined);
      if (r.ok) return { channel: ch as Channel | null, provider: provider.name, id: r.id, error: undefined as string | undefined };
      lastError = r.error;
      this.log.warn(`${ch} to ${m.phone} failed: ${r.error}`);
    }
    return { channel: null as Channel | null, provider: provider.name, id: undefined as string | undefined, error: lastError };
  }

  /** Admin "send test" button: a plain message on one channel or the normal order. */
  async test(phone: string, channel?: Channel) {
    const text = 'Rahelah test message. Your WhatsApp/SMS settings work.';
    const r = await this.attempt({ phone, kind: 'update', text, vars: { '1': 'TEST', '2': 'Your WhatsApp/SMS settings work.' } }, channel);
    return { ok: !!r.channel, channel: r.channel, provider: r.provider, id: r.id, error: r.error };
  }

  otp(phone: string, code: string, lang = 'en') {
    const text = lang === 'ar'
      ? `رمز التحقق في راحلة: ${code}. صالح لمدة 5 دقائق. لا تشاركه مع أحد.`
      : `Your Rahelah code is ${code}. It expires in 5 minutes. Do not share it.`;
    return this.send({ phone, kind: 'otp', text, vars: { '1': code }, lang });
  }

  update(phone: string, ref: string, message: string, lang = 'en') {
    const text = lang === 'ar' ? `راحلة ${ref}: ${message}` : `Rahelah ${ref}: ${message}`;
    return this.send({ phone, kind: 'update', text, vars: { '1': ref, '2': message }, lang });
  }
}
