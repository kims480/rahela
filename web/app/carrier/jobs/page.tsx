'use client';
import { useEffect, useState } from 'react';
import Shell, { Badge, Icon } from '../../../components/Shell';
import { CARGO, STATUS, TRUCK, api, city, omr, when, route } from '../../../lib/api';
import { useLang } from '../../../lib/i18n';

const TABS = [['offers', 'Offers'], ['active', 'Active'], ['done', 'History']] as const;

export default function CarrierJobs() {
  const { t } = useLang();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('offers');
  const [rows, setRows] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const load = () => api(`/carrier/jobs?view=${tab}`).then(setRows);
  useEffect(() => { load(); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api('/carrier/drivers').then((d) => setDrivers(d.filter((x: any) => x.active))); api('/carrier/vehicles').then((v) => setVehicles(v.filter((x: any) => x.active))); }, []);
  return (
    <Shell area="carrier" title="Jobs" sub="Offers are booked loads for your company. Assign a driver and a matching truck, or let your drivers accept in the app.">
      <div className="chips">{TABS.map(([k, l]) => <button key={k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{t(l)}</button>)}</div>
      {rows.length === 0 && <div className="card empty">{t('Nothing here.')}</div>}
      <div className="cards">{rows.map((s) => <JobCard key={s.id} s={s} tab={tab} drivers={drivers} vehicles={vehicles.filter((v) => v.truckType === s.truckType)} onDone={load} />)}</div>
    </Shell>
  );
}

function JobCard({ s, tab, drivers, vehicles, onDone }: { s: any; tab: string; drivers: any[]; vehicles: any[]; onDone: () => void }) {
  const { t } = useLang();
  const [d, setD] = useState(drivers[0]?.id ?? '');
  const [v, setV] = useState(vehicles[0]?.id ?? '');
  const [err, setErr] = useState<string | null>(null);
  const [el, setEl] = useState<any>(null);
  useEffect(() => { if (tab === 'offers') api(`/carrier/jobs/${s.id}/eligibility`).then(setEl).catch(() => undefined); }, [s.id, tab]);
  const ok = (list: any[] | undefined, id: string) => !list || list.find((x) => x.id === id)?.eligible !== false;
  const why = (list: any[] | undefined, id: string) => list?.find((x) => x.id === id)?.blocks?.map((b: string) => b.split(': ').slice(1).join(': ')).join(', ');
  useEffect(() => {
    if (!d || !ok(el?.drivers, d)) setD(drivers.find((x) => ok(el?.drivers, x.id))?.id ?? '');
    if (!v || !ok(el?.vehicles, v)) setV(vehicles.find((x) => ok(el?.vehicles, x.id))?.id ?? '');
  }, [drivers, vehicles, el]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = s.quotes?.[0];
  return (
    <div className="card scard">
      <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="sub">{s.ref} · {when(s.pickupAt)}</span><Badge status={s.status} map={STATUS} /></div>
      <b className="display" style={{ fontSize: 18 }}>{route(s.pickupCity, s.dropCity)}</b>
      <span className="sub">{t(CARGO[s.cargoType])} {Number(s.weightT)} {t('t')} · {t(TRUCK[s.truckType])}{s.distanceKm ? ` · ${s.distanceKm} ${t('km')}` : ''}</span>
      <a className="link" href={`/waybill/${s.id}`} target="_blank" rel="noreferrer"><Icon n="description" /> {t(s.waybillNo ? 'Transport document {n}' : 'Transport document (draft)', { n: s.waybillNo ?? '' })}</a>
      <div className="calc"><div><span>{t('You receive')}</span><b>{omr(q?.carrierCost)}</b></div>
        {s.driver && <div><span>{t('Driver')}</span><b>{s.driver.name} · {s.vehicle?.plate}</b></div>}
        {s.payout && <div><span>{t('Payout')}</span><b>{s.payout.status === 'PAID' ? t('Paid') : `${t('Scheduled')} ${when(s.payout.scheduledOn)}`}</b></div>}
      </div>
      {tab === 'offers' && (<>
        {vehicles.length === 0 ? <span className="err">{t('No active {truck} in your fleet.', { truck: t(TRUCK[s.truckType]) })}</span> : (
          <div className="grid2" style={{ gap: 8 }}>
            <select aria-label={t('Driver')} value={d} onChange={(e) => setD(e.target.value)}>{drivers.map((x) => <option key={x.id} value={x.id} disabled={!ok(el?.drivers, x.id)}>{x.name}{ok(el?.drivers, x.id) ? '' : ` · ${t('blocked')}: ${why(el?.drivers, x.id)}`}</option>)}</select>
            <select aria-label={t('Truck')} value={v} onChange={(e) => setV(e.target.value)}>{vehicles.map((x) => <option key={x.id} value={x.id} disabled={!ok(el?.vehicles, x.id)}>{x.plate}{ok(el?.vehicles, x.id) ? '' : ` · ${t('blocked')}: ${why(el?.vehicles, x.id)}`}</option>)}</select>
          </div>)}
        {el && !el.carrier.eligible && <span className="errline">{el.carrier.blocks.join(' · ')}</span>}
        {el && (el.vehicles.some((x: any) => !x.eligible && x.truckType === s.truckType) || el.drivers.some((x: any) => !x.eligible)) && <span className="sub">{t('Expired registration, insurance, licence or operating card blocks only that truck or driver. Upload the renewal under Documents.')}</span>}
        {err && <span className="err">{t(err)}</span>}
        <button className="btn amber" disabled={!d || !v || (el && !el.carrier.eligible)} onClick={() => api(`/carrier/jobs/${s.id}/assign`, { method: 'POST', body: { driverId: d, vehicleId: v } }).then(onDone).catch((e) => setErr(e.message))}>{t('Assign driver')}</button>
      </>)}
    </div>
  );
}
