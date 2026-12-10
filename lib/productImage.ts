import { db } from "./db";

const BUCKET = "product-images";

const HEADERS = {
  "User-Agent": "ReviewSinceroBot/1.0 (https://review-sincero-one.vercel.app)",
  Accept: "application/json,image/*,*/*;q=0.8",
};

async function isRelevantProductImage(
  productName: string,
  buffer: Buffer,
  mimeType: string
): Promise<boolean> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return true;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  inlineData: {
                    mimeType,
                    data: buffer.toString("base64"),
                  },
                },
                {
                  text: `Esta imagem mostra claramente o produto "${productName}" (foto do produto ou do item em uso)? Responda APENAS "SIM" ou "NAO".`,
                },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!res.ok) return false;
    const data = await res.json();
    const answer = String(data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "")
      .trim()
      .toUpperCase();

    return answer.startsWith("SIM");
  } catch {
    return false;
  }
}

async function findOpenverseCandidates(productName: string): Promise<string[]> {
  try {
    const params = new URLSearchParams({
      q: `"${productName}"`,
      page_size: "6",
      mature: "false",
    });

    const res = await fetch(`https://api.openverse.org/v1/images/?${params.toString()}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];

    const data = await res.json();
    const results: { url?: string; thumbnail?: string; title?: string }[] = data.results ?? [];
    const urls: string[] = [];

    for (const item of results) {
      if (item.url && /^https?:\/\//i.test(item.url)) urls.push(item.url);
      else if (item.thumbnail && /^https?:\/\//i.test(item.thumbnail)) urls.push(item.thumbnail);
    }

    return Array.from(new Set(urls));
  } catch {
    return [];
  }
}

async function findWikimediaCandidates(productName: string): Promise<string[]> {
  try {
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      origin: "*",
      generator: "search",
      gsrnamespace: "6",
      gsrsearch: `"${productName}" filetype:bitmap`,
      gsrlimit: "5",
      prop: "imageinfo",
      iiprop: "url|mime|size",
    });

    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];

    const data = await res.json();
    const pages = Object.values((data?.query?.pages ?? {}) as Record<string, any>);
    const urls: string[] = [];

    for (const page of pages) {
      const info = page?.imageinfo?.[0];
      const url: string | undefined = info?.url;
      const mime: string = String(info?.mime ?? "").toLowerCase();
      const size: number = Number(info?.size ?? 0);

      if (
        url &&
        /^https?:\/\//i.test(url) &&
        mime.startsWith("image/") &&
        !mime.includes("svg") &&
        size >= 4000
      ) {
        urls.push(url);
      }
    }

    return urls;
  } catch {
    return [];
  }
}

export async function ensureProductImage(productId: string, productName: string): Promise<string | null> {
  try {
    const supabase = db();

    const { data: existing } = await supabase
      .from("products")
      .select("image_url")
      .eq("id", productId)
      .maybeSingle();

    if (existing?.image_url) return existing.image_url;

    const [openverseUrls, wikiUrls] = await Promise.all([
      findOpenverseCandidates(productName),
      findWikimediaCandidates(productName),
    ]);

    const candidates = Array.from(new Set([...wikiUrls, ...openverseUrls])).slice(0, 5);
    if (!candidates.length) return null;

    for (const sourceUrl of candidates) {
      try {
        const imgRes = await fetch(sourceUrl, {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            Accept: "image/*,*/*;q=0.8",
          },
          signal: AbortSignal.timeout(4500),
        });
        if (!imgRes.ok) continue;

        const contentType = (imgRes.headers.get("content-type") ?? "").toLowerCase().split(";")[0].trim();
        if (!contentType.startsWith("image/") || contentType.includes("svg")) continue;

        const ext = contentType.includes("png")
          ? "png"
          : contentType.includes("webp")
            ? "webp"
            : "jpg";

        const buffer = Buffer.from(await imgRes.arrayBuffer());
        if (buffer.byteLength < 2048 || buffer.byteLength > 4 * 1024 * 1024) continue;

        const valid = await isRelevantProductImage(productName, buffer, contentType);
        if (!valid) continue;

        const filePath = `${productId}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from(BUCKET)
          .upload(filePath, buffer, {
            contentType,
            upsert: true,
          });

        if (uploadError) return null;

        const { data: publicUrlData } = supabase.storage
          .from(BUCKET)
          .getPublicUrl(filePath);

        const publicUrl = publicUrlData?.publicUrl ?? null;
        if (!publicUrl) return null;

        const { error: dbError } = await supabase
          .from("products")
          .update({ image_url: publicUrl })
          .eq("id", productId);

        if (dbError) return null;

        return publicUrl;
      } catch {
        continue;
      }
    }

    return null;
  } catch {
    return null;
  }
}