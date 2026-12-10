import { db } from "./db";

const BUCKET = "product-images";

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
};

async function getVqdToken(query: string): Promise<string | null> {
  const url = `https://duckduckgo.com/?q=${encodeURIComponent(query)}&ia=images&iax=images`;
  const res = await fetch(url, { headers: BROWSER_HEADERS, signal: AbortSignal.timeout(4500) });
  if (!res.ok) {
    console.warn("PRODUCT IMAGE DDG PAGE ERRO:", res.status);
    return null;
  }

  const html = await res.text();
  const match =
    html.match(/vqd=["']?([^"'&]+)["']?/i) ??
    html.match(/vqd=([a-zA-Z0-9_-]+)/);

  return match?.[1] ?? null;
}

async function findImageCandidates(query: string): Promise<string[]> {
  const vqd = await getVqdToken(query);
  if (!vqd) {
    console.warn("PRODUCT IMAGE: nao foi possivel obter token vqd para", query);
    return [];
  }

  const params = new URLSearchParams({
    l: "br-pt",
    o: "json",
    q: query,
    vqd,
    f: ",,,",
    p: "1",
  });

  const res = await fetch(`https://duckduckgo.com/i.js?${params.toString()}`, {
    headers: {
      ...BROWSER_HEADERS,
      Referer: "https://duckduckgo.com/",
      Accept: "application/json, text/javascript, */*; q=0.01",
    },
    signal: AbortSignal.timeout(4500),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.warn("PRODUCT IMAGE DDG JSON ERRO:", res.status, errText.slice(0, 200));
    return [];
  }

  const data = await res.json();
  const results: { image?: string; thumbnail?: string }[] = data.results ?? [];

  const urls: string[] = [];
  for (const r of results) {
    if (r.image && /^https?:\/\//i.test(r.image)) urls.push(r.image);
    if (r.thumbnail && /^https?:\/\//i.test(r.thumbnail)) urls.push(r.thumbnail);
    if (urls.length >= 10) break;
  }

  return Array.from(new Set(urls));
}

export async function ensureProductImage(productId: string, productName: string): Promise<string | null> {
  try {
    const query = `${productName} produto`;
    const candidates = await findImageCandidates(query);
    if (!candidates.length) {
      console.warn("PRODUCT IMAGE: nenhuma imagem encontrada para", productName);
      return null;
    }

    const supabase = db();

    for (const sourceUrl of candidates) {
      try {
        const imgRes = await fetch(sourceUrl, {
          headers: {
            "User-Agent": BROWSER_HEADERS["User-Agent"],
            Accept: "image/*,*/*;q=0.8",
          },
          signal: AbortSignal.timeout(4500),
        });
        if (!imgRes.ok) continue;

        const contentType = (imgRes.headers.get("content-type") ?? "").toLowerCase();
        if (!contentType.startsWith("image/") || contentType.includes("svg")) continue;

        const ext = contentType.includes("png")
          ? "png"
          : contentType.includes("webp")
            ? "webp"
            : "jpg";

        const buffer = Buffer.from(await imgRes.arrayBuffer());
        if (buffer.byteLength < 1024 || buffer.byteLength > 5 * 1024 * 1024) continue;

        const filePath = `${productId}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from(BUCKET)
          .upload(filePath, buffer, {
            contentType,
            upsert: true,
          });

        if (uploadError) {
          console.warn("PRODUCT IMAGE UPLOAD ERRO:", uploadError.message);
          return null;
        }

        const { data: publicUrlData } = supabase.storage
          .from(BUCKET)
          .getPublicUrl(filePath);

        const publicUrl = publicUrlData?.publicUrl ?? null;
        if (!publicUrl) return null;

        const { error: dbError } = await supabase
          .from("products")
          .update({ image_url: publicUrl })
          .eq("id", productId);

        if (dbError) {
          console.warn("PRODUCT IMAGE DB ERRO:", dbError.message);
          return null;
        }

        return publicUrl;
      } catch {
        continue;
      }
    }

    console.warn("PRODUCT IMAGE: nenhum candidato baixavel para", productName);
    return null;
  } catch (err) {
    console.warn("PRODUCT IMAGE EXCEPTION:", err);
    return null;
  }
}