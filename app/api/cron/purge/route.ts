import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse("no", { status: 401 });
  }

  const d = db();
  const now = new Date().toISOString();

  await d.from("analyses").delete().lt("expires_at", now);

  const { data: finishedJobs } = await d
    .from("search_jobs")
    .select("id")
    .in("status", ["done", "failed"]);

  const jobIds = (finishedJobs ?? []).map((j) => j.id);
  if (jobIds.length > 0) {
    await d.from("job_emails").delete().in("job_id", jobIds);
  }

  return NextResponse.json({ ok: true, purgedEmailsForJobs: jobIds.length });
}