import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { SettingsService } from '../settings/settings.service';

/**
 * Outbound SMS and WhatsApp.
 *
 * Settings come from the admin console (SettingsService), falling back to env.
 * WhatsApp and SMS each have their own provider (WHATSAPP_PROVIDER, SMS_PROVIDER),
 * so e.g. Meta WhatsApp can pair with a local SMS gateway. The older single
 * MESSAGING_PROVIDER is used for both when the per-channel keys are unset.
 * "log" (the default) only logs, so development and tests never send. Each message
 * tries the channels in MESSAGING_CHANNELS order and stops at the first that works;
 * channels left on "log" are skipped when another channel sends for real.
 * Every attempt is written to MessageLog. Adapters live in ./providers.
 */
import { Channel, Cfg, LogProvider, makeProvider, MessagingProvider, OutMessage } from './providers';
export { TwilioProvider } from './providers';
export type { Channel, Kind, OutMessage, SendResult, MessagingProvider } from './providers';

export const MESSAGING_KEYS = ['MESSAGING_PROVIDER', 'WHATSAPP_PROVIDER', 'SMS_PROVIDER', 'MESSAGING_CHANNELS',
  'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_SMS_FROM', 'TWILIO_MESSAGING_SERVICE_SID', 'TWILIO_WHATSAPP_FROM',
  'TWILIO_WA_OTP_SID', 'TWILIO_WA_OTP_SID_AR', 'TWILIO_WA_UPDATE_SID', 'TWILIO_WA_UPDATE_SID_AR',
  'META_WA_PHONE_NUMBER_ID', 'META_WA_TOKEN', 'META_GRAPH_VERSION',
  'WA_TEMPLATE_OTP', 'WA_TEMPLATE_OTP_AR', 'WA_TEMPLATE_UPDATE', 'WA_TEMPLATE_UPDATE_AR',
  'UNIFONIC_APP_SID', 'UNIFONIC_SENDER_ID',
  'INFOBIP_BASE_URL', 'INFOBIP_API_KEY', 'INFOBIP_SMS_FROM', 'INFOBIP_WHATSAPP_FROM',
  'VONAGE_API_KEY', 'VONAGE_API_SECRET', 'VONAGE_SMS_FROM', 'VONAGE_WHATSAPP_FROM',
  'SMSGW_METHOD', 'SMSGW_URL', 'SMSGW_BODY', 'SMSGW_HEADERS', 'SMSGW_SENDER', 'SMSGW_OK'];

/** Provider name per channel, honouring the legacy single MESSAGING_PROVIDER. */
export function channelProviders(cfg: Cfg) {
  const legacy = cfg.MESSAGING_PROVIDER && cfg.MESSAGING_PROVIDER !== 'log' ? cfg.MESSAGING_PROVIDER : undefined;
  return { whatsapp: cfg.WHATSAPP_PROVIDER || legacy || 'log', sms: cfg.SMS_PROVIDER || legacy || 'log' };
}

@Injectable()
export class MessagingService {
  private log = new Logger('Messaging');

  constructor(private prisma: PrismaService, private settings: SettingsService) {}

  private logProvider = new LogProvider((line) => this.log.log(line));

  /** Provider per channel and channel order from the current settings (cached ~15 s). */
  async current(): Promise<{ providers: Record<Channel, MessagingProvider>; channels: Channel[] }> {
    const cfg = await this.settings.snapshot(MESSAGING_KEYS);
    const names = channelProviders(cfg);
    const providers = {
      whatsapp: makeProvider(names.whatsapp, cfg, this.logProvider),
      sms: makeProvider(names.sms, cfg, this.logProvider),
    };
    const channels = (cfg.MESSAGING_CHANNELS ?? 'whatsapp,sms')
      .split(',').map((c) => c.trim()).filter((c): c is Channel => c === 'whatsapp' || c === 'sms');
    return { providers, channels };
  }

  /** Try each channel in order; returns the channel that delivered, or null. */
  async send(m: OutMessage, only?: Channel): Promise<Channel | null> {
    return (await this.attempt(m, only)).channel;
  }

  private async attempt(m: OutMessage, only?: Channel) {
    const { providers, channels } = await this.current();
    let order = only ? [only] : channels;
    // A channel left on "log" must not swallow a code that another channel could really send.
    if (!only && order.some((ch) => providers[ch].name !== 'log')) order = order.filter((ch) => providers[ch].name !== 'log');
    let lastError: string | undefined = 'No channel is configured';
    let lastProvider = providers[order[0] ?? 'sms']?.name ?? 'log';
    for (const ch of order) {
      const provider = providers[ch];
      lastProvider = provider.name;
      if (!provider.supports(ch, m)) { lastError = `${ch} is not set up in ${provider.name}`; continue; }
      const r = await provider.send(ch, m);
      await this.prisma.messageLog.create({ data: {
        phone: m.phone, channel: ch, kind: m.kind, ref: m.kind === 'update' ? m.vars?.['1'] ?? null : null, provider: provider.name,
        status: r.ok ? 'SENT' : 'FAILED', providerId: r.id, error: r.error?.slice(0, 300),
      } }).catch(() => undefined);
      if (r.ok) return { channel: ch as Channel | null, provider: provider.name, id: r.id, error: undefined as string | undefined };
      lastError = r.error;
      this.log.warn(`${ch} via ${provider.name} to ${m.phone} failed: ${r.error}`);
    }
    return { channel: null as Channel | null, provider: lastProvider, id: undefined as string | undefined, error: lastError };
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

  /** Marketing broadcast: WhatsApp only, approved MARKETING template, opted-in users only (checked by the caller). */
  async marketing(phone: string, template: string, vars: Record<string, string>, text: string, lang = 'en') {
    const r = await this.attempt({ phone, kind: 'marketing', text, vars, lang, template }, 'whatsapp');
    return { ok: !!r.channel, provider: r.provider, error: r.error };
  }

  update(phone: string, ref: string, message: string, lang = 'en') {
    const text = lang === 'ar' ? `راحلة ${ref}: ${message}` : `Rahelah ${ref}: ${message}`;
    return this.send({ phone, kind: 'update', text, vars: { '1': ref, '2': message }, lang });
  }
}
