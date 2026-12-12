import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { CacheService } from '../common/cache.service';
import { PrismaService } from '../common/prisma.service';

/**
 * Integration settings that admins manage from the ops console.
 *
 * A value saved in the database wins; otherwise the environment variable of the
 * same name is used, so a server configured only through .env keeps working.
 * Secrets are encrypted at rest (AES-256-GCM, key from SETTINGS_KEY or JWT_SECRET)
 * and are never sent back to the browser, only a masked hint.
 */
export type FieldType = 'text' | 'secret' | 'select' | 'boolean';
export interface Field {
  key: string; label: string; type: FieldType; help?: string; options?: [string, string][]; placeholder?: string;
  /** Show only when one of these settings has one of these values (any match). */
  when?: [string, string[]][];
  /** Sub-heading shown above this field. */
  section?: string;
}
export interface Group { id: string; title: string; description: string; fields: Field[]; ready?: boolean }

export const GROUPS: Group[] = [
  {
    id: 'messaging', title: 'WhatsApp and SMS', ready: true,
    description: 'Sign-in codes and shipment updates. Pick a provider for each channel; channels are tried in order.',
    fields: [
      { key: 'WHATSAPP_PROVIDER', label: 'WhatsApp provider', type: 'select', options: [['log', 'Off (log only)'], ['twilio', 'Twilio'], ['meta', 'Meta WhatsApp Cloud API (direct)'], ['infobip', 'Infobip'], ['vonage', 'Vonage']] },
      { key: 'SMS_PROVIDER', label: 'SMS provider', type: 'select', options: [['log', 'Off (log only)'], ['twilio', 'Twilio'], ['unifonic', 'Unifonic'], ['infobip', 'Infobip'], ['vonage', 'Vonage'], ['http', 'Local gateway (Omantel, Ooredoo…)']] },
      { key: 'MESSAGING_CHANNELS', label: 'Channels, in order', type: 'select', options: [['whatsapp,sms', 'WhatsApp, then SMS'], ['sms,whatsapp', 'SMS, then WhatsApp'], ['whatsapp', 'WhatsApp only'], ['sms', 'SMS only']] },

      { section: 'Twilio', key: 'TWILIO_ACCOUNT_SID', label: 'Account SID', type: 'text', placeholder: 'AC…', when: [['WHATSAPP_PROVIDER', ['twilio']], ['SMS_PROVIDER', ['twilio']]] },
      { key: 'TWILIO_AUTH_TOKEN', label: 'Auth token', type: 'secret', when: [['WHATSAPP_PROVIDER', ['twilio']], ['SMS_PROVIDER', ['twilio']]] },
      { key: 'TWILIO_SMS_FROM', label: 'SMS sender name', type: 'text', placeholder: 'Rahelah', help: 'Registered alphanumeric sender for Oman.', when: [['SMS_PROVIDER', ['twilio']]] },
      { key: 'TWILIO_MESSAGING_SERVICE_SID', label: 'or Messaging Service SID', type: 'text', placeholder: 'MG…', when: [['SMS_PROVIDER', ['twilio']]] },
      { key: 'TWILIO_WHATSAPP_FROM', label: 'WhatsApp sender number', type: 'text', placeholder: '+968… (sandbox +14155238886)', when: [['WHATSAPP_PROVIDER', ['twilio']]] },
      { key: 'TWILIO_WA_OTP_SID', label: 'Code template SID (English)', type: 'text', placeholder: 'HX…', help: 'Approved authentication template; {{1}} = code.', when: [['WHATSAPP_PROVIDER', ['twilio']]] },
      { key: 'TWILIO_WA_OTP_SID_AR', label: 'Code template SID (Arabic)', type: 'text', placeholder: 'HX…', when: [['WHATSAPP_PROVIDER', ['twilio']]] },
      { key: 'TWILIO_WA_UPDATE_SID', label: 'Update template SID (English)', type: 'text', placeholder: 'HX…', help: 'Approved utility template; {{1}} = reference, {{2}} = message.', when: [['WHATSAPP_PROVIDER', ['twilio']]] },
      { key: 'TWILIO_WA_UPDATE_SID_AR', label: 'Update template SID (Arabic)', type: 'text', placeholder: 'HX…', when: [['WHATSAPP_PROVIDER', ['twilio']]] },

      { section: 'Meta WhatsApp Cloud API', key: 'META_WA_PHONE_NUMBER_ID', label: 'Phone number ID', type: 'text', placeholder: '1234567890…', help: 'From Meta Business > WhatsApp Manager > API setup.', when: [['WHATSAPP_PROVIDER', ['meta']]] },
      { key: 'META_WA_TOKEN', label: 'Permanent access token', type: 'secret', help: 'System-user token with whatsapp_business_messaging.', when: [['WHATSAPP_PROVIDER', ['meta']]] },
      { key: 'META_GRAPH_VERSION', label: 'Graph API version', type: 'text', placeholder: 'v21.0', when: [['WHATSAPP_PROVIDER', ['meta']]] },

      { section: 'Infobip', key: 'INFOBIP_BASE_URL', label: 'Base URL', type: 'text', placeholder: 'xxxxx.api.infobip.com', when: [['WHATSAPP_PROVIDER', ['infobip']], ['SMS_PROVIDER', ['infobip']]] },
      { key: 'INFOBIP_API_KEY', label: 'API key', type: 'secret', when: [['WHATSAPP_PROVIDER', ['infobip']], ['SMS_PROVIDER', ['infobip']]] },
      { key: 'INFOBIP_SMS_FROM', label: 'SMS sender name', type: 'text', placeholder: 'Rahelah', when: [['SMS_PROVIDER', ['infobip']]] },
      { key: 'INFOBIP_WHATSAPP_FROM', label: 'WhatsApp sender number', type: 'text', placeholder: '968…', when: [['WHATSAPP_PROVIDER', ['infobip']]] },

      { section: 'Vonage', key: 'VONAGE_API_KEY', label: 'API key', type: 'text', when: [['WHATSAPP_PROVIDER', ['vonage']], ['SMS_PROVIDER', ['vonage']]] },
      { key: 'VONAGE_API_SECRET', label: 'API secret', type: 'secret', when: [['WHATSAPP_PROVIDER', ['vonage']], ['SMS_PROVIDER', ['vonage']]] },
      { key: 'VONAGE_SMS_FROM', label: 'SMS sender name', type: 'text', placeholder: 'Rahelah', when: [['SMS_PROVIDER', ['vonage']]] },
      { key: 'VONAGE_WHATSAPP_FROM', label: 'WhatsApp sender number', type: 'text', placeholder: '968…', when: [['WHATSAPP_PROVIDER', ['vonage']]] },

      { section: 'WhatsApp templates (Meta, Infobip, Vonage)', key: 'WA_TEMPLATE_OTP', label: 'Code template name (English)', type: 'text', placeholder: 'rahelah_code', help: 'Approved authentication template: {{1}} = code, with a copy-code button.', when: [['WHATSAPP_PROVIDER', ['meta', 'infobip', 'vonage']]] },
      { key: 'WA_TEMPLATE_OTP_AR', label: 'Code template name (Arabic)', type: 'text', when: [['WHATSAPP_PROVIDER', ['meta', 'infobip', 'vonage']]] },
      { key: 'WA_TEMPLATE_UPDATE', label: 'Update template name (English)', type: 'text', placeholder: 'rahelah_update', help: 'Approved utility template: {{1}} = reference, {{2}} = message.', when: [['WHATSAPP_PROVIDER', ['meta', 'infobip', 'vonage']]] },
      { key: 'WA_TEMPLATE_UPDATE_AR', label: 'Update template name (Arabic)', type: 'text', when: [['WHATSAPP_PROVIDER', ['meta', 'infobip', 'vonage']]] },

      { section: 'Unifonic', key: 'UNIFONIC_APP_SID', label: 'App SID', type: 'secret', when: [['SMS_PROVIDER', ['unifonic']]] },
      { key: 'UNIFONIC_SENDER_ID', label: 'Sender ID', type: 'text', placeholder: 'Rahelah', help: 'Must be registered for Oman.', when: [['SMS_PROVIDER', ['unifonic']]] },

      { section: 'Local SMS gateway', key: 'SMSGW_METHOD', label: 'Method', type: 'select', options: [['POST', 'POST'], ['GET', 'GET']], when: [['SMS_PROVIDER', ['http']]] },
      { key: 'SMSGW_URL', label: 'Gateway URL', type: 'text', placeholder: 'https://sms.example.om/send?to={to_digits}&text={text}&from={sender}', help: 'Placeholders: {to} +968…, {to_digits} 968…, {to_local} 8 digits, {text}, {sender}.', when: [['SMS_PROVIDER', ['http']]] },
      { key: 'SMSGW_BODY', label: 'POST body (optional)', type: 'text', placeholder: '{"to":"{to_digits}","message":"{text}","sender":"{sender}"}', help: 'JSON or form text, same placeholders.', when: [['SMS_PROVIDER', ['http']]] },
      { key: 'SMSGW_HEADERS', label: 'Headers (optional)', type: 'secret', placeholder: 'Authorization: Basic …', help: 'One per line, or separate with " | ".', when: [['SMS_PROVIDER', ['http']]] },
      { key: 'SMSGW_SENDER', label: 'Sender name', type: 'text', placeholder: 'Rahelah', when: [['SMS_PROVIDER', ['http']]] },
      { key: 'SMSGW_OK', label: 'Success text (optional)', type: 'text', placeholder: 'e.g. "status":"ok"', help: 'If set, the reply must contain this text to count as sent.', when: [['SMS_PROVIDER', ['http']]] },
    ],
  },
  {
    id: 'signin', title: 'Sign-in codes', ready: true,
    description: 'Demo mode accepts 123456 for every number and sends nothing. Turn it off for real customers.',
    fields: [{ key: 'OTP_DEV_MODE', label: 'Demo codes (123456)', type: 'boolean' }],
  },
  {
    id: 'security', title: 'Security', ready: true,
    description: 'Two-step sign-in for the operations team. With "Required", admins and dispatchers must add an authenticator app (Google or Microsoft Authenticator) at their next sign-in.',
    fields: [{ key: 'STAFF_MFA', label: 'Two-step sign-in for admins and dispatchers', type: 'select', options: [['optional', 'Optional'], ['required', 'Required']] }],
  },
  {
    id: 'payments', title: 'Payments', ready: true,
    description: 'Bank transfer details shown to shippers, and the card payment provider.',
    fields: [
      { key: 'PAYMENT_PROVIDER', label: 'Card payments', type: 'select', options: [['demo', 'Demo (always succeeds)'], ['thawani', 'Thawani']] },
      { key: 'THAWANI_ENV', label: 'Thawani environment', type: 'select', options: [['uat', 'Test (UAT)'], ['production', 'Live']] },
      { key: 'THAWANI_PUBLISHABLE_KEY', label: 'Thawani publishable key', type: 'text' },
      { key: 'THAWANI_SECRET_KEY', label: 'Thawani secret key', type: 'secret' },
      { key: 'BANK_NAME', label: 'Bank', type: 'text', placeholder: 'Bank Muscat' },
      { key: 'BANK_ACCOUNT_NAME', label: 'Account name', type: 'text', placeholder: 'Rahelah LLC' },
      { key: 'BANK_IBAN', label: 'IBAN', type: 'text', placeholder: 'OM…' },
    ],
  },
  {
    id: 'email', title: 'Email and invoices', ready: true,
    description: 'Mail account used to email invoices, and the company details printed on every invoice.',
    fields: [
      { section: 'Mail server (SMTP)', key: 'SMTP_HOST', label: 'SMTP host', type: 'text', placeholder: 'smtp.gmail.com, smtp.office365.com, smtp-relay.brevo.com', help: 'Google Workspace, Microsoft 365, Brevo, Postmark or Amazon SES all work.' },
      { key: 'SMTP_PORT', label: 'Port', type: 'select', options: [['587', '587 (STARTTLS)'], ['465', '465 (SSL)'], ['25', '25']] },
      { key: 'SMTP_USER', label: 'Username', type: 'text', placeholder: 'billing@company.om' },
      { key: 'SMTP_PASS', label: 'Password or app password', type: 'secret' },
      { key: 'MAIL_FROM', label: 'Send as', type: 'text', placeholder: 'Rahelah Billing <billing@company.om>' },
      { key: 'MAIL_BCC', label: 'Copy every invoice email to (optional)', type: 'text', placeholder: 'accounts@company.om' },
      { section: 'Printed on invoices', key: 'COMPANY_LEGAL_NAME', label: 'Legal name', type: 'text', placeholder: 'Rahelah LLC' },
      { key: 'COMPANY_VAT_NO', label: 'VAT number', type: 'text', placeholder: 'OM1100…' },
      { key: 'COMPANY_CR', label: 'CR number', type: 'text' },
      { key: 'COMPANY_ADDRESS', label: 'Address', type: 'text', placeholder: 'Muscat, Sultanate of Oman' },
      { key: 'COMPANY_PHONE', label: 'Phone', type: 'text', placeholder: '+968 …' },
    ],
  },
  {
    id: 'github', title: 'Bug reports to GitHub', ready: true,
    description: 'Bug reports from the apps become GitHub issues (personal data removed) so a coding agent can propose a fix as a pull request for review.',
    fields: [
      { key: 'GITHUB_ISSUES', label: 'Send bug reports to GitHub', type: 'select', options: [['off', 'Off'], ['on', 'On']] },
      { key: 'GITHUB_REPO', label: 'Repository', type: 'text', placeholder: 'kims480/rahela' },
      { key: 'GITHUB_TOKEN', label: 'Fine-grained token (Issues: read and write, this repository only)', type: 'secret', help: 'GitHub > Settings > Developer settings > Fine-grained tokens.' },
      { key: 'GITHUB_LABELS', label: 'Labels', type: 'text', placeholder: 'bug,from-app' },
    ],
  },
  {
    id: 'naql', title: 'Naql transport documents', ready: true,
    description: 'Article 20 bis: every goods transport needs a transport document. Rahelah issues and numbers it at loading; switch this on to also register each document on the Ministry\'s Naql platform once access is granted.',
    fields: [
      { key: 'NAQL_MODE', label: 'Register documents on Naql', type: 'select', options: [['off', 'Off (Rahelah numbers only)'], ['on', 'On']] },
      { key: 'NAQL_API_URL', label: 'Naql API address', type: 'text', placeholder: 'Provided by the Ministry' },
      { key: 'NAQL_API_KEY', label: 'Naql API key', type: 'secret' },
    ],
  },
  {
    id: 'mtcit', title: 'MTCIT compliance', ready: true,
    description: 'Ministerial Decision 114/2021. Choose how expired or missing carrier licences, contracts, vehicle operating cards and driver training are handled when quoting and assigning.',
    fields: [
      { key: 'MTCIT_ENFORCEMENT', label: 'Missing or unreviewed provider records', type: 'select', help: 'Expired licences, cards, registrations and insurance always block that truck, driver or carrier, unless this is Off.', options: [['warn', 'Warn only (show on MTCIT > Policies)'], ['block', 'Block quotes and assignments'], ['off', 'Off (no checks at all)']] },
      { key: 'MTCIT_DOC_FEE', label: 'Government fee per transport document (OMR)', type: 'text', placeholder: '1.000' },
      { key: 'HOSTING_IN_OMAN', label: 'Production data hosted in Oman', type: 'select', options: [['no', 'No'], ['yes', 'Yes, approved Oman data centre']] },
    ],
  },
  {
    id: 'economics', title: 'Unit economics', ready: true,
    description: 'Costs used for the margin per job in Finance. These are planning assumptions until the gateway and messaging contracts are signed.',
    fields: [
      { key: 'GATEWAY_FEE_PERCENT', label: 'Payment gateway fee (% of amount paid)', type: 'text', placeholder: '2.5' },
      { key: 'GATEWAY_FEE_FIXED', label: 'Payment gateway fixed fee per payment (OMR)', type: 'text', placeholder: '0.100' },
      { key: 'COST_SMS', label: 'Cost per SMS (OMR)', type: 'text', placeholder: '0.015' },
      { key: 'COST_WHATSAPP', label: 'Cost per WhatsApp message (OMR)', type: 'text', placeholder: '0.010' },
      { key: 'COST_PER_INCIDENT', label: 'Handling cost per incident (OMR)', type: 'text', placeholder: '2.000', help: 'Staff time on calls, photos and follow-up.' },
      { key: 'OPS_COST_PER_JOB', label: 'Operations and support cost per job (OMR)', type: 'text', placeholder: '5.000', help: 'Dispatcher time, calls and tools for an ordinary job.' },
    ],
  },
  {
    id: 'social', title: 'Social media', ready: true,
    description: 'Accounts the Social media section posts to. Demo mode runs the whole flow without posting anything. Only our own posts go to these networks, never customer data.',
    fields: [
      { key: 'SOCIAL_MODE', label: 'Mode', type: 'select', options: [['demo', 'Demo (nothing is posted)'], ['live', 'Live (post to the connected accounts)']] },
      { key: 'SITE_URL', label: 'Public site address', type: 'text', placeholder: 'https://rahela.dandywaves.com', help: 'Used for tracked links and for the picture and video addresses the networks download.' },
      { section: 'Facebook and Instagram (one Meta app)', key: 'META_PAGE_ID', label: 'Facebook Page ID', type: 'text', placeholder: '1234567890', help: 'Meta Business Suite > Page settings. The Page must be linked to the Instagram professional account.' },
      { key: 'META_PAGE_TOKEN', label: 'Page access token', type: 'secret', help: 'Long-lived Page token with pages_manage_posts, pages_read_engagement, instagram_content_publish, instagram_manage_insights.' },
      { key: 'IG_USER_ID', label: 'Instagram account ID', type: 'text', placeholder: '1784…', help: 'The Instagram professional account ID linked to the Page.' },
      { key: 'SOCIAL_GRAPH_VERSION', label: 'Graph API version', type: 'text', placeholder: 'v26.0' },
      { section: 'TikTok (Content Posting API)', key: 'TIKTOK_CLIENT_KEY', label: 'Client key', type: 'text', help: 'From the TikTok developer app approved for Direct Post (video.publish). Verify the site address for PULL_FROM_URL.' },
      { key: 'TIKTOK_CLIENT_SECRET', label: 'Client secret', type: 'secret' },
      { key: 'TIKTOK_REFRESH_TOKEN', label: 'Refresh token', type: 'secret', help: 'From signing in the business account once. Kept up to date automatically.' },
      { key: 'TIKTOK_PRIVACY', label: 'Who can see posts', type: 'select', options: [['PUBLIC_TO_EVERYONE', 'Everyone'], ['FOLLOWER_OF_CREATOR', 'Followers'], ['SELF_ONLY', 'Only the account (for testing)']] },
      { section: 'Snapchat (Public Profile API)', key: 'SNAP_PROFILE_ID', label: 'Public profile ID', type: 'text' },
      { key: 'SNAP_CLIENT_ID', label: 'Client ID', type: 'text' },
      { key: 'SNAP_CLIENT_SECRET', label: 'Client secret', type: 'secret' },
      { key: 'SNAP_REFRESH_TOKEN', label: 'Refresh token', type: 'secret', help: 'Kept up to date automatically.' },
      { key: 'SNAP_POST_AS', label: 'Post as', type: 'select', options: [['story', 'Public story'], ['saved', 'Saved story'], ['spotlight', 'Spotlight (videos)']] },
      { section: 'WhatsApp marketing', key: 'WA_MARKETING_TEMPLATE', label: 'Default marketing template', type: 'text', placeholder: 'rahelah_offer', help: 'Approved MARKETING template (Twilio: Content SID HX…). Sent with the WhatsApp provider above, only to opted-in shippers. Meta bills each message.' },
      { key: 'WA_CHANNEL_URL', label: 'WhatsApp Channel link', type: 'text', placeholder: 'https://whatsapp.com/channel/…', help: 'Channels have no posting API: the composer copies the text for you to paste there.' },
    ],
  },
  {
    id: 'push', title: 'Push notifications', ready: false,
    description: 'Firebase Cloud Messaging for app notifications. Saved now, used once push is switched on in the app.',
    fields: [
      { key: 'FCM_PROJECT_ID', label: 'Firebase project ID', type: 'text' },
      { key: 'FCM_SERVICE_ACCOUNT', label: 'Service account JSON', type: 'secret' },
    ],
  },
];

