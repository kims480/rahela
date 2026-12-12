/**
 * WhatsApp and SMS provider adapters. Each takes a settings snapshot (cfg) and an
 * injectable fetch so tests never touch the network.
 *
 * WhatsApp rule (Meta): a message the business starts must use an approved template.
 * Meta Cloud API, Infobip and Vonage all send Meta templates by NAME, configured once in
 * WA_TEMPLATE_OTP / WA_TEMPLATE_UPDATE (+ _AR). Twilio uses its own Content SIDs.
 * Templates: code = body {{1}} code (+ copy-code button); update = body {{1}} ref, {{2}} message.
 */
export type Channel = 'whatsapp' | 'sms';
export type Kind = 'otp' | 'update' | 'marketing';
export type Cfg = Record<string, string | undefined>;

export interface OutMessage {
  phone: string; // E.164, e.g. +96891234567
  kind: Kind;
  text: string; // full text, used for SMS and free-form WhatsApp
  vars: Record<string, string>; // template variables, '1', '2', ...
  lang?: string;
  /** Marketing: approved template name (or Twilio Content SID) chosen for this broadcast. */
  template?: string;
}
export interface SendResult { ok: boolean; id?: string; error?: string }
export interface MessagingProvider {
  name: string;
  supports(channel: Channel, m?: OutMessage): boolean;
  send(channel: Channel, m: OutMessage): Promise<SendResult>;
}

const TIMEOUT = 10_000;
const digits = (phone: string) => phone.replace(/\D/g, '');
const ordered = (v: Record<string, string>) => Object.keys(v).sort((a, b) => +a - +b).map((k) => v[k]);
const fail = (r: { status: number }, j: any, msg?: unknown) => ({ ok: false, error: `${r.status} ${msg ?? JSON.stringify(j).slice(0, 200)}`.trim() });
const caught = (err: any): SendResult => ({ ok: false, error: String(err?.message ?? err) });

/** Meta template name for this message, Arabic when the user reads Arabic and one is set. */
export function templateName(cfg: Cfg, m: OutMessage) {
  if (m.template) return { name: m.template, lang: m.lang === 'ar' || m.lang === 'ur' ? m.lang : 'en' };
  const key = m.kind === 'otp' ? 'WA_TEMPLATE_OTP' : 'WA_TEMPLATE_UPDATE';
  if (m.lang === 'ar' && cfg[`${key}_AR`]) return { name: cfg[`${key}_AR`]!, lang: 'ar' };
  return cfg[key] ? { name: cfg[key]!, lang: 'en' } : null;
}

/** Meta-style components: body parameters, plus the copy-code button for authentication templates. */
function metaComponents(m: OutMessage) {
  const comps: object[] = [{ type: 'body', parameters: ordered(m.vars).map((text) => ({ type: 'text', text })) }];
  if (m.kind === 'otp') comps.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: m.vars['1'] }] });
  return comps;
}

export class LogProvider implements MessagingProvider {
  name = 'log';
  constructor(private out: (s: string) => void) {}
  supports() { return true; }
  async send(channel: Channel, m: OutMessage): Promise<SendResult> {
    this.out(`[${channel}] ${m.phone}: ${m.kind === 'otp' ? m.text.replace(/\d{6}/, '******') : m.text}`);
    return { ok: true, id: 'log' };
  }
}

/** Twilio Programmable Messaging (SMS + WhatsApp with Content SIDs). */
export class TwilioProvider implements MessagingProvider {
  name = 'twilio';
  constructor(private env: Cfg = process.env, private http: typeof fetch = fetch) {}

  private template(m: OutMessage) {
    if (m.template) return m.template;
    const key = m.kind === 'otp' ? 'TWILIO_WA_OTP_SID' : 'TWILIO_WA_UPDATE_SID';
    return (m.lang === 'ar' && this.env[`${key}_AR`]) || this.env[key];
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
      if (sid) { form.set('ContentSid', sid); form.set('ContentVariables', JSON.stringify(m.vars)); } else form.set('Body', m.text);
    } else {
      form.set('To', m.phone);
      if (e.TWILIO_MESSAGING_SERVICE_SID) form.set('MessagingServiceSid', e.TWILIO_MESSAGING_SERVICE_SID);
      else form.set('From', e.TWILIO_SMS_FROM!);
      form.set('Body', m.text);
    }
    const auth = Buffer.from(`${e.TWILIO_ACCOUNT_SID}:${e.TWILIO_AUTH_TOKEN}`).toString('base64');
    try {
      const r = await this.http(`https://api.twilio.com/2010-04-01/Accounts/${e.TWILIO_ACCOUNT_SID}/Messages.json`, {
        method: 'POST', headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(), signal: AbortSignal.timeout(TIMEOUT),
      });
      const j: any = await r.json().catch(() => ({}));
      return r.ok ? { ok: true, id: j.sid } : { ok: false, error: `${r.status} ${j.code ?? ''} ${j.message ?? ''}`.trim() };
    } catch (err) { return caught(err); }
  }
}

