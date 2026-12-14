import type { Metadata } from "next";
import { SqlCompiler } from "@/features/compiler/sql-compiler";
import { JsonLd } from "@/components/json-ld";
import { pageMetadata, siteOrigin } from "@/lib/site-metadata";

export const metadata: Metadata = pageMetadata(
  "/sql-compiler",
  "Free Online SQL Compiler | Run SQL Queries in Your Browser",
  "Write and run SQL online for free with Querio's browser-based SQLite compiler. Explore sample tables, edit queries, and see results instantly. No signup required.",
);

export default function SqlCompilerPage() {
  return <>
    <JsonLd data={{ "@context": "https://schema.org", "@type": "SoftwareApplication", name: "Querio Free Online SQL Compiler", applicationCategory: "DeveloperApplication", operatingSystem: "Any", url: `${siteOrigin}/sql-compiler`, description: "A free browser-based SQLite compiler for writing queries, exploring sample tables, and viewing query results. No signup required.", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } }} />
    <SqlCompiler />
  </>;
}
