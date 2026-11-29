import { headers } from "next/headers";
import { jsonLdHtml } from "@/lib/structured-data";

/** Komponen server: satu tempat untuk semua JSON-LD dengan escaping aman. */
export async function JsonLd({ data }: { data: unknown }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <script
      type="application/ld+json"
      nonce={nonce}
      dangerouslySetInnerHTML={{ __html: jsonLdHtml(data) }}
    />
  );
}
