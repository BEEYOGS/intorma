import { jsonLdHtml } from "@/lib/structured-data";

/** Komponen server: satu tempat untuk semua JSON-LD dengan escaping aman. */
export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(data) }} />;
}
