import { db } from "./db";
import { searchVideos, fetchComments, prefilter, deepLink } from "./youtube";
import { summarize, translateCommentsToPt } from "./gemini";
import { ensureProductImage } from "./productImage";

const TTL_DAYS = 7;
const MAX_CHARS = 2000;
const PROMPT_COMMENT_MAX_CHARS = 1200;
const MAX_COMMENTS = 80;
const QUOTE_LIMIT_PER_ITEM = 12;
const MIN_QUOTES_PER_ITEM = 2;
const MAX_EXTRA_TRANSLATIONS = 16;
const MIN_VIDEOS_SHOWN = 3;

function fullText(t: string) {
  const s = t.trim().replace(/\s+/g, " ");
  if (s.length <= MAX_CHARS) return s;
  const cut = s.slice(0, MAX_CHARS);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return (end > MAX_CHARS * 0.5 ? cut.slice(0, end + 1) : cut) + " […]";
}

function needsPortugueseTranslation(text: string): boolean {
  const cleaned = text.trim();
  if (!cleaned) return false;

  const hasPtDiacritics = /[ãõçáéíóúâêôà]/i.test(cleaned);
  const ptWords = /\b(que|nao|não|muito|com|para|uma|tem|mais|mas|bom|boa|cheiro|fixacao|fixação|projecao|projeção|perfume|uso|dia|dias|pele|comprei|recomendo|excelente|otimo|ótimo|horrivel|terrivel|enjoativo|doce)\b/i.test(cleaned);
  if (hasPtDiacritics || ptWords) return false;

  return true;
}

function interleaveByVideo<T extends { videoId: string }>(items: T[], limit: number): T[] {
  const buckets = new Map<string, T[]>();
  for (const item of items) {
    const list = buckets.get(item.videoId) ?? [];
    list.push(item);
    buckets.set(item.videoId, list);
  }

  const queues = Array.from(buckets.values());
  const out: T[] = [];
  let added = true;

  while (out.length < limit && added) {
    added = false;
    for (const q of queues) {
      if (out.length >= limit) break;
      const next = q.shift();
      if (next) {
        out.push(next);
        added = true;
      }
    }
  }

  return out;
}

export async function hasSearchQuota() {
  const { data } = await db().rpc("bump_search_quota", { lim: Number(process.env.DAILY_SEARCH_LIMIT ?? 95) });
  return data === true;
}

