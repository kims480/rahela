'use client';
import { useRouter } from 'next/navigation';
import RequestForm from '../../../components/RequestForm';
import Shell from '../../../components/Shell';

export default function NewRequest() {
  const router = useRouter();
  return (
    <Shell area="app" title="New freight request" sub="A dispatcher confirms your fixed-price quote within 30 minutes.">
      <RequestForm onCreated={(s) => router.push(`/app/shipments/${s.id}`)} />
    </Shell>
  );
}
