import { NextResponse } from "next/server";
import { db } from "@/lib/db";
export async function POST(req: Request) {
  const { productId, store } = await req.json();
  await db().from("affiliate_clicks").insert({ product_id: productId, store });
  return NextResponse.json({ ok: true });
}