export async function runAnalysis(productId: string, name: string) {
  const videos = await searchVideos(name, 6);
  if (videos.length < 2) throw new Error("poucos comentarios");
  const all = (await Promise.all(videos.map((v: { id: string }) => fetchComments(v.id)))).flat();
  const filtered = prefilter(all);
  const kept = interleaveByVideo(filtered, MAX_COMMENTS);
  if (kept.length < 5) throw new Error("poucos comentarios");

  const idx = kept.map((c, i) => ({ ...c, cid: "c" + (i + 1) }));
  const promptComments = idx.map(c => ({
    cid: c.cid,
    text: c.text.replace(/\s+/g, " ").slice(0, PROMPT_COMMENT_MAX_CHARS),
  }));

  // Roda a sumarização e a busca da imagem do produto em paralelo
  const videoThumbs = videos.map((v: { thumb?: string }) => v.thumb ?? "");
  const [sum] = await Promise.all([
    summarize(name, promptComments),
    ensureProductImage(productId, name, videoThumbs).catch(() => null),
  ]);

  const byId = new Map(idx.map(c => [c.cid, c]));
  const allCitedIds = new Set<string>();
  for (const list of [sum.alertas_cronicos, sum.elogios, sum.controversias]) {
    for (const it of list) {
      const validIds = Array.from(new Set(it.quote_ids.filter(id => byId.has(id)))).slice(0, QUOTE_LIMIT_PER_ITEM);
      if (validIds.length < MIN_QUOTES_PER_ITEM) continue;
      for (const q of validIds) {
        allCitedIds.add(q);
      }
    }
  }

  const translations: Record<string, string> = { ...(sum.translations ?? {}) };
  const missingTranslations: { cid: string; text: string }[] = [];
  for (const cid of allCitedIds) {
    if (missingTranslations.length >= MAX_EXTRA_TRANSLATIONS) break;
    const c = byId.get(cid)!;
    const existing = translations[cid]?.trim();
    if (!existing && needsPortugueseTranslation(c.text)) {
      missingTranslations.push({ cid, text: c.text });
    }
  }
  if (missingTranslations.length > 0) {
    const extra = await translateCommentsToPt(missingTranslations);
    for (const [cid, tr] of Object.entries(extra)) {
      if (tr && tr.trim()) translations[cid] = tr.trim();
    }
  }

  const quotes: Record<string, { excerpt: string; link: string; translated?: boolean }> = {};
  const citedVideoIds = new Set<string>();

  const clean = (items: typeof sum.elogios) =>
    items
      .map(it => {
        const ids = Array.from(new Set(it.quote_ids.filter(q => byId.has(q)))).slice(0, QUOTE_LIMIT_PER_ITEM);
        if (ids.length < MIN_QUOTES_PER_ITEM) return null;
        ids.forEach(q => {
          const c = byId.get(q)!;
          citedVideoIds.add(c.videoId);
          const translatedText = translations[q]?.trim();
          const wasTranslated = Boolean(translatedText && translatedText.toLowerCase() !== c.text.trim().toLowerCase());
          quotes[q] = {
            excerpt: fullText(wasTranslated ? translatedText! : c.text),
            link: deepLink(c.videoId, c.id),
            ...(wasTranslated ? { translated: true } : {}),
          };
        });
        return { ...it, quote_ids: ids };
      })
      .filter((it): it is NonNullable<typeof it> => it !== null);

  const alertas_cronicos = clean(sum.alertas_cronicos);
  const elogios = clean(sum.elogios);
  const controversias = clean(sum.controversias);
  if (alertas_cronicos.length === 0 && elogios.length === 0 && controversias.length === 0) {
    throw new Error("analise_vazia_sem_citacoes");
  }

  const candidateVideoIds = Array.from(new Set(kept.map(c => c.videoId)));
  const minCount = Math.min(MIN_VIDEOS_SHOWN, candidateVideoIds.length);
  const selectedVideoIds = new Set<string>(citedVideoIds);

  for (const vid of candidateVideoIds) {
    if (selectedVideoIds.size >= minCount) break;
    selectedVideoIds.add(vid);
  }

  const orderedVideos = videos.filter((v: { id: string }) => selectedVideoIds.has(v.id));

  const summary = {
    alertas_cronicos,
    elogios,
    controversias,
    limitacoes: sum.limitacoes,
    quotes,
    quote_keywords: sum.quote_keywords ?? {},
    videos: orderedVideos,
  };

  const expires = new Date(Date.now() + TTL_DAYS * 864e5).toISOString();
  await db()
    .from("analyses")
    .upsert(
      {
        product_id: productId,
        summary_json: summary,
        model: process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite",
        generated_at: new Date().toISOString(),
        expires_at: expires,
      },
      { onConflict: "product_id" }
    );
}

export async function processJob(jobId: string) {
  const d = db();
  const { data: job } = await d
    .from("search_jobs")
    .select("id, attempts, products(id,name)")
    .eq("id", jobId)
    .single();
  if (!job) return;
  const p: any = job.products;
  const nextAttempt = job.attempts + 1;
  await d.from("search_jobs").update({ status: "running", attempts: nextAttempt }).eq("id", jobId);

  try {
    await runAnalysis(p.id, p.name);
    await d.from("search_jobs").update({ status: "done", finished_at: new Date().toISOString() }).eq("id", jobId);
  } catch (e: any) {
    const errMsg = String(e?.message ?? e);
    console.error("ERRO PIPELINE:", e);

    // Devolve a cota do dia já que a análise não foi concluída
    await d.rpc("refund_search_quota");

    // Sem base suficiente de comentários, encerra direto como "failed" sem reprocessar à toa
    const noRetry = errMsg === "poucos comentarios";
    const nextStatus = noRetry || nextAttempt >= 3 ? "failed" : "pending";

    await d
      .from("search_jobs")
      .update({
        status: nextStatus,
        error: errMsg,
        ...(nextStatus === "failed" ? { finished_at: new Date().toISOString() } : {}),
      })
      .eq("id", jobId);
  }
}