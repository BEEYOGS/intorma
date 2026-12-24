import { NextShell } from '../../_components/NextShell';
import { NextTrackClient } from '../../_components/NextTrackClient';

export default async function TrackTokenPage(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  return (
    <NextShell>
      <section className="shell space-y-6 py-10 md:py-14">
        <div className="mx-auto max-w-2xl space-y-4">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Status Pesanan Real-Time</h1>
          <NextTrackClient token={token} />
        </div>
      </section>
    </NextShell>
  );
}
