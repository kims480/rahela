import { TwilioProvider } from '../src/notifications/messaging.service';

const env = {
  TWILIO_ACCOUNT_SID: 'AC123', TWILIO_AUTH_TOKEN: 'tok', TWILIO_SMS_FROM: 'Rahelah',
  TWILIO_WHATSAPP_FROM: '+14155238886', TWILIO_WA_OTP_SID: 'HXotp', TWILIO_WA_OTP_SID_AR: 'HXotpar',
} as NodeJS.ProcessEnv;

function fakeFetch(status = 201, body: object = { sid: 'SM1' }) {
  const calls: { url: string; form: URLSearchParams; auth: string }[] = [];
  const fn = (async (url: string, init: any) => {
    calls.push({ url, form: new URLSearchParams(init.body), auth: init.headers.Authorization });
    return { ok: status < 300, status, json: async () => body } as Response;
  }) as unknown as typeof fetch;
  return { fn, calls };
}

describe('TwilioProvider', () => {
  const otp = { phone: '+96891234567', kind: 'otp' as const, text: 'Your Rahelah code is 482913.', vars: { '1': '482913' } };

  it('sends WhatsApp codes with the approved template, Arabic when the user reads Arabic', async () => {
    const f = fakeFetch();
    const p = new TwilioProvider(env, f.fn);
    expect(await p.send('whatsapp', { ...otp, lang: 'ar' })).toEqual({ ok: true, id: 'SM1' });
    const c = f.calls[0];
    expect(c.url).toBe('https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json');
    expect(c.auth).toBe(`Basic ${Buffer.from('AC123:tok').toString('base64')}`);
    expect(c.form.get('To')).toBe('whatsapp:+96891234567');
    expect(c.form.get('From')).toBe('whatsapp:+14155238886');
    expect(c.form.get('ContentSid')).toBe('HXotpar');
    expect(JSON.parse(c.form.get('ContentVariables')!)).toEqual({ '1': '482913' });
    expect(c.form.get('Body')).toBeNull();
  });

  it('sends SMS as plain text from the sender name', async () => {
    const f = fakeFetch();
    await new TwilioProvider(env, f.fn).send('sms', otp);
    expect(f.calls[0].form.get('To')).toBe('+96891234567');
    expect(f.calls[0].form.get('From')).toBe('Rahelah');
    expect(f.calls[0].form.get('Body')).toBe(otp.text);
  });

  it('falls back to free text on WhatsApp when no template is set (sandbox)', async () => {
    const f = fakeFetch();
    await new TwilioProvider({ ...env, TWILIO_WA_OTP_SID: '', TWILIO_WA_OTP_SID_AR: '' }, f.fn).send('whatsapp', otp);
    expect(f.calls[0].form.get('Body')).toBe(otp.text);
    expect(f.calls[0].form.get('ContentSid')).toBeNull();
  });

  it('reports provider errors and missing configuration', async () => {
    const f = fakeFetch(400, { code: 21211, message: 'Invalid To' });
    expect(await new TwilioProvider(env, f.fn).send('sms', otp)).toEqual({ ok: false, error: '400 21211 Invalid To' });
    expect(new TwilioProvider({} as NodeJS.ProcessEnv, f.fn).supports('sms')).toBe(false);
    expect(new TwilioProvider({ ...env, TWILIO_WHATSAPP_FROM: '' }, f.fn).supports('whatsapp')).toBe(false);
  });
});
