'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Icon } from '../../components/Shell';
import { useLang } from '../../lib/i18n';

const ENDPOINTS: [string, string, string, string][] = [
  ['GET', '/gov/trucks', 'trucks', 'Registered trucks: plate, type, capacity, owner company and CR, permits with expiry, last position. Filter: plate. Paging: page, limit (≤ 500).'],
  ['GET', '/gov/tracking', 'tracking', 'Truck GPS tracking log, oldest first: plate, shipment, lat, lng, speed, time. Filter: plate, from, to. Paging: after = previous next, limit (≤ 5000).'],
  ['GET', '/gov/shipments', 'shipments', 'All shipping requests: route, cargo, weight, vehicle, carrier, status, delivery and invoice. Filter: status, from, to.'],
  ['GET', '/gov/shipments/{ref}', 'shipments', 'One shipment with every milestone and its last position.'],
  ['GET', '/gov/invoices', 'invoices', 'Invoices: number, shipment, shipper and carrier (company, CR), subtotal, VAT 5 %, total in OMR, status and dates. Filter: status, from, to.'],
];
const TOOLS: [string, string, string][] = [
  ['track_shipment', 'track or shipments', 'Status, route, milestones and last position by reference (RHL-…). No prices or personal data.'],
  ['estimate_price', 'estimate', 'Indicative price range in OMR incl. VAT between two cities for a vehicle type.'],
  ['list_vehicle_types', 'any key', 'Pickup (1.5 t), Dyna (7 t), car carrier (20 t).'],
  ['service_coverage', 'any key', 'Cities and governorates served, and the service level in each.'],
  ['list_trucks', 'trucks', 'Registered trucks (paged).'],
  ['truck_tracking_log', 'tracking', 'GPS points for a truck or all trucks in a time range.'],
  ['list_shipments', 'shipments', 'Shipping requests in a time range, by status.'],
  ['list_invoices', 'invoices', 'Invoices in a time range, by status.'],
];