/** Meta WhatsApp Cloud API, direct (WhatsApp only). */
export class MetaWhatsAppProvider implements MessagingProvider {
  name = 'meta';
  constructor(private cfg: Cfg, private http: typeof fetch = fetch) {}
  supports(channel: Channel) { return channel === 'whatsapp' && !!this.cfg.META_WA_PHONE_NUMBER_ID && !!this.cfg.META_WA_TOKEN; }
  async send(_c: Channel, m: OutMessage): Promise<SendResult> {
    const t = templateName(this.cfg, m);
    const body = t
      ? { messaging_product: 'whatsapp', to: digits(m.phone), type: 'template', template: { name: t.name, language: { code: t.lang }, components: metaComponents(m) } }
      : { messaging_product: 'whatsapp', to: digits(m.phone), type: 'text', text: { body: m.text } };
    try {
      const v = this.cfg.META_GRAPH_VERSION || 'v21.0';
      const r = await this.http(`https://graph.facebook.com/${v}/${this.cfg.META_WA_PHONE_NUMBER_ID}/messages`, {
        method: 'POST', headers: { Authorization: `Bearer ${this.cfg.META_WA_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT),
      });
      const j: any = await r.json().catch(() => ({}));
      return r.ok && j.messages?.[0]?.id ? { ok: true, id: j.messages[0].id } : fail(r, j, j.error?.message);
    } catch (err) { return caught(err); }
  }
}

/** Unifonic (SMS). Popular across the GCC; sender IDs are registered per country. */
export class UnifonicProvider implements MessagingProvider {
  name = 'unifonic';
  constructor(private cfg: Cfg, private http: typeof fetch = fetch) {}
  supports(channel: Channel) { return channel === 'sms' && !!this.cfg.UNIFONIC_APP_SID && !!this.cfg.UNIFONIC_SENDER_ID; }
  async send(_c: Channel, m: OutMessage): Promise<SendResult> {
    const form = new URLSearchParams({ AppSid: this.cfg.UNIFONIC_APP_SID!, SenderID: this.cfg.UNIFONIC_SENDER_ID!, Recipient: digits(m.phone), Body: m.text });
    try {
      const r = await this.http('https://el.cloud.unifonic.com/rest/SMS/messages', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: form.toString(), signal: AbortSignal.timeout(TIMEOUT),
      });
      const j: any = await r.json().catch(() => ({}));
      const ok = r.ok && (j.success === true || j.success === 'true');
      return ok ? { ok: true, id: String(j.data?.MessageID ?? '') } : fail(r, j, j.message ?? j.errorCode);
    } catch (err) { return caught(err); }
  }
}

/** Infobip (SMS + WhatsApp). */
export class InfobipProvider implements MessagingProvider {
  name = 'infobip';
  constructor(private cfg: Cfg, private http: typeof fetch = fetch) {}
  private get base() { return `https://${(this.cfg.INFOBIP_BASE_URL ?? '').replace(/^https?:\/\//, '').replace(/\/+$/, '')}`; }
  supports(channel: Channel) {
    if (!this.cfg.INFOBIP_BASE_URL || !this.cfg.INFOBIP_API_KEY) return false;
    return channel === 'whatsapp' ? !!this.cfg.INFOBIP_WHATSAPP_FROM : !!this.cfg.INFOBIP_SMS_FROM;
  }
  async send(channel: Channel, m: OutMessage): Promise<SendResult> {
    const c = this.cfg;
    let path: string, body: object;
    if (channel === 'sms') {
      path = '/sms/2/text/advanced';
      body = { messages: [{ destinations: [{ to: digits(m.phone) }], from: c.INFOBIP_SMS_FROM, text: m.text }] };
    } else {
      const t = templateName(c, m);
      const from = digits(c.INFOBIP_WHATSAPP_FROM!), to = digits(m.phone);
      if (t) {
        path = '/whatsapp/1/message/template';
        const templateData: any = { body: { placeholders: ordered(m.vars) } };
        if (m.kind === 'otp') templateData.buttons = [{ type: 'URL', parameter: m.vars['1'] }];
        body = { messages: [{ from, to, content: { templateName: t.name, templateData, language: t.lang } }] };
      } else {
        path = '/whatsapp/1/message/text';
        body = { from, to, content: { text: m.text } };
      }
    }
    try {
      const r = await this.http(this.base + path, {
        method: 'POST', headers: { Authorization: `App ${c.INFOBIP_API_KEY}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT),
      });
      const j: any = await r.json().catch(() => ({}));
      const msg = j.messages?.[0] ?? j;
      const rejected = ['REJECTED', 'UNDELIVERABLE'].includes(msg?.status?.groupName);
      return r.ok && !rejected ? { ok: true, id: msg.messageId } : fail(r, j, j.requestError?.serviceException?.text ?? msg?.status?.description);
    } catch (err) { return caught(err); }
  }
}

/** Vonage (SMS API + Messages API for WhatsApp). */
export class VonageProvider implements MessagingProvider {
  name = 'vonage';
  constructor(private cfg: Cfg, private http: typeof fetch = fetch) {}
  supports(channel: Channel) {
    if (!this.cfg.VONAGE_API_KEY || !this.cfg.VONAGE_API_SECRET) return false;
    return channel === 'whatsapp' ? !!this.cfg.VONAGE_WHATSAPP_FROM : !!this.cfg.VONAGE_SMS_FROM;
  }
  async send(channel: Channel, m: OutMessage): Promise<SendResult> {
    const c = this.cfg;
    try {
      if (channel === 'sms') {
        const form = new URLSearchParams({ api_key: c.VONAGE_API_KEY!, api_secret: c.VONAGE_API_SECRET!, from: c.VONAGE_SMS_FROM!, to: digits(m.phone), text: m.text });
        if (/[^\x00-\x7F]/.test(m.text)) form.set('type', 'unicode');
        const r = await this.http('https://rest.nexmo.com/sms/json', {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString(), signal: AbortSignal.timeout(TIMEOUT),
        });
        const j: any = await r.json().catch(() => ({}));
        const msg = j.messages?.[0];
        return r.ok && msg?.status === '0' ? { ok: true, id: msg['message-id'] } : fail(r, j, msg?.['error-text']);
      }
      const t = templateName(c, m);
      const base = { channel: 'whatsapp', to: digits(m.phone), from: digits(c.VONAGE_WHATSAPP_FROM!) };
      const body = t
        ? { ...base, message_type: 'custom', custom: { type: 'template', template: { name: t.name, language: { policy: 'deterministic', code: t.lang }, components: metaComponents(m) } } }
        : { ...base, message_type: 'text', text: m.text };
      const auth = Buffer.from(`${c.VONAGE_API_KEY}:${c.VONAGE_API_SECRET}`).toString('base64');
      const r = await this.http('https://api.nexmo.com/v1/messages', {
        method: 'POST', headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT),
      });
      const j: any = await r.json().catch(() => ({}));
      return r.ok && j.message_uuid ? { ok: true, id: j.message_uuid } : fail(r, j, j.title ?? j.detail);
    } catch (err) { return caught(err); }
  }
}

/**
 * Any HTTP SMS gateway (Omantel, Ooredoo and local bulk-SMS resellers).
 * URL and body are templates with {to} (+968...), {to_digits} (968...), {to_local} (8 digits), {text} and {sender}.
 * Values are URL-encoded in the URL and JSON-escaped in a JSON body.
 */
export class HttpSmsProvider implements MessagingProvider {
  name = 'http';
  constructor(private cfg: Cfg, private http: typeof fetch = fetch) {}
  supports(channel: Channel) { return channel === 'sms' && !!this.cfg.SMSGW_URL; }
  private fill(tpl: string, m: OutMessage, enc: (s: string) => string) {
    const d = digits(m.phone);
    const v: Record<string, string> = { to: m.phone, to_digits: d, to_local: d.replace(/^968/, ''), text: m.text, sender: this.cfg.SMSGW_SENDER ?? '' };
    return tpl.replace(/\{(to|to_digits|to_local|text|sender)\}/g, (_, k) => enc(v[k]));
  }
  async send(_c: Channel, m: OutMessage): Promise<SendResult> {
    const c = this.cfg;
    const method = c.SMSGW_METHOD === 'GET' ? 'GET' : 'POST';
    const url = this.fill(c.SMSGW_URL!, m, encodeURIComponent);
    const headers: Record<string, string> = {};
    for (const line of (c.SMSGW_HEADERS ?? '').split(/\r?\n|\s\|\s/)) {
      const i = line.indexOf(':');
      if (i > 0) headers[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
    let body: string | undefined;
    if (method === 'POST' && c.SMSGW_BODY) {
      const json = c.SMSGW_BODY.trim().startsWith('{');
      body = this.fill(c.SMSGW_BODY, m, json ? (s) => JSON.stringify(s).slice(1, -1) : encodeURIComponent);
      headers['Content-Type'] ??= json ? 'application/json' : 'application/x-www-form-urlencoded';
    }
    try {
      const r = await this.http(url, { method, headers, body, signal: AbortSignal.timeout(TIMEOUT) });
      const text = await r.text().catch(() => '');
      const okText = c.SMSGW_OK?.trim();
      const ok = r.ok && (!okText || text.includes(okText));
      return ok ? { ok: true, id: text.slice(0, 80) } : { ok: false, error: `${r.status} ${text.slice(0, 200)}` };
    } catch (err) { return caught(err); }
  }
}

export const WHATSAPP_PROVIDERS = ['log', 'twilio', 'meta', 'infobip', 'vonage'] as const;
export const SMS_PROVIDERS = ['log', 'twilio', 'unifonic', 'infobip', 'vonage', 'http'] as const;

export function makeProvider(name: string | undefined, cfg: Cfg, log: LogProvider, http: typeof fetch = fetch): MessagingProvider {
  switch (name) {
    case 'twilio': return new TwilioProvider(cfg, http);
    case 'meta': return new MetaWhatsAppProvider(cfg, http);
    case 'unifonic': return new UnifonicProvider(cfg, http);
    case 'infobip': return new InfobipProvider(cfg, http);
    case 'vonage': return new VonageProvider(cfg, http);
    case 'http': return new HttpSmsProvider(cfg, http);
    default: return log;
  }
}
