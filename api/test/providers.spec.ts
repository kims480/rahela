import { HttpSmsProvider, InfobipProvider, MetaWhatsAppProvider, UnifonicProvider, VonageProvider } from '../src/notifications/providers';
import { channelProviders } from '../src/notifications/messaging.service';

type Call = { url: string; init: any; json?: any; form?: URLSearchParams };
function fake(status: number, reply: any, asText = false) {
  const calls: Call[] = [];
  const fn = (async (url: string, init: any) => {
    const c: Call = { url, init };
    if (typeof init.body === 'string') {
      try { c.json = JSON.parse(init.body); } catch { c.form = new URLSearchParams(init.body); }
    }
    calls.push(c);
    return { ok: status < 300, status, json: async () => reply, text: async () => (asText ? reply : JSON.stringify(reply)) } as Response;
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const otp = { phone: '+96891234567', kind: 'otp' as const, text: 'Your Rahelah code is 482913.', vars: { '1': '482913' } };
const upd = { phone: '+96891234567', kind: 'update' as const, text: 'Rahelah RHL-1: On the way', vars: { '1': 'RHL-1', '2': 'On the way' }, lang: 'ar' };
const TPL = { WA_TEMPLATE_OTP: 'rahelah_code', WA_TEMPLATE_UPDATE: 'rahelah_update', WA_TEMPLATE_UPDATE_AR: 'rahelah_update_ar' };

describe('per-channel provider choice', () => {
  it('falls back to the older single provider setting', () => {
    expect(channelProviders({ MESSAGING_PROVIDER: 'twilio' })).toEqual({ whatsapp: 'twilio', sms: 'twilio' });
    expect(channelProviders({ MESSAGING_PROVIDER: 'twilio', SMS_PROVIDER: 'unifonic', WHATSAPP_PROVIDER: 'meta' })).toEqual({ whatsapp: 'meta', sms: 'unifonic' });
    expect(channelProviders({})).toEqual({ whatsapp: 'log', sms: 'log' });
  });
});

describe('MetaWhatsAppProvider', () => {
  const cfg = { META_WA_PHONE_NUMBER_ID: '111', META_WA_TOKEN: 'EAAtok', ...TPL };
  it('sends an authentication template with the copy-code button', async () => {
    const f = fake(200, { messages: [{ id: 'wamid.1' }] });
    expect(await new MetaWhatsAppProvider(cfg, f.fn).send('whatsapp', otp)).toEqual({ ok: true, id: 'wamid.1' });
    const c = f.calls[0];
    expect(c.url).toBe('https://graph.facebook.com/v21.0/111/messages');
    expect(c.init.headers.Authorization).toBe('Bearer EAAtok');
    expect(c.json).toMatchObject({ messaging_product: 'whatsapp', to: '96891234567', type: 'template', template: { name: 'rahelah_code', language: { code: 'en' } } });
    expect(c.json.template.components).toEqual([
      { type: 'body', parameters: [{ type: 'text', text: '482913' }] },
      { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: '482913' }] },
    ]);
  });
  it('uses the Arabic update template and reports Graph errors', async () => {
    const f = fake(400, { error: { message: 'Template not found' } });
    expect(await new MetaWhatsAppProvider(cfg, f.fn).send('whatsapp', upd)).toEqual({ ok: false, error: '400 Template not found' });
    expect(f.calls[0].json.template).toMatchObject({ name: 'rahelah_update_ar', language: { code: 'ar' } });
    expect(new MetaWhatsAppProvider(cfg).supports('sms')).toBe(false);
  });
});

describe('UnifonicProvider', () => {
  const cfg = { UNIFONIC_APP_SID: 'app1', UNIFONIC_SENDER_ID: 'Rahelah' };
  it('sends SMS with AppSid and digits-only recipient', async () => {
    const f = fake(200, { success: true, data: { MessageID: 9001 } });
    expect(await new UnifonicProvider(cfg, f.fn).send('sms', otp)).toEqual({ ok: true, id: '9001' });
    expect(f.calls[0].url).toBe('https://el.cloud.unifonic.com/rest/SMS/messages');
    expect(Object.fromEntries(f.calls[0].form!)).toEqual({ AppSid: 'app1', SenderID: 'Rahelah', Recipient: '96891234567', Body: otp.text });
  });
  it('treats success=false as an error even with HTTP 200', async () => {
    const f = fake(200, { success: false, message: 'Invalid sender' });
    expect(await new UnifonicProvider(cfg, f.fn).send('sms', otp)).toEqual({ ok: false, error: '200 Invalid sender' });
    expect(new UnifonicProvider(cfg).supports('whatsapp')).toBe(false);
  });
});

describe('InfobipProvider', () => {
  const cfg = { INFOBIP_BASE_URL: 'https://abc.api.infobip.com/', INFOBIP_API_KEY: 'k1', INFOBIP_SMS_FROM: 'Rahelah', INFOBIP_WHATSAPP_FROM: '+96871000000', ...TPL };
  it('sends SMS', async () => {
    const f = fake(200, { messages: [{ messageId: 'm1', status: { groupName: 'PENDING' } }] });
    expect(await new InfobipProvider(cfg, f.fn).send('sms', otp)).toEqual({ ok: true, id: 'm1' });
    expect(f.calls[0].url).toBe('https://abc.api.infobip.com/sms/2/text/advanced');
    expect(f.calls[0].init.headers.Authorization).toBe('App k1');
    expect(f.calls[0].json.messages[0]).toEqual({ destinations: [{ to: '96891234567' }], from: 'Rahelah', text: otp.text });
  });
  it('sends a WhatsApp template with placeholders and the code button', async () => {
    const f = fake(200, { messages: [{ messageId: 'w1', status: { groupName: 'PENDING' } }] });
    await new InfobipProvider(cfg, f.fn).send('whatsapp', otp);
    expect(f.calls[0].url).toBe('https://abc.api.infobip.com/whatsapp/1/message/template');
    expect(f.calls[0].json.messages[0]).toEqual({ from: '96871000000', to: '96891234567',
      content: { templateName: 'rahelah_code', language: 'en', templateData: { body: { placeholders: ['482913'] }, buttons: [{ type: 'URL', parameter: '482913' }] } } });
  });
  it('reports rejected messages', async () => {
    const f = fake(200, { messages: [{ messageId: 'm2', status: { groupName: 'REJECTED', description: 'Not enough credits' } }] });
    expect(await new InfobipProvider(cfg, f.fn).send('sms', otp)).toEqual({ ok: false, error: '200 Not enough credits' });
  });
});

describe('VonageProvider', () => {
  const cfg = { VONAGE_API_KEY: 'key', VONAGE_API_SECRET: 'sec', VONAGE_SMS_FROM: 'Rahelah', VONAGE_WHATSAPP_FROM: '96871000000', ...TPL };
  it('sends Arabic SMS as unicode', async () => {
    const f = fake(200, { messages: [{ status: '0', 'message-id': 'v1' }] });
    const ar = { ...otp, text: 'رمز التحقق في راحلة: 482913' };
    expect(await new VonageProvider(cfg, f.fn).send('sms', ar)).toEqual({ ok: true, id: 'v1' });
    expect(f.calls[0].url).toBe('https://rest.nexmo.com/sms/json');
    expect(f.calls[0].form!.get('type')).toBe('unicode');
    expect(f.calls[0].form!.get('to')).toBe('96891234567');
  });
  it('sends WhatsApp templates through the Messages API', async () => {
    const f = fake(202, { message_uuid: 'u1' });
    expect(await new VonageProvider(cfg, f.fn).send('whatsapp', upd)).toEqual({ ok: true, id: 'u1' });
    expect(f.calls[0].url).toBe('https://api.nexmo.com/v1/messages');
    expect(f.calls[0].json).toMatchObject({ channel: 'whatsapp', message_type: 'custom', to: '96891234567', from: '96871000000',
      custom: { type: 'template', template: { name: 'rahelah_update_ar', language: { policy: 'deterministic', code: 'ar' } } } });
  });
  it('reports SMS errors', async () => {
    const f = fake(200, { messages: [{ status: '4', 'error-text': 'Bad credentials' }] });
    expect(await new VonageProvider(cfg, f.fn).send('sms', otp)).toEqual({ ok: false, error: '200 Bad credentials' });
  });
});

describe('HttpSmsProvider (local gateway)', () => {
  it('fills URL placeholders, URL-encoded, for GET gateways', async () => {
    const f = fake(200, 'OK:12345', true);
    const p = new HttpSmsProvider({ SMSGW_METHOD: 'GET', SMSGW_URL: 'https://gw.example.om/send?u=x&to={to_local}&msg={text}&from={sender}', SMSGW_SENDER: 'Rahelah', SMSGW_OK: 'OK' }, f.fn);
    expect(await p.send('sms', otp)).toEqual({ ok: true, id: 'OK:12345' });
    expect(f.calls[0].url).toBe(`https://gw.example.om/send?u=x&to=91234567&msg=${encodeURIComponent(otp.text)}&from=Rahelah`);
    expect(f.calls[0].init.method).toBe('GET');
  });
  it('fills a JSON body safely and sends headers', async () => {
    const f = fake(200, { status: 'ok' });
    const p = new HttpSmsProvider({ SMSGW_URL: 'https://gw.example.om/api', SMSGW_BODY: '{"to":"{to_digits}","text":"{text}"}', SMSGW_HEADERS: 'Authorization: Basic abc | X-Client: rahelah' }, f.fn);
    await p.send('sms', { ...otp, text: 'He said "hi"' });
    expect(f.calls[0].json).toEqual({ to: '96891234567', text: 'He said "hi"' });
    expect(f.calls[0].init.headers).toEqual({ Authorization: 'Basic abc', 'X-Client': 'rahelah', 'Content-Type': 'application/json' });
  });
  it('fails when the success text is missing', async () => {
    const f = fake(200, 'ERR: no balance', true);
    expect(await new HttpSmsProvider({ SMSGW_URL: 'https://gw', SMSGW_OK: 'OK' }, f.fn).send('sms', otp)).toEqual({ ok: false, error: '200 ERR: no balance' });
  });
});
