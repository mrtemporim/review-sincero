import { db } from "./db";

const BUCKET = "product-images";

const HEADERS = {
  "User-Agent": "ReviewSinceroBot/1.0 (contact@example.com)",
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
    if (!res.ok) return null;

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
  } catch {
    return null;
  }
}

async function findGoogleCseCandidates(productName: string): Promise<string[]> {
  const key = process.env.GOOGLE_CSE_KEY?.trim();
  const cx = process.env.GOOGLE_CSE_CX?.trim();
  if (!key || !cx) return [];

  try {
    const query = `"${productName}" produto -review -unboxing -usado -capinha -pelicula`;
    const params = new URLSearchParams({
      key,
      cx,
      q: query,
      searchType: "image",
      imgType: "photo",
      num: "6",
      safe: "active",
      gl: "br",
      hl: "pt",
    });

    const res = await fetch(`https://www.googleapis.com/customsearch/v1?${params.toString()}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];

    const data = await res.json();
    const items: { link?: string; image?: { thumbnailLink?: string } }[] = data.items ?? [];
    const urls: string[] = [];

    for (const item of items) {
      if (item.link && /^https?:\/\//i.test(item.link)) urls.push(item.link);
      if (item.image?.thumbnailLink && /^https?:\/\//i.test(item.image.thumbnailLink)) {
        urls.push(item.image.thumbnailLink);
      }
    }

    return Array.from(new Set(urls));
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

    const wikiUrl = await findWikimediaImage(productName);
    const cseUrls = await findGoogleCseCandidates(productName);
    const candidates = Array.from(new Set([wikiUrl, ...cseUrls].filter((u): u is string => Boolean(u))));

    if (!candidates.length) return null;

    for (const sourceUrl of candidates) {
      try {
        const imgRes = await fetch(sourceUrl, {
          headers: HEADERS,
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
        if (buffer.byteLength < 2048 || buffer.byteLength > 5 * 1024 * 1024) continue;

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