'use client';
import { Suspense } from 'react';
import GuideHub from '../../../components/GuideHub';
import Shell from '../../../components/Shell';

export default function GuidePage() {
  return (
    <Shell area="carrier" title="Guide" sub="Short animated walkthroughs of every workflow, recorded on the real screens.">
      <Suspense><GuideHub roles={['carrier','driver']} inApp /></Suspense>
    </Shell>
  );
}
