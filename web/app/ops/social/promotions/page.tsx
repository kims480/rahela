'use client';
import { useEffect, useState } from 'react';
import Dialog from '../../../../components/Dialog';
import Shell, { Icon } from '../../../../components/Shell';
import { api, CITIES, day, omr, TRUCK } from '../../../../lib/api';
import { useLang } from '../../../../lib/i18n';
import { num } from '../../../../lib/social';

const empty = { id: '', code: '', name: '', description: '', kind: 'PERCENT', value: '10', maxDiscount: '', minSubtotal: '', startsAt: '', endsAt: '', maxUses: '', perCustomer: '1',
  truckTypes: [] as string[], lanes: [] as string[], newCustomersOnly: false, active: true, campaignId: '', redemptions: 0 };

/** Promo codes: a discount off the freight price before VAT, paid by the platform (the carrier is paid in full). */
export default function Promotions() {
  const { t } = useLang();
  const [rows, setRows] = useState<any[] | null>(null);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [edit, setEdit] = useState<typeof empty | null>(null);
  const [lane, setLane] = useState({ from: 'Muscat', to: 'Sohar' });
  const [err, setErr] = useState<string | null>(null);
  const load = () => api('/ops/social/promotions').then(setRows).catch((e) => setErr(e.message));
  useEffect(() => { load(); api('/ops/social/campaigns').then(setCampaigns).catch(() => undefined); }, []);
  const now = Date.now();
  const state = (p: any): [string, string] => !p.active ? ['Ended', 'muted'] : p.endsAt && +new Date(p.endsAt) < now ? ['Expired', 'muted'] : p.startsAt && +new Date(p.startsAt) > now ? ['Starts later', 'info']
    : p.maxUses != null && p.usedCount >= p.maxUses ? ['Fully used', 'warn'] : ['Live', 'ok'];
  const save = async () => {
    if (!edit) return;
    const n = (v: string) => (v === '' ? null : Number(v));
    const body = { code: edit.code, name: edit.name, description: edit.description || null, kind: edit.kind, value: Number(edit.value), maxDiscount: n(edit.maxDiscount), minSubtotal: n(edit.minSubtotal),
      startsAt: edit.startsAt ? new Date(edit.startsAt).toISOString() : null, endsAt: edit.endsAt ? new Date(`${edit.endsAt}T23:59:59`).toISOString() : null,
      maxUses: n(edit.maxUses), perCustomer: Number(edit.perCustomer || 1), truckTypes: edit.truckTypes, lanes: edit.lanes, newCustomersOnly: edit.newCustomersOnly, active: edit.active, campaignId: edit.campaignId || null };
    try { if (edit.id) await api(`/ops/social/promotions/${edit.id}`, { method: 'PATCH', body }); else await api('/ops/social/promotions', { method: 'POST', body }); setEdit(null); load(); }
    catch (e: any) { setErr(e.message); }
  };
  const used = !!edit?.redemptions;
  return (
    <Shell area="ops" title="Promotions" sub="Promo codes come off the freight price before VAT and are shown on the quote and the invoice. The carrier is always paid in full."
      actions={<button className="btn primary" onClick={() => { setErr(null); setEdit({ ...empty }); }}><Icon n="add" />{t('New promo code')}</button>}>
      {err && !edit && <div className="err" role="alert" style={{ marginBottom: 10 }}>{t(err)}</div>}
      <section className="card">
        <div className="scroll"><table>
          <thead><tr><th>{t('Code')}</th><th>{t('Discount')}</th><th>{t('Rules')}</th><th>{t('Valid')}</th><th className="r">{t('Used')}</th><th className="r">{t('Discount given')}</th><th>{t('Status')}</th><th /></tr></thead>
          <tbody>{(rows ?? []).map((p) => {
            const st = state(p);
            const rules = [p.newCustomersOnly && t('New customers'), p.truckTypes.length && p.truckTypes.map((x: string) => t(TRUCK[x] ?? x)).join(', '), p.lanes.length && p.lanes.map((l: string) => l.split('>').map((c) => t(c)).join(' ⇄ ')).join(', '), p.minSubtotal && t('From {v}', { v: omr(p.minSubtotal) })].filter(Boolean);
            return (
              <tr key={p.id}>
                <td><code className="sm-code" dir="ltr">{p.code}</code><div className="sub">{p.name}{p.campaign ? ` · ${p.campaign.name}` : ''}</div></td>
                <td style={{ whiteSpace: 'nowrap' }}><b>{p.kind === 'PERCENT' ? `${Number(p.value)}%` : omr(p.value)}</b>{p.maxDiscount != null && <div className="sub">{t('up to {v}', { v: omr(p.maxDiscount) })}</div>}</td>
                <td style={{ maxWidth: 260 }}>{rules.length ? rules.join(' · ') : <span className="sub">{t('Any shipment')}</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{p.startsAt ? day(p.startsAt) : t('Now')} – {p.endsAt ? day(p.endsAt) : t('no end')}</td>
                <td className="r">{num(p.redemptions)}{p.maxUses != null ? ` / ${p.maxUses}` : ''}</td>
                <td className="r">{omr(p.discountGiven)}</td>
                <td><span className={`badge b-${st[1]}`}>{t(st[0])}</span></td>
                <td className="r"><button className="btn icon" aria-label={t('Edit')} title={t('Edit')} onClick={() => { setErr(null); setEdit({ ...empty, ...p, value: String(Number(p.value)), maxDiscount: p.maxDiscount ?? '', minSubtotal: p.minSubtotal ?? '', startsAt: p.startsAt?.slice(0, 10) ?? '', endsAt: p.endsAt?.slice(0, 10) ?? '', maxUses: p.maxUses ?? '', perCustomer: String(p.perCustomer), description: p.description ?? '', campaignId: p.campaignId ?? '' }); }}><Icon n="edit" /></button></td>
              </tr>);
          })}
            {rows && !rows.length && <tr><td colSpan={8} className="empty">{t('No promo codes yet.')}</td></tr>}
          </tbody></table></div>
      </section>

      <Dialog open={!!edit} onClose={() => setEdit(null)} wide title={t(edit?.id ? 'Edit promo code' : 'New promo code')}>
        {edit && <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {used && <div className="sm-note"><Icon n="lock" />{t('This code has been used, so its code and discount are locked. End it and create a new one to change them.')}</div>}
          <div className="grid2" style={{ gap: 12 }}>
            <div className="field"><label className="lbl" htmlFor="pc">{t('Code')}</label><input id="pc" dir="ltr" value={edit.code} disabled={used} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })} placeholder="SOHAR10" /></div>
            <div className="field"><label className="lbl" htmlFor="pn">{t('Name')}</label><input id="pn" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder={t('e.g. 10% off the first Sohar trip')} /></div>
            <div className="field"><span className="lbl">{t('Discount')}</span>
              <div style={{ display: 'flex', gap: 8 }}><div className="seg" style={{ width: 'auto' }}>{[['PERCENT', '%'], ['FIXED', t('OMR')]].map(([k, l]) => <button type="button" key={k} disabled={used} className={edit.kind === k ? 'on' : ''} onClick={() => setEdit({ ...edit, kind: k })}>{l}</button>)}</div>
                <input aria-label={t('Value')} inputMode="decimal" value={edit.value} disabled={used} onChange={(e) => setEdit({ ...edit, value: e.target.value })} style={{ maxWidth: 120 }} /></div></div>
            <div className="field"><label className="lbl" htmlFor="pm">{t('Largest discount (OMR, optional)')}</label><input id="pm" inputMode="decimal" value={edit.maxDiscount} onChange={(e) => setEdit({ ...edit, maxDiscount: e.target.value })} /></div>
            <div className="field"><label className="lbl" htmlFor="ps">{t('Starts')}</label><input id="ps" type="date" value={edit.startsAt} onChange={(e) => setEdit({ ...edit, startsAt: e.target.value })} /></div>
            <div className="field"><label className="lbl" htmlFor="pe">{t('Ends')}</label><input id="pe" type="date" value={edit.endsAt} onChange={(e) => setEdit({ ...edit, endsAt: e.target.value })} /></div>
            <div className="field"><label className="lbl" htmlFor="pu">{t('Total uses (optional)')}</label><input id="pu" inputMode="numeric" value={edit.maxUses} onChange={(e) => setEdit({ ...edit, maxUses: e.target.value.replace(/\D/g, '') })} /></div>
            <div className="field"><label className="lbl" htmlFor="ppc">{t('Uses per shipper')}</label><input id="ppc" inputMode="numeric" value={edit.perCustomer} onChange={(e) => setEdit({ ...edit, perCustomer: e.target.value.replace(/\D/g, '') })} /></div>
            <div className="field"><label className="lbl" htmlFor="pmin">{t('Smallest freight price (OMR, optional)')}</label><input id="pmin" inputMode="decimal" value={edit.minSubtotal} onChange={(e) => setEdit({ ...edit, minSubtotal: e.target.value })} /></div>
            <div className="field"><label className="lbl" htmlFor="pca">{t('Campaign')}</label><select id="pca" value={edit.campaignId} onChange={(e) => setEdit({ ...edit, campaignId: e.target.value })}><option value="">{t('No campaign')}</option>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          </div>
          <div className="field"><span className="lbl">{t('Vehicles (none = all)')}</span>
            <div className="chips">{Object.keys(TRUCK).map((k) => <button type="button" key={k} className={`chip ${edit.truckTypes.includes(k) ? 'on' : ''}`} onClick={() => setEdit({ ...edit, truckTypes: edit.truckTypes.includes(k) ? edit.truckTypes.filter((x) => x !== k) : [...edit.truckTypes, k] })}>{t(TRUCK[k])}</button>)}</div></div>
          <div className="field"><span className="lbl">{t('Routes, either direction (none = all)')}</span>
            <div className="chips">{edit.lanes.map((l) => <button type="button" key={l} className="chip on" onClick={() => setEdit({ ...edit, lanes: edit.lanes.filter((x) => x !== l) })} aria-label={t('Remove')}>{l.split('>').map((c) => t(c)).join(' ⇄ ')} ✕</button>)}</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <select aria-label={t('From')} value={lane.from} onChange={(e) => setLane({ ...lane, from: e.target.value })} style={{ maxWidth: 160 }}>{CITIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}</select>⇄
              <select aria-label={t('To')} value={lane.to} onChange={(e) => setLane({ ...lane, to: e.target.value })} style={{ maxWidth: 160 }}>{CITIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}</select>
              <button type="button" className="btn" disabled={lane.from === lane.to || edit.lanes.includes(`${lane.from}>${lane.to}`)} onClick={() => setEdit({ ...edit, lanes: [...edit.lanes, `${lane.from}>${lane.to}`] })}><Icon n="add" />{t('Add route')}</button>
            </div></div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={edit.newCustomersOnly} onChange={(e) => setEdit({ ...edit, newCustomersOnly: e.target.checked })} style={{ width: 18, height: 18 }} />{t('Only for shippers who have not booked before')}</label>
          {edit.id && <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} style={{ width: 18, height: 18 }} />{t('Active')}</label>}
          {err && <span className="err">{t(err)}</span>}
          <div className="dlg-actions">
            {edit.id && <button className="btn text danger" style={{ marginInlineEnd: 'auto' }} onClick={async () => { if (!window.confirm(t('Delete this code? If it has been used it is ended instead.'))) return; await api(`/ops/social/promotions/${edit.id}`, { method: 'DELETE' }); setEdit(null); load(); }}>{t(used ? 'End code' : 'Delete')}</button>}
            <button className="btn" onClick={() => setEdit(null)}>{t('Cancel')}</button>
            <button className="btn primary" disabled={edit.code.length < 3 || edit.name.trim().length < 2 || !(Number(edit.value) > 0)} onClick={save}>{t('Save')}</button>
          </div>
        </div>}
      </Dialog>
    </Shell>
  );
}
