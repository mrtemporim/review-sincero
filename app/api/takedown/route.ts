import { NextResponse } from "next/server";
import { db } from "@/lib/db";
export async function POST(req: Request) {
  const { url, email, reason } = await req.json();
  await db().from("takedown_requests").insert({ url, email, reason });
  return NextResponse.json({ ok: true });
}
