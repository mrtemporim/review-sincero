import { db } from "./db";

export async function listProducts(opts: { group?: string; sub?: string; limit?: number }) {
  let q = db().from("products").select("id,slug,name,image_url,category_group,category_sub,request_count,analyses!inner(id)")
    .order("request_count", { ascending: false }).limit(opts.limit ?? 24);
  if (opts.group) q = q.eq("category_group", opts.group);
  if (opts.sub) q = q.eq("category_sub", opts.sub);
  const { data } = await q;
  return data ?? [];
}
