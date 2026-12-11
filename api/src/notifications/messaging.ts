import { Injectable, Logger } from '@nestjs/common';

/**
 * SMS and WhatsApp delivery through a licensed provider.
 *
 *   MESSAGING_PROVIDER  log (default, writes to the server log) | twilio | unifonic
 *   OTP_CHANNELS        channels tried in order for sign-in codes, default "whatsapp,sms"
 *   NOTIFY_CHANNELS     channels tried in order for shipment updates, default "whatsapp,sms"
 *                       set to "none" to keep shipment updates in-app and push only
 *   PUBLIC_URL          optional, e.g. https://rahela.dandywaves.com, appended to update links
 *
 * Twilio (SMS + WhatsApp):
 *   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN
 *   TWILIO_SMS_FROM            sender ID or number, or TWILIO_MESSAGING_SERVICE_SID
 *   TWILIO_WHATSAPP_FROM       approved WhatsApp sender, e.g. +96871234567
 *   TWILIO_WA_OTP_TEMPLATE     Content SID (HX...) of an approved authentication template, variable {{1}} = code
 *   TWILIO_WA_NOTIFY_TEMPLATE  Content SID of an approved utility template, {{1}} = title, {{2}} = details
 *   Without a template WhatsApp sends free text, which Meta only allows inside a 24-hour customer session.
 *
 * Unifonic (SMS):
 *   UNIFONIC_APP_SID, UNIFONIC_SENDER_ID
 */
export type Channel = 'sms' | 'whatsapp';
export type Purpose = 'otp' | 'notify';

export interface OutgoingMessage {
  to: string; // E.164, e.g. +96891234567
  text: string;
  purpose: Purpose;
  vars: string[]; // template variables, in order
}

export interface MessagingProvider {
  readonly name: string;
  supports(channel: Channel): boolean;
  send(channel: Channel, msg: OutgoingMessage): Promise<string | undefined>; // provider message id
}

const env = (k: string) => process.env[k]?.trim() || undefined;
const need = (k: string) => {
  const v = env(k);
  if (!v) throw new Error(`${k} is not set`);
  return v;
};
const mask = (phone: string) => phone.replace(/\d(?=\d{3})/g, '•');