/** Public developer documentation: government data API and the MCP server for AI agents. */
export default function Developers() {
  const { t, lang, toggle } = useLang();
  const [base, setBase] = useState('https://rahela.dandywaves.com');
  useEffect(() => { setBase(window.location.origin); }, []);
  const api = `${base}/api/v1`;
  return (
    <div className="dev">
      <header className="dev-head">
        <Link href="/" className="dev-brand"><img src="/logo.png" alt="" width={36} height={36} /><b>{t('Rahelah')}</b><span>{t('Developers')}</span></Link>
        <nav><a href="#gov">{t('Government API')}</a><a href="#mcp">MCP</a><a href={`${api}/docs`} target="_blank" rel="noreferrer">OpenAPI</a>
          <button className="iconbtn" onClick={toggle} aria-label={lang === 'ar' ? 'English' : 'العربية'}><Icon n="translate" /></button></nav>
      </header>
      <main className="dev-main">
        <section className="dev-hero">
          <h1>{t('Rahelah API and MCP server')}</h1>
          <p>{t('Read-only access to registered trucks, truck tracking logs, shipping requests and invoices for the Ministry of Transport, Communications and IT and other authorised bodies, and a Model Context Protocol server so AI agents can track shipments and estimate prices.')}</p>
          <div className="dev-cards">
            <div><Icon n="key" /><b>{t('One key per organisation')}</b><span>{t('Issued and revoked by Rahelah admins, limited by scope, IP address and rate.')}</span></div>
            <div><Icon n="fact_check" /><b>{t('Every call is logged')}</b><span>{t('Admins see who pulled what, when, from where, and how many rows.')}</span></div>
            <div><Icon n="shield_person" /><b>{t('Personal data minimised')}</b><span>{t('Driver and contact names and phones only for keys approved for them (Oman PDPL, Royal Decree 6/2022).')}</span></div>
          </div>
        </section>

        <section id="auth" className="dev-sec">
          <h2>{t('Authentication')}</h2>
          <p>{t('Send your key in the X-API-Key header (or as a Bearer token). Keys start with rhl_live_ and are shown once when created. Ask your Rahelah contact for a key.')}</p>
          <pre className="code">{`curl -H "X-API-Key: rhl_live_…" "${api}/gov/trucks?limit=50"`}</pre>
          <table className="dev-table"><tbody>
            <tr><td><code>401</code></td><td>{t('Missing, unknown or revoked key')}</td></tr>
            <tr><td><code>403</code></td><td>{t('The key lacks the scope, or the request came from an address not on its allow-list')}</td></tr>
            <tr><td><code>429</code></td><td>{t('Rate limit reached (per key, per minute). Wait and retry.')}</td></tr>
          </tbody></table>
        </section>

        <section id="gov" className="dev-sec">
          <h2>{t('Government data API')}</h2>
          <p>{t('Base URL')}: <code dir="ltr">{api}</code> · {t('Dates are ISO 8601 (UTC). Amounts are in OMR.')}</p>
          <table className="dev-table">
            <thead><tr><th>{t('Request')}</th><th>{t('Scope')}</th><th>{t('Returns')}</th></tr></thead>
            <tbody>{ENDPOINTS.map(([m, p, s, d]) => <tr key={p}><td dir="ltr"><code>{m} {p}</code></td><td><code>{s}</code></td><td>{t(d)}</td></tr>)}</tbody>
          </table>
          <h3>{t('Example: export one month of tracking for a truck')}</h3>
          <pre className="code">{`next=""
while : ; do
  r=$(curl -s -H "X-API-Key: $KEY" \\
    "${api}/gov/tracking?plate=4521%20MA&from=2026-12-01&to=2026-12-31&limit=5000&after=$next")
  echo "$r" | jq -c '.data[]' >> tracking.jsonl
  next=$(echo "$r" | jq -r '.next // empty'); [ -z "$next" ] && break
done`}</pre>
          <h3>{t('Response shape')}</h3>
          <pre className="code">{`{ "data": [ … ], "page": 1, "limit": 100, "total": 72, "hasMore": true }      // trucks, shipments, invoices
{ "data": [ … ], "limit": 500, "next": "1442" }                                // tracking (cursor)`}</pre>
        </section>

        <section id="mcp" className="dev-sec">
          <h2>{t('MCP server for AI agents')}</h2>
          <p>{t('Rahelah speaks the Model Context Protocol over Streamable HTTP (JSON responses, stateless). Any MCP client can connect with an API key; the tools it sees depend on the key’s scopes.')}</p>
          <p>{t('Endpoint')}: <code dir="ltr">{api}/mcp</code></p>
          <h3>{t('Claude Code')}</h3>
          <pre className="code">{`claude mcp add --transport http rahelah ${api}/mcp --header "X-API-Key: rhl_live_…"`}</pre>
          <h3>{t('Any client that reads an mcpServers config')}</h3>
          <pre className="code">{`{
  "mcpServers": {
    "rahelah": {
      "type": "http",
      "url": "${api}/mcp",
      "headers": { "X-API-Key": "rhl_live_…" }
    }
  }
}`}</pre>
          <h3>{t('Tools')}</h3>
          <table className="dev-table">
            <thead><tr><th>{t('Tool')}</th><th>{t('Needs scope')}</th><th>{t('What it does')}</th></tr></thead>
            <tbody>{TOOLS.map(([n, s, d]) => <tr key={n}><td><code>{n}</code></td><td><code>{s}</code></td><td>{t(d)}</td></tr>)}</tbody>
          </table>
          <h3>{t('Raw JSON-RPC')}</h3>
          <pre className="code">{`curl -s ${api}/mcp -H "X-API-Key: $KEY" -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"track_shipment","arguments":{"ref":"RHL-1042"}}}'`}</pre>
          <p className="sub">{t('All tools are read-only. Price estimates are indicative; a dispatcher confirms the final fixed price.')}</p>
        </section>
        <footer className="dev-foot">{t('Rahelah')} · <a href={`${api}/docs`} target="_blank" rel="noreferrer">OpenAPI</a> · <a href="/llms.txt">llms.txt</a> · <Link href="/">{t('Home')}</Link></footer>
      </main>
    </div>
  );
}
