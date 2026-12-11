'use client';
import { useState } from 'react';
import { CARGO, CITIES, SERVICE, TRUCK, TRUCK_MAX_T, api, upload } from '../lib/api';

const CAPS: Record<string, string> = { PICKUP: 'up to 1.5 t', CAR_CARRIER: 'up to 20 t', DYNA: 'up to 7 t' };
const tomorrow7 = () => { const d = new Date(Date.now() + 86_400_000); d.setHours(7, 0, 0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };

/** Freight request form. Shippers post to /shipments; dispatchers post to /ops/shipments with a shipperId. */
export default function RequestForm({ shippers, onCreated }: { shippers?: any[]; onCreated: (s: any) => void }) {
  const [f, setF] = useState({ shipperId: shippers?.[0]?.id ?? '', pickupCity: 'Barka', pickupAddress: '', dropCity: 'Sohar', dropAddress: '', cargoType: 'STEEL',
    truckType: 'DYNA', weightT: '5', pickupAt: tomorrow7(), cargoNotes: '', contactName: '', contactPhone: '' });
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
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
      };
      const s = shippers ? await api('/ops/shipments', { method: 'POST', body: { ...body, shipperId: f.shipperId } }) : await api('/shipments', { method: 'POST', body });
      onCreated(s);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <form className="card panel" onSubmit={submit} style={{ maxWidth: 860 }}>
      {shippers && <div className="field"><label className="lbl" htmlFor="sh">Shipper</label><select id="sh" value={f.shipperId} onChange={set('shipperId')}>{shippers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>}
      <div className="grid2">
        <div className="field"><label className="lbl" htmlFor="pc">Pickup city</label><select id="pc" value={f.pickupCity} onChange={set('pickupCity')}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
          <input aria-label="Pickup address" placeholder="Area, plot or landmark" value={f.pickupAddress} onChange={set('pickupAddress')} required minLength={3} /></div>
        <div className="field"><label className="lbl" htmlFor="dc">Drop-off city</label><select id="dc" value={f.dropCity} onChange={set('dropCity')}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
          <input aria-label="Drop-off address" placeholder="Area, plot or landmark" value={f.dropAddress} onChange={set('dropAddress')} required minLength={3} />
          <span className="sub">{SERVICE[f.dropCity]}</span></div>
      </div>
      <div className="field"><span className="lbl">Cargo type</span>
        <div className="chips">{Object.entries(CARGO).map(([k, l]) => <button type="button" key={k} className={`chip ${f.cargoType === k ? 'on' : ''}`} onClick={() => setF({ ...f, cargoType: k })}>{l}</button>)}</div></div>
      <div className="field"><span className="lbl">Truck</span>
        <div className="tiles">{Object.entries(TRUCK).map(([k, l]) => <button type="button" key={k} className={`tile ${f.truckType === k ? 'on' : ''}`} onClick={() => setF({ ...f, truckType: k })}><b style={{ fontSize: 13 }}>{l}</b><small>{CAPS[k]}</small></button>)}</div></div>
      <div className="grid2">
        <div className="field"><label className="lbl" htmlFor="w">Weight (tonnes)</label><input id="w" type="number" min="0.1" max={TRUCK_MAX_T[f.truckType] ?? 40} step="0.1" value={f.weightT} onChange={set('weightT')} required /></div>
        <div className="field"><label className="lbl" htmlFor="pa">Pickup date and time</label><input id="pa" type="datetime-local" value={f.pickupAt} onChange={set('pickupAt')} required /></div>
        <div className="field"><label className="lbl" htmlFor="cn">Site contact (optional)</label><input id="cn" value={f.contactName} onChange={set('contactName')} /></div>
        <div className="field"><label className="lbl" htmlFor="cph">Contact mobile (+968, optional)</label><input id="cph" value={f.contactPhone} onChange={set('contactPhone')} inputMode="tel" /></div>
      </div>
      <div className="field"><label className="lbl" htmlFor="nt">Notes for the dispatcher</label><textarea id="nt" rows={2} value={f.cargoNotes} onChange={set('cargoNotes')} /></div>
      <div className="field"><label className="lbl" htmlFor="ph">Cargo photos (optional)</label><input id="ph" type="file" accept="image/*" multiple onChange={(e) => addPhotos(e.target.files)} style={{ height: 'auto', padding: 8 }} />
        {photos.length > 0 && <span className="sub">{photos.length} photo(s) uploaded</span>}</div>
      <div className="banner">Non-hazardous standard loads only. Oversized or abnormal cargo is handled by a dispatcher.</div>
      {err && <span className="err">{err}</span>}
      <button className="btn amber" disabled={busy}>{busy ? 'Working…' : 'Submit request'}</button>
    </form>
  );
}
