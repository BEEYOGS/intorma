import { NextShell } from '../../_components/NextShell';
import { NextApprovalClient } from '../../_components/NextApprovalClient';

export default async function AccTokenPage(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  return (
    <NextShell>
      <section className="shell space-y-6 py-10 md:py-14">
        <div className="mx-auto max-w-2xl space-y-4">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Gerbang ACC Desain</h1>
          <NextApprovalClient token={token} />
        </div>
      </section>
    </NextShell>
  );
}
