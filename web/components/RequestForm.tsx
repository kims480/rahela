'use client';
import { useState } from 'react';
import ConsignmentFields, { Consignment, consignmentBody, emptyConsignment } from './ConsignmentFields';
import { CARGO, CITIES, SERVICE, TRUCK, TRUCK_MAX_T, api, upload } from '../lib/api';
import { tr, useLang } from '../lib/i18n';

const tomorrow7 = () => { const d = new Date(Date.now() + 86_400_000); d.setHours(7, 0, 0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };

/** Freight request form. Shippers post to /shipments; dispatchers post to /ops/shipments with a shipperId. */
export default function RequestForm({ shippers, onCreated }: { shippers?: any[]; onCreated: (s: any) => void }) {
  const [f, setF] = useState({ shipperId: shippers?.[0]?.id ?? '', pickupCity: 'Barka', pickupAddress: '', dropCity: 'Sohar', dropAddress: '', cargoType: 'STEEL',
    truckType: 'DYNA', weightT: '5', pickupAt: tomorrow7(), cargoNotes: '', contactName: '', contactPhone: '' });
  const { t } = useLang();
  const [photos, setPhotos] = useState<string[]>([]);
  const [cg, setCg] = useState<Consignment>(emptyConsignment());
  const [busy, setBusy] = useState(false);
  const [promo, setPromo] = useState(() => (typeof window === 'undefined' ? '' : localStorage.getItem('rh_promo') ?? ''));
  const [promoOk, setPromoOk] = useState<{ ok: boolean; reason?: string; name?: string; kind?: string; value?: number } | null>(null);
  const checkPromo = async () => {
    if (!promo.trim()) { setPromoOk(null); return; }
    try { setPromoOk(await api('/promotions/check', { method: 'POST', body: { code: promo.trim(), truckType: f.truckType, from: f.pickupCity, to: f.dropCity } })); }
    catch (e: any) { setPromoOk({ ok: false, reason: e.message }); }
  };
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: any) => setF({ ...f, [k]: e.target.value });

  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    setBusy(true);
    try { for (const file of Array.from(files).slice(0, 6)) photos.push(await upload(file)); setPhotos([...photos]); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      const body: any = {
        pickupCity: f.pickupCity, pickupAddress: f.pickupAddress, dropCity: f.dropCity, dropAddress: f.dropAddress, cargoType: f.cargoType,
        truckType: f.truckType, weightT: Number(f.weightT), pickupAt: new Date(f.pickupAt).toISOString(), photoUrls: photos,
        ...(f.cargoNotes ? { cargoNotes: f.cargoNotes } : {}), ...(f.contactName ? { contactName: f.contactName } : {}),
        ...(f.contactPhone ? { contactPhone: `+968${f.contactPhone.replace(/\D/g, '')}` } : {}),
        ...consignmentBody(cg),
        ...(promo.trim() ? { promoCode: promo.trim() } : {}),
      };
      const s = shippers ? await api('/ops/shipments', { method: 'POST', body: { ...body, shipperId: f.shipperId } }) : await api('/shipments', { method: 'POST', body });
      if (promo.trim()) localStorage.removeItem('rh_promo');
      onCreated(s);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <form className="card panel" onSubmit={submit} style={{ maxWidth: 860 }}>
      {shippers && <div className="field"><label className="lbl" htmlFor="sh">{t('Shipper')}</label><select id="sh" value={f.shipperId} onChange={set('shipperId')}>{shippers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>}
      <div className="grid2">
        <div className="field"><label className="lbl" htmlFor="pc">{t('Pickup city')}</label><select id="pc" value={f.pickupCity} onChange={set('pickupCity')}>{CITIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}</select>
          <input aria-label={t('Pickup address')} placeholder={t('Area, plot or landmark')} value={f.pickupAddress} onChange={set('pickupAddress')} required minLength={3} /></div>
        <div className="field"><label className="lbl" htmlFor="dc">{t('Drop-off city')}</label><select id="dc" value={f.dropCity} onChange={set('dropCity')}>{CITIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}</select>
          <input aria-label={t('Drop-off address')} placeholder={t('Area, plot or landmark')} value={f.dropAddress} onChange={set('dropAddress')} required minLength={3} />
          <span className="sub">{t(SERVICE[f.dropCity])}</span></div>
      </div>
      <div className="field"><span className="lbl">{t('Cargo type')}</span>
        <div className="chips">{Object.entries(CARGO).map(([k, l]) => <button type="button" key={k} className={`chip ${f.cargoType === k ? 'on' : ''}`} onClick={() => setF({ ...f, cargoType: k })}>{t(l)}</button>)}</div></div>
      <div className="field"><span className="lbl">{t('Truck')}</span>
        <div className="tiles">{Object.entries(TRUCK).map(([k, l]) => <button type="button" key={k} className={`tile ${f.truckType === k ? 'on' : ''}`} onClick={() => setF({ ...f, truckType: k })}><b style={{ fontSize: 13 }}>{t(l)}</b><small>{t('up to {n} t', { n: TRUCK_MAX_T[k] })}</small></button>)}</div></div>
      <div className="grid2">
        <div className="field"><label className="lbl" htmlFor="w">{t('Weight (tonnes)')}</label><input id="w" type="number" min="0.1" max={TRUCK_MAX_T[f.truckType] ?? 40} step="0.1" value={f.weightT} onChange={set('weightT')} required /></div>
        <div className="field"><label className="lbl" htmlFor="pa">{t('Pickup date and time')}</label><input id="pa" type="datetime-local" value={f.pickupAt} onChange={set('pickupAt')} required /></div>
        <div className="field"><label className="lbl" htmlFor="cn">{t('Site contact (optional)')}</label><input id="cn" value={f.contactName} onChange={set('contactName')} /></div>
        <div className="field"><label className="lbl" htmlFor="cph">{t('Contact mobile (+968, optional)')}</label><input id="cph" value={f.contactPhone} onChange={set('contactPhone')} inputMode="tel" /></div>
      </div>
      <ConsignmentFields c={cg} set={setCg} />
      <div className="field"><label className="lbl" htmlFor="promo">{t('Promo code (optional)')}</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input id="promo" value={promo} onChange={(e) => { setPromo(e.target.value.toUpperCase()); setPromoOk(null); }} onBlur={checkPromo} autoCapitalize="characters" style={{ maxWidth: 220 }} dir="ltr" />
          <button type="button" className="btn" onClick={checkPromo} disabled={!promo.trim()}>{t('Apply')}</button>
        </div>
        {promoOk && (promoOk.ok
          ? <span className="sub ok-line">✓ {promoOk.name} · {promoOk.kind === 'PERCENT' ? t('{n}% off the freight price', { n: promoOk.value ?? 0 }) : t('{cur} {n} off the freight price', { cur: tr('OMR'), n: promoOk.value ?? 0 })}. {t('Applied to your quote, before VAT.')}</span>
          : <span className="err">{t(promoOk.reason ?? '')}</span>)}
      </div>
      <div className="field"><label className="lbl" htmlFor="nt">{t('Notes for the dispatcher')}</label><textarea id="nt" rows={2} value={f.cargoNotes} onChange={set('cargoNotes')} /></div>
      <div className="field"><label className="lbl" htmlFor="ph">{t('Cargo photos (optional)')}</label><input id="ph" type="file" accept="image/*" multiple onChange={(e) => addPhotos(e.target.files)} style={{ height: 'auto', padding: 8 }} />
        {photos.length > 0 && <span className="sub">{t('{n} photo(s) uploaded', { n: photos.length })}</span>}</div>
      <div className="banner">{t(cg.hazardous ? 'Hazardous goods are accepted only after a dispatcher confirms a licensed carrier.' : 'Standard loads. Oversized, abnormal or hazardous cargo is handled by a dispatcher.')}</div>
      {err && <span className="err">{t(err)}</span>}
      <button className="btn amber" disabled={busy}>{t(busy ? 'Working…' : 'Submit request')}</button>
    </form>
  );
}
