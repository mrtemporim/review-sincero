import { NextResponse } from "next/server";
import { createHash } from "crypto";
import { db } from "@/lib/db";
import { normalize } from "@/lib/normalize";
import { classify } from "@/lib/classify";
import { hasSearchQuota, processJob } from "@/lib/pipeline";

export const maxDuration = 60;

const BLOCK = /(porn|sexo|xxx|p[eê]nis|nudes?\b)/i;
const EX = "Ex.: TCL 55P7K, Samsung Galaxy A55, JBL Tune 520BT.";
const bad = (error: string, message: string, status = 422, extra: object = {}) =>
  NextResponse.json({ error, message, ...extra }, { status });

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const text = String(body.q ?? "").trim().replace(/\s+/g, " ");
  if (text.length < 2 || text.length > 80 || !/[a-zA-ZÀ-ú]/.test(text) || BLOCK.test(text))
    return bad("invalid", `Digite a marca e o modelo de um produto. ${EX}`);

  const d = db();
  const { key } = normalize(text);
  let productId: string | null = null;

  const { data: al } = await d.from("query_aliases").select("product_id").eq("query_key", key).maybeSingle();
  if (al) {
    productId = al.product_id;
  } else {
    let c;
    try {
      c = await classify(text);
    } catch (err) {
      console.error("ERRO CLASSIFY:", err);
      return bad("unavailable", "Não conseguimos validar a busca agora. Tente de novo em instantes.", 502);
    }

    if (c.status === "invalid")
      return bad("invalid", `Isso não parece ser um produto. Digite a marca e o modelo. ${EX}`);

    if (c.status === "missing_model") {
      let sug: { slug: string; name: string }[] = [];
      if (c.sub !== "outros") {
        const r = await d
          .from("products")
          .select("slug,name,analyses!inner(id)")
          .eq("category_sub", c.sub)
          .order("request_count", { ascending: false })
          .limit(5);
        sug = (r.data ?? []).map((s) => ({ slug: s.slug, name: s.name }));
      }
      return bad("missing_model", `Favor digitar também o modelo do produto. ${EX}`, 422, { suggestions: sug });
    }

    // Se vier missing_brand: só bloqueia se for um código solto de 1 palavra (ex.: "55P7K").
    // Se tiver >= 2 palavras (ex.: "V9 Max Bike"), segue como produto sem marca única definida.
    const isUnbrandedProduct = c.status === "missing_brand";
    if (isUnbrandedProduct) {
      const words = text.split(/\s+/).filter(Boolean);
      if (words.length < 2) {
        return bad("missing_brand", `Favor digitar também o nome da marca. ${EX}`);
      }
    }

    const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
    const ipHash = createHash("sha256").update(ip + (process.env.CRON_SECRET ?? "")).digest("hex").slice(0, 32);
    const since = new Date(Date.now() - 864e5).toISOString();

    const brandValue = isUnbrandedProduct ? "" : (c.brand ?? "").trim();
    const modelValue = (c.model || text).trim();
    const ident = [brandValue, modelValue].filter(Boolean).join(" ") || text;

    const { key: ckey, slug } = normalize(ident);
    if (!ckey) return bad("invalid", `Digite a marca e o modelo de um produto. ${EX}`);

    // Roda checagem de limite diário e busca de produto existente em paralelo
    const [{ count }, { data: existingProd }] = await Promise.all([
      d.from("new_search_log").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gt("created_at", since),
      d.from("products").select("id").eq("query_key", ckey).maybeSingle(),
    ]);

    if ((count ?? 0) >= 10)
      return bad("limit", "Você atingiu o limite de novas análises por hoje. Volte amanhã ou escolha um produto já analisado.", 429);

    let p = existingProd;
    if (!p) {
      const displayName = (
        isUnbrandedProduct ? (c.canonical_name || text) : (c.canonical_name || ident)
      ).slice(0, 100);

      const ins = await d
        .from("products")
        .insert({
          slug,
          name: displayName,
          query_key: ckey,
          brand: brandValue || "Sem marca",
          model: modelValue,
          category_group: c.group,
          category_sub: c.sub,
        })
        .select("id")
        .single();
      if (ins.error) console.error("ERRO SUPABASE:", ins.error);
      p = ins.data;
    }
    if (!p) return bad("server", "Erro ao salvar o produto. Tente de novo.", 500);

    await Promise.all([
      d.from("new_search_log").insert({ ip_hash: ipHash }),
      d.from("query_aliases").upsert([
        { query_key: key, product_id: p.id },
        { query_key: ckey, product_id: p.id },
      ]),
    ]);

    productId = p.id;
  }

  const { data: p } = await d.from("products").select("*").eq("id", productId!).single();
  if (!p) return bad("server", "Produto não encontrado.", 500);

  const nowIso = new Date().toISOString();

  // Atualiza contador, checa análise válida e busca job ativo em paralelo
  const [, { data: a }, { data: activeJob }] = await Promise.all([
    d.from("products").update({ request_count: (p.request_count ?? 0) + 1 }).eq("id", p.id),
    d.from("analyses").select("id").eq("product_id", p.id).gt("expires_at", nowIso).maybeSingle(),
    d.from("search_jobs").select("*").eq("product_id", p.id).in("status", ["pending", "running"]).maybeSingle(),
  ]);

  if (a) return NextResponse.json({ status: "ready", slug: p.slug });

  let job = activeJob;
  if (!job) {
    const { data: created } = await d.from("search_jobs").insert({ product_id: p.id }).select().single();
    job = created;
  }

  if (job?.status === "pending" && (await hasSearchQuota())) {
    await processJob(job.id);
    const { data: done } = await d.from("analyses").select("id").eq("product_id", p.id).gt("expires_at", nowIso).maybeSingle();
    if (done) return NextResponse.json({ status: "ready", slug: p.slug });
  }

  return NextResponse.json({ status: "queued", slug: p.slug });
}