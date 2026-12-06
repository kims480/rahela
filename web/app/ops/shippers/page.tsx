'use client';
import { useEffect, useState } from 'react';
import Shell from '../../../components/Shell';
import { api, omr } from '../../../lib/api';

export default function Shippers() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => { api('/ops/shippers').then(setRows); }, []);
  return (
    <Shell area="ops" title="Shippers" sub="Business accounts. Target: no customer above 25% of revenue.">
      <section className="card"><div className="scroll"><table>
        <thead><tr><th>Company</th><th>City</th><th>CR</th><th>Credit limit</th><th>Shipments</th></tr></thead>
        <tbody>{rows.map((c) => (
          <tr key={c.id}><td style={{ fontWeight: 700 }}>{c.name}</td><td>{c.city}</td><td>{c.crNumber}</td><td>{omr(c.creditLimit)}</td><td>{c._count.shipments}</td></tr>
        ))}</tbody>
      </table></div></section>
    </Shell>
  );
}
