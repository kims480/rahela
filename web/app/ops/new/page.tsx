'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import RequestForm from '../../../components/RequestForm';
import Shell from '../../../components/Shell';
import { api } from '../../../lib/api';

export default function OpsNew() {
  const router = useRouter();
  const [shippers, setShippers] = useState<any[] | null>(null);
  useEffect(() => { api('/ops/shippers').then(setShippers); }, []);
  return (
    <Shell area="ops" title="New manual RFQ" sub="For orders that arrive by phone or WhatsApp. The shipper sees it in their app.">
      {shippers && <RequestForm shippers={shippers} onCreated={() => router.push('/ops/dispatch')} />}
    </Shell>
  );
}