export const FIELDS = new Map(GROUPS.flatMap((g) => g.fields.map((f) => [f.key, f] as const)));
const DEFAULTS: Record<string, string> = {
  MESSAGING_CHANNELS: 'whatsapp,sms', SMSGW_METHOD: 'POST', SMTP_PORT: '587', COMPANY_LEGAL_NAME: 'Rahelah', COMPANY_ADDRESS: 'Muscat, Sultanate of Oman', GITHUB_ISSUES: 'off', NAQL_MODE: 'off', MTCIT_ENFORCEMENT: 'warn', MTCIT_DOC_FEE: '1.000', HOSTING_IN_OMAN: 'no', GITHUB_REPO: 'kims480/rahela', GITHUB_LABELS: 'bug,from-app', META_GRAPH_VERSION: 'v21.0', OTP_DEV_MODE: 'false', PAYMENT_PROVIDER: 'demo', THAWANI_ENV: 'uat', SOCIAL_MODE: 'demo', SITE_URL: 'https://rahela.dandywaves.com', SOCIAL_GRAPH_VERSION: 'v26.0', TIKTOK_PRIVACY: 'PUBLIC_TO_EVERYONE', SNAP_POST_AS: 'story', STAFF_MFA: 'optional', GATEWAY_FEE_PERCENT: '2.5', GATEWAY_FEE_FIXED: '0.100', COST_SMS: '0.015', COST_WHATSAPP: '0.010', COST_PER_INCIDENT: '2.000', OPS_COST_PER_JOB: '5.000',
};

