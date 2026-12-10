import { db } from "./db";

const BUCKET = "product-images";

const HEADERS = {
  "User-Agent": "ReviewSinceroBot/1.0 (https://review-sincero-one.vercel.app)",
  Accept: "application/json,image/*,*/*;q=0.8",
};

async function findWikimediaImage(productName: string): Promise<string | null> {
  try {
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      origin: "*",
      generator: "search",
      gsrnamespace: "6",
      gsrsearch: `${productName} filetype:bitmap`,
      gsrlimit: "6",
      prop: "imageinfo",
      iiprop: "url|mime|size",
    });

    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.warn("WIKIMEDIA HTTP ERRO:", res.status);
      return null;
    }

    const data = await res.json();
    const pages = Object.values((data?.query?.pages ?? {}) as Record<string, any>);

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
        return url;
      }
    }

    return null;
  } catch (e) {
    console.warn("WIKIMEDIA EXCEPTION:", e);
    return null;
  }
}

async function findGoogleCseCandidates(productName: string): Promise<string[]> {
  const key = process.env.GOOGLE_CSE_KEY?.trim();
  const cx = process.env.GOOGLE_CSE_CX?.trim();
  if (!key || !cx) {
    console.warn("GOOGLE CSE: env ausente", { hasKey: Boolean(key), hasCx: Boolean(cx) });
    return [];
  }

  try {
    const query = `${productName} produto -review -unboxing -usado`;
    const params = new URLSearchParams({
      key,
      cx,
      q: query,
      searchType: "image",
      num: "6",
      safe: "active",
      gl: "br",
      hl: "pt",
    });

    const res = await fetch(`https://www.googleapis.com/customsearch/v1?${params.toString()}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      console.warn("GOOGLE CSE HTTP ERRO:", res.status, txt.slice(0, 300));
      return [];
    }

    const data = await res.json();
    const items: { link?: string; image?: { thumbnailLink?: string } }[] = data.items ?? [];
    console.log("GOOGLE CSE ITEMS:", productName, items.length);

    const urls: string[] = [];
    for (const item of items) {
      if (item.link && /^https?:\/\//i.test(item.link)) urls.push(item.link);
      if (item.image?.thumbnailLink && /^https?:\/\//i.test(item.image.thumbnailLink)) {
        urls.push(item.image.thumbnailLink);
      }
    }

    return Array.from(new Set(urls));
  } catch (e) {
    console.warn("GOOGLE CSE EXCEPTION:", e);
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

    const wikiUrl = await findWikimediaImage(productName);
    const cseUrls = await findGoogleCseCandidates(productName);
    const candidates = Array.from(new Set([wikiUrl, ...cseUrls].filter((u): u is string => Boolean(u))));

    console.log("PRODUCT IMAGE CANDIDATES:", productName, { wiki: Boolean(wikiUrl), cseCount: cseUrls.length });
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
        if (!imgRes.ok) {
          console.warn("IMAGE DOWNLOAD FAIL:", imgRes.status, sourceUrl.slice(0, 100));
          continue;
        }

        const contentType = (imgRes.headers.get("content-type") ?? "").toLowerCase();
        if (!contentType.startsWith("image/") || contentType.includes("svg")) continue;

        const ext = contentType.includes("png")
          ? "png"
          : contentType.includes("webp")
            ? "webp"
            : "jpg";

        const buffer = Buffer.from(await imgRes.arrayBuffer());
        if (buffer.byteLength < 2048 || buffer.byteLength > 5 * 1024 * 1024) continue;

        const filePath = `${productId}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from(BUCKET)
          .upload(filePath, buffer, {
            contentType,
            upsert: true,
          });

        if (uploadError) {
          console.warn("STORAGE UPLOAD ERRO:", uploadError.message);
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
          console.warn("DB UPDATE IMAGE ERRO:", dbError.message);
          return null;
        }

        console.log("PRODUCT IMAGE SAVED:", productName, publicUrl);
        return publicUrl;
      } catch (e) {
        console.warn("IMAGE FETCH EXCEPTION:", sourceUrl.slice(0, 80), e);
        continue;
      }
    }

    return null;
  } catch (err) {
    console.warn("PRODUCT IMAGE FATAL:", err);
    return null;
  }
}