async function postForm(url: string, form: Record<string, string>, headers: Record<string, string> = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', ...headers },
    body: new URLSearchParams(form).toString(),
    signal: AbortSignal.timeout(10_000),
  });
  const text = await res.text();
  let json: any;
  try { json = JSON.parse(text); } catch { json = undefined; }
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${json?.message ?? text.slice(0, 200)}`);
  return json;
}

export class LogProvider implements MessagingProvider {
  readonly name = 'log';
  private log = new Logger('Messaging');
  supports() { return true; }
  async send(channel: Channel, msg: OutgoingMessage) {
    this.log.log(`[${channel}] to ${mask(msg.to)}: ${msg.text}`);
    return undefined;
  }
}

export class TwilioProvider implements MessagingProvider {
  readonly name = 'twilio';
  supports(channel: Channel) {
    return channel === 'sms' ? !!(env('TWILIO_SMS_FROM') || env('TWILIO_MESSAGING_SERVICE_SID')) : !!env('TWILIO_WHATSAPP_FROM');
  }
  async send(channel: Channel, msg: OutgoingMessage) {
    const sid = need('TWILIO_ACCOUNT_SID');
    const auth = Buffer.from(`${sid}:${need('TWILIO_AUTH_TOKEN')}`).toString('base64');
    const form: Record<string, string> = {};
    if (channel === 'whatsapp') {
      form.From = `whatsapp:${need('TWILIO_WHATSAPP_FROM')}`;
      form.To = `whatsapp:${msg.to}`;
      const template = env(msg.purpose === 'otp' ? 'TWILIO_WA_OTP_TEMPLATE' : 'TWILIO_WA_NOTIFY_TEMPLATE');
      if (template) {
        form.ContentSid = template;
        form.ContentVariables = JSON.stringify(Object.fromEntries(msg.vars.map((v, i) => [String(i + 1), v])));
      } else {
        form.Body = msg.text;
      }
    } else {
      const service = env('TWILIO_MESSAGING_SERVICE_SID');
      if (service) form.MessagingServiceSid = service;
      else form.From = need('TWILIO_SMS_FROM');
      form.To = msg.to;
      form.Body = msg.text;
    }
    const r = await postForm(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, form, { Authorization: `Basic ${auth}` });
    return r?.sid as string | undefined;
  }
}

export class UnifonicProvider implements MessagingProvider {
  readonly name = 'unifonic';
  supports(channel: Channel) { return channel === 'sms'; }
  async send(_channel: Channel, msg: OutgoingMessage) {
    const r = await postForm('https://el.cloud.unifonic.com/rest/SMS/messages', {
      AppSid: need('UNIFONIC_APP_SID'),
      SenderID: need('UNIFONIC_SENDER_ID'),
      Recipient: msg.to.replace(/^\+/, ''),
      Body: msg.text,
    });
    if (r && r.success === false) throw new Error(r.message ?? 'Unifonic rejected the message');
    return r?.data?.MessageID ? String(r.data.MessageID) : undefined;
  }
}

export function providerFromEnv(): MessagingProvider {
  switch ((env('MESSAGING_PROVIDER') ?? 'log').toLowerCase()) {
    case 'twilio': return new TwilioProvider();
    case 'unifonic': return new UnifonicProvider();
    default: return new LogProvider();
  }
}

const channelsFrom = (v: string | undefined, fallback: Channel[]): Channel[] => {
  if (v === undefined) return fallback;
  return v.split(',').map((c) => c.trim().toLowerCase()).filter((c): c is Channel => c === 'sms' || c === 'whatsapp');
};

const OTP_TEXT: Record<string, (code: string) => string> = {
  en: (c) => `${c} is your Rahelah verification code. It expires in 5 minutes. Do not share it.`,
  ar: (c) => `${c} هو رمز التحقق الخاص بك في راحلة. صالح لمدة 5 دقائق. لا تشاركه مع أحد.`,
};

@Injectable()
export class MessagingService {
  private log = new Logger('Messaging');
  constructor(readonly provider: MessagingProvider = providerFromEnv()) {}

  get otpChannels() { return channelsFrom(env('OTP_CHANNELS'), ['whatsapp', 'sms']); }
  get notifyChannels() { return channelsFrom(env('NOTIFY_CHANNELS'), ['whatsapp', 'sms']); }

  /** Tries each channel in order and stops at the first that the provider accepts. */
  private async deliver(channels: Channel[], msg: OutgoingMessage) {
    const errors: string[] = [];
    for (const ch of channels.filter((c) => this.provider.supports(c))) {
      try {
        const id = await this.provider.send(ch, msg);
        return { channel: ch, id };
      } catch (e: any) {
        errors.push(`${ch}: ${e?.message ?? e}`);
        this.log.warn(`${this.provider.name} ${ch} to ${mask(msg.to)} failed: ${e?.message ?? e}`);
      }
    }
    throw new Error(errors.length ? errors.join('; ') : `No channel configured for ${msg.purpose} (provider ${this.provider.name})`);
  }

  sendOtp(phone: string, code: string, language = 'en') {
    const text = (OTP_TEXT[language] ?? OTP_TEXT.en)(code);
    return this.deliver(this.otpChannels, { to: phone, text, purpose: 'otp', vars: [code] });
  }

  /** Best effort: shipment updates never fail the request that caused them. */
  async notify(phone: string, title: string, body: string, link?: string) {
    if (!this.notifyChannels.length) return;
    const base = env('PUBLIC_URL');
    const details = link && base ? `${body} ${base.replace(/\/$/, '')}${link}` : body;
    try {
      await this.deliver(this.notifyChannels, { to: phone, text: `Rahelah: ${title}. ${details}`, purpose: 'notify', vars: [title, details] });
    } catch (e: any) {
      this.log.warn(`update to ${mask(phone)} not delivered: ${e?.message ?? e}`);
    }
  }
}
