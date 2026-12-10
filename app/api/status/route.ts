import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") ?? "";
  if (!slug) {
    return NextResponse.json({ ready: false, failed: false, status: null, reason: null });
  }

  const d = db();
  const { data: p } = await d.from("products").select("id").eq("slug", slug).maybeSingle();
  if (!p) {
    return NextResponse.json({ ready: false, failed: false, status: null, reason: null });
  }

  const nowIso = new Date().toISOString();

  const [{ data: a }, { data: j }] = await Promise.all([
    d.from("analyses").select("id").eq("product_id", p.id).gt("expires_at", nowIso).maybeSingle(),
    d
      .from("search_jobs")
      .select("status, error")
      .eq("product_id", p.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (a) {
    return NextResponse.json({ ready: true, failed: false, status: "done", reason: null });
  }

  const status = j?.status ?? null;
  const failed = status === "failed";
  return NextResponse.json({
    ready: false,
    failed,
    status,
    reason: failed ? (j?.error ?? null) : null,
  });
}