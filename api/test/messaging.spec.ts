import { LogProvider, MessagingService, TwilioProvider, UnifonicProvider } from '../src/notifications/messaging';

/** SMS / WhatsApp providers, with fetch mocked (no network). */
describe('messaging', () => {
  const saved = { ...process.env };
  let calls: { url: string; body: URLSearchParams; headers: any }[];
  let fail: Set<string>;

  beforeEach(() => {
    calls = [];
    fail = new Set();
    for (const k of Object.keys(process.env)) if (/^(TWILIO|UNIFONIC|OTP_CHANNELS|NOTIFY_CHANNELS|PUBLIC_URL)/.test(k)) delete process.env[k];
    (global as any).fetch = jest.fn(async (url: string, init: any) => {
      const body = new URLSearchParams(init.body);
      calls.push({ url, body, headers: init.headers });
      const ch = (body.get('To') ?? '').startsWith('whatsapp:') ? 'whatsapp' : 'sms';
      if (fail.has(ch)) return { ok: false, status: 400, text: async () => JSON.stringify({ message: `${ch} down` }) };
      return { ok: true, status: 201, text: async () => JSON.stringify({ sid: 'SM1', success: true, data: { MessageID: 7 } }) };
    });
  });
  afterAll(() => { process.env = saved; });

  const twilio = () => {
    Object.assign(process.env, {
      TWILIO_ACCOUNT_SID: 'AC123', TWILIO_AUTH_TOKEN: 'tok', TWILIO_SMS_FROM: 'Rahelah', TWILIO_WHATSAPP_FROM: '+96871234567',
    });
    return new MessagingService(new TwilioProvider());
  };

  it('sends the OTP by WhatsApp template first', async () => {
    process.env.TWILIO_WA_OTP_TEMPLATE = 'HXotp';
    const r = await twilio().sendOtp('+96891234567', '482913', 'ar');
    expect(r).toEqual({ channel: 'whatsapp', id: 'SM1' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json');
    expect(calls[0].headers.Authorization).toBe(`Basic ${Buffer.from('AC123:tok').toString('base64')}`);
    expect(calls[0].body.get('From')).toBe('whatsapp:+96871234567');
    expect(calls[0].body.get('To')).toBe('whatsapp:+96891234567');
    expect(calls[0].body.get('ContentSid')).toBe('HXotp');
    expect(JSON.parse(calls[0].body.get('ContentVariables')!)).toEqual({ 1: '482913' });
  });

  it('falls back to SMS when WhatsApp fails', async () => {
    fail.add('whatsapp');
    const r = await twilio().sendOtp('+96891234567', '111222');
    expect(r.channel).toBe('sms');
    expect(calls[1].body.get('From')).toBe('Rahelah');
    expect(calls[1].body.get('To')).toBe('+96891234567');
    expect(calls[1].body.get('Body')).toContain('111222');
  });

  it('throws when every channel fails, so sign-in can report it', async () => {
    fail.add('whatsapp'); fail.add('sms');
    await expect(twilio().sendOtp('+96891234567', '1')).rejects.toThrow(/whatsapp: HTTP 400.*sms: HTTP 400/);
  });

  it('honours OTP_CHANNELS=sms', async () => {
    process.env.OTP_CHANNELS = 'sms';
    await twilio().sendOtp('+96891234567', '1');
    expect(calls.map((c) => c.body.get('To'))).toEqual(['+96891234567']);
  });

  it('shipment updates never throw and can be switched off', async () => {
    fail.add('whatsapp'); fail.add('sms');
    await expect(twilio().notify('+96891234567', 'Delivered', 'RH-1')).resolves.toBeUndefined();
    calls = [];
    process.env.NOTIFY_CHANNELS = 'none';
    await twilio().notify('+96891234567', 'Delivered', 'RH-1');
    expect(calls).toHaveLength(0);
  });

  it('adds the public link to updates', async () => {
    process.env.PUBLIC_URL = 'https://rahela.dandywaves.com/';
    process.env.NOTIFY_CHANNELS = 'sms';
    await twilio().notify('+96891234567', 'Delivered', 'RH-1 delivered.', '/shipments/abc');
    expect(calls[0].body.get('Body')).toBe('Rahelah: Delivered. RH-1 delivered. https://rahela.dandywaves.com/shipments/abc');
  });

  it('Unifonic sends SMS only', async () => {
    Object.assign(process.env, { UNIFONIC_APP_SID: 'app', UNIFONIC_SENDER_ID: 'Rahelah' });
    const r = await new MessagingService(new UnifonicProvider()).sendOtp('+96891234567', '9');
    expect(r).toEqual({ channel: 'sms', id: '7' });
    expect(calls[0].url).toBe('https://el.cloud.unifonic.com/rest/SMS/messages');
    expect(calls[0].body.get('Recipient')).toBe('96891234567');
    expect(calls[0].body.get('AppSid')).toBe('app');
  });

  it('log provider sends nothing over the network', async () => {
    await new MessagingService(new LogProvider()).sendOtp('+96891234567', '9');
    expect(calls).toHaveLength(0);
  });
});
