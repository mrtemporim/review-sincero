import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hasSearchQuota, processJob } from "@/lib/pipeline";

export const maxDuration = 60;

export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse("no", { status: 401 });
  }

  const d = db();
  const { data: jobs } = await d
    .from("search_jobs")
    .select("id, products(request_count)")
    .eq("status", "pending")
    .limit(20);

  const sorted = (jobs ?? []).sort(
    (a: any, b: any) => (b.products?.request_count ?? 0) - (a.products?.request_count ?? 0)
  );

  let processed = 0;
  for (const j of sorted) {
    if (processed >= 2 || !(await hasSearchQuota())) break;
    await processJob(j.id);
    processed++;
  }

  return NextResponse.json({ processed });
}