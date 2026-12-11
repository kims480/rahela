'use client';
import { useLang } from '../lib/i18n';

export type Consignment = {
  consigneeName: string; consigneePhone: string; expectedDeliveryAt: string; cargoDescription: string; cargoMarks: string;
  packages: string; packageType: string; declaredValue: string; hazardous: boolean; unNumber: string; hazardClass: string; payer: string; authorityNotes: string;
};
export const emptyConsignment = (): Consignment => ({ consigneeName: '', consigneePhone: '', expectedDeliveryAt: '', cargoDescription: '', cargoMarks: '',
  packages: '', packageType: '', declaredValue: '', hazardous: false, unNumber: '', hazardClass: '', payer: 'SENDER', authorityNotes: '' });
export const fromShipment = (s: any): Consignment => ({ ...emptyConsignment(), ...Object.fromEntries(Object.keys(emptyConsignment()).map((k) => [k, s?.[k] ?? (emptyConsignment() as any)[k]])),
  packages: s?.packages ? String(s.packages) : '', declaredValue: s?.declaredValue != null ? String(Number(s.declaredValue)) : '',
  expectedDeliveryAt: s?.expectedDeliveryAt ? toLocal(s.expectedDeliveryAt) : '' });
const toLocal = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

/** API body from the form (only filled values). */
export function consignmentBody(c: Consignment) {
  const b: Record<string, unknown> = { hazardous: c.hazardous, payer: c.payer };
  for (const k of ['consigneeName', 'cargoDescription', 'cargoMarks', 'packageType', 'authorityNotes'] as const) if (c[k].trim()) b[k] = c[k].trim();
  if (c.consigneePhone.trim()) b.consigneePhone = c.consigneePhone.trim().startsWith('+') ? c.consigneePhone.replace(/\s/g, '') : `+968${c.consigneePhone.replace(/\D/g, '')}`;
  if (c.packages) b.packages = Number(c.packages);
  if (c.declaredValue) b.declaredValue = Number(c.declaredValue);
  if (c.expectedDeliveryAt) b.expectedDeliveryAt = new Date(c.expectedDeliveryAt).toISOString();
  if (c.hazardous) { b.unNumber = c.unNumber.trim(); b.hazardClass = c.hazardClass.trim(); }
  return b;
}

const UNITS = ['pallets', 'bundles', 'cartons', 'bags', 'pieces', 'vehicles', 'drums', 'loose load'];

/** Transport document details (Article 20 bis). Required ones are marked; all must be complete before loading. */
export default function ConsignmentFields({ c, set }: { c: Consignment; set: (c: Consignment) => void }) {
  const { t } = useLang();
  const on = (k: keyof Consignment) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => set({ ...c, [k]: e.target.value });
  return (
    <fieldset className="consign">
      <legend>{t('Transport document details')} <span className="sub">· {t('required by the Ministry of Transport (Article 20 bis)')}</span></legend>
      <div className="grid2">
        <div className="field"><label className="lbl" htmlFor="cg-n">{t('Recipient name')} *</label><input id="cg-n" value={c.consigneeName} onChange={on('consigneeName')} required placeholder={t('Company or person receiving the goods')} /></div>
        <div className="field"><label className="lbl" htmlFor="cg-p">{t('Recipient mobile')}</label><input id="cg-p" value={c.consigneePhone} onChange={on('consigneePhone')} inputMode="tel" dir="ltr" /></div>
        <div className="field" style={{ gridColumn: '1 / -1' }}><label className="lbl" htmlFor="cg-d">{t('What is the cargo? (general nature)')} *</label><input id="cg-d" value={c.cargoDescription} onChange={on('cargoDescription')} required placeholder={t('e.g. rebar bundles 12 m, cement bags on pallets')} /></div>
        <div className="field"><label className="lbl" htmlFor="cg-q">{t('Quantity')} *</label>
          <div style={{ display: 'flex', gap: 8 }}><input id="cg-q" type="number" min={1} value={c.packages} onChange={on('packages')} required style={{ flex: '0 1 120px' }} />
            <select aria-label={t('Unit')} value={c.packageType} onChange={on('packageType')}><option value="">{t('Unit')}</option>{UNITS.map((u) => <option key={u} value={u}>{t(u)}</option>)}</select></div></div>
        <div className="field"><label className="lbl" htmlFor="cg-v">{t('Declared value (OMR)')} *</label><input id="cg-v" type="number" min={0} step="0.001" value={c.declaredValue} onChange={on('declaredValue')} required /></div>
        <div className="field"><label className="lbl" htmlFor="cg-m">{t('Identification marks')}</label><input id="cg-m" value={c.cargoMarks} onChange={on('cargoMarks')} placeholder={t('Labels, serial numbers, colour marks')} /></div>
        <div className="field"><label className="lbl" htmlFor="cg-e">{t('Expected delivery')}</label><input id="cg-e" type="datetime-local" value={c.expectedDeliveryAt} onChange={on('expectedDeliveryAt')} /></div>
        <div className="field"><span className="lbl">{t('Transport charges paid by')}</span>
          <div className="seg" style={{ gridTemplateColumns: '1fr 1fr' }}>{['SENDER', 'RECIPIENT'].map((p) => <button type="button" key={p} className={c.payer === p ? 'on' : ''} onClick={() => set({ ...c, payer: p })}>{t(p === 'SENDER' ? 'Sender' : 'Recipient')}</button>)}</div></div>
        <div className="field"><span className="lbl">{t('Hazardous goods')}</span>
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', height: 40 }}><input type="checkbox" checked={c.hazardous} onChange={(e) => set({ ...c, hazardous: e.target.checked })} />{t('This load contains hazardous goods')}</label></div>
        {c.hazardous && <>
          <div className="field"><label className="lbl" htmlFor="cg-un">{t('UN number')} *</label><input id="cg-un" value={c.unNumber} onChange={on('unNumber')} required placeholder="UN1203" dir="ltr" pattern="(UN|un)?[0-9]{4}" /></div>
          <div className="field"><label className="lbl" htmlFor="cg-hc">{t('Hazard class')} *</label><input id="cg-hc" value={c.hazardClass} onChange={on('hazardClass')} required placeholder="3" dir="ltr" /></div>
        </>}
        <div className="field" style={{ gridColumn: '1 / -1' }}><label className="lbl" htmlFor="cg-a">{t('Information required by authorities (optional)')}</label><textarea id="cg-a" rows={2} value={c.authorityNotes} onChange={on('authorityNotes')} style={{ height: 'auto', padding: 12 }} /></div>
      </div>
    </fieldset>
  );
}
