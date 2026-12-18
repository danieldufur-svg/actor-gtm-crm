import Papa from "papaparse";
import { connection } from "next/server";
import { getEnrFirms } from "@/lib/queries";
import { categoryLabel } from "@/lib/outreach";

/** The ENR petroleum + data center firms as a CSV that opens in Excel. */
export async function GET() {
  await connection();
  const rows = await getEnrFirms();
  const csv = Papa.unparse(
    rows.map(({ f, category, stage }) => ({
      Rank: f.rank,
      Firm: f.name,
      HQ: f.location ?? "",
      "2025 revenue ($M)": f.revenueMil ?? "",
      "Industrial/petroleum %": f.industrialPetroleumPct,
      "Telecom/data centers %": f.telecomPct,
      Label: categoryLabel(category) ?? "",
      Stage: stage ?? "",
    })),
  );
  return new Response("\uFEFF" + csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="ENR Top 400 petroleum and data centers.csv"' },
  });
}