@Injectable()
export class SettingsService {
  private cache: Map<string, { value: string; secret: boolean; updatedAt: Date }> | null = null;
  private loadedAt = 0;
  private key = createHash('sha256').update(process.env.SETTINGS_KEY ?? process.env.JWT_SECRET ?? 'dev-secret').digest();

  constructor(private prisma: PrismaService, private shared: CacheService) {
    // Another API copy saved settings: reload on next read.
    shared.on('settings', () => { this.cache = null; });
  }

  /** Encrypt / decrypt other secrets at rest with the same key (e.g. authenticator secrets). */
  seal(plain: string) { return this.encrypt(plain); }
  unseal(stored: string) { return this.decrypt(stored); }

  private encrypt(plain: string) {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.key, iv);
    const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return `v1:${iv.toString('base64')}:${c.getAuthTag().toString('base64')}:${enc.toString('base64')}`;
  }
  private decrypt(stored: string) {
    const [, iv, tag, enc] = stored.split(':');
    const d = createDecipheriv('aes-256-gcm', this.key, Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
  }

  private async rows() {
    if (!this.cache || Date.now() - this.loadedAt > 15_000) {
      const rows = await this.prisma.setting.findMany();
      this.cache = new Map(rows.map((r) => {
        let value = r.value;
        if (r.secret) { try { value = this.decrypt(r.value); } catch { value = ''; } }
        return [r.key, { value, secret: r.secret, updatedAt: r.updatedAt }];
      }));
      this.loadedAt = Date.now();
    }
    return this.cache;
  }

  /** Effective value: database, then environment, then built-in default. */
  async get(key: string): Promise<string | undefined> {
    const row = (await this.rows()).get(key);
    if (row && row.value !== '') return row.value;
    const env = process.env[key];
    if (env !== undefined && env !== '') return env;
    if (key === 'WHATSAPP_PROVIDER' || key === 'SMS_PROVIDER') {
      // Older single-provider setting (before per-channel providers).
      const legacy = await this.get('MESSAGING_PROVIDER');
      return legacy && legacy !== 'log' ? legacy : 'log';
    }
    return DEFAULTS[key];
  }

  /** All effective values, for building a provider config in one go. */
  async snapshot(keys: string[]) {
    const out: Record<string, string | undefined> = {};
    for (const k of keys) out[k] = await this.get(k);
    return out;
  }

  /** What the admin page shows: no secret values, only whether set and a short hint. */
  async view() {
    const rows = await this.rows();
    return GROUPS.map((g) => ({
      ...g,
      fields: g.fields.map((f) => {
        const row = rows.get(f.key);
        const fromDb = !!row && row.value !== '';
        const envVal = process.env[f.key];
        const value = fromDb ? row!.value : envVal || DEFAULTS[f.key] || '';
        const source = fromDb ? 'saved' : envVal ? 'server' : DEFAULTS[f.key] ? 'default' : 'unset';
        if (f.type === 'secret') return { ...f, value: '', isSet: !!value, hint: value ? `•••• ${value.slice(-4)}` : '', source, updatedAt: row?.updatedAt };
        return { ...f, value, isSet: !!value, source, updatedAt: row?.updatedAt };
      }),
    }));
  }

  /**
   * Save values. `null` clears the saved value (falls back to the server setting).
   * For secrets an empty string means "leave unchanged". Returns the keys changed.
   */
  async save(values: Record<string, string | boolean | null>, actorId: string) {
    const changed: string[] = [];
    for (const [key, raw] of Object.entries(values)) {
      const f = FIELDS.get(key);
      if (!f) continue;
      if (raw === null) {
        await this.prisma.setting.deleteMany({ where: { key } });
        changed.push(key);
        continue;
      }
      let v = typeof raw === 'boolean' ? String(raw) : String(raw).trim();
      if (f.type === 'secret' && v === '') continue;
      if (f.type === 'select' && !f.options!.some(([o]) => o === v)) continue;
      if (f.type === 'boolean') v = v === 'true' ? 'true' : 'false';
      const secret = f.type === 'secret';
      const stored = secret ? this.encrypt(v) : v;
      await this.prisma.setting.upsert({ where: { key }, create: { key, value: stored, secret, updatedById: actorId }, update: { value: stored, secret, updatedById: actorId } });
      changed.push(key);
    }
    this.cache = null;
    if (changed.length) await this.shared.publish('settings');
    return changed;
  }
}
