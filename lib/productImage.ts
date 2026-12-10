import { db } from "./db";
import { geminiFetch } from "./geminiFetch";

const BUCKET = "product-images";

const HEADERS = {
  "User-Agent": "DetectorDePubliBot/1.0 (https://detector-de-publi.vercel.app)",
  Accept: "application/json,image/*,*/*;q=0.8",
};

function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
}

async function isRelevantProductImage(
  productName: string,
  buffer: Buffer,
  mimeType: string,
  isVideoThumb = false
): Promise<boolean> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return true;

  const prompt = isVideoThumb
    ? `Esta thumbnail mostra um aparelho eletrônico, produto ou embalagem relacionado a "${productName}" (mesmo que haja uma pessoa apresentando o review ao lado)? Responda APENAS "SIM" ou "NAO".`
    : `Esta imagem mostra claramente o produto "${productName}" ou um produto muito semelhante da mesma linha/tipo (foto do produto ou do item em uso, sem ser logo genérico ou objeto sem relação)? Responda APENAS "SIM" ou "NAO".`;

  try {
    const model = getGeminiModel();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await geminiFetch(url, {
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
              { text: prompt },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn("IMG GEMINI HTTP ERRO:", productName, res.status, errText.slice(0, 200));
      return false;
    }

    const data = await res.json();
    const answer = String(data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "")
      .trim()
      .toUpperCase();

    console.log("IMG GEMINI:", productName, isVideoThumb ? "(thumb)" : "(acervo)", "->", answer || "(vazio)");
    return answer.startsWith("SIM");
  } catch (e) {
    console.warn("IMG GEMINI EXCEPTION:", productName, e);
    return false;
  }
}

async function findOpenverseCandidates(query: string, exact = true): Promise<string[]> {
  try {
    const params = new URLSearchParams({
      q: exact ? `"${query}"` : query,
      page_size: "6",
      mature: "false",
    });

    const res = await fetch(`https://api.openverse.org/v1/images/?${params.toString()}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.warn("IMG OPENVERSE HTTP:", query, res.status);
      return [];
    }

    const data = await res.json();
    const results: { url?: string; thumbnail?: string }[] = data.results ?? [];
    const urls: string[] = [];

    for (const item of results) {
      if (item.url && /^https?:\/\//i.test(item.url)) urls.push(item.url);
      if (item.thumbnail && /^https?:\/\//i.test(item.thumbnail)) urls.push(item.thumbnail);
    }

    return Array.from(new Set(urls));
  } catch (e) {
    console.warn("IMG OPENVERSE ERR:", query, e);
    return [];
  }
}

async function findWikimediaCandidates(query: string, exact = true): Promise<string[]> {
  try {
    const searchTerm = exact ? `"${query}" filetype:bitmap` : `${query} filetype:bitmap`;
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      origin: "*",
      generator: "search",
      gsrnamespace: "6",
      gsrsearch: searchTerm,
      gsrlimit: "5",
      prop: "imageinfo",
      iiprop: "url|mime|size",
    });

    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.warn("IMG WIKI HTTP:", query, res.status);
      return [];
    }

    const data = await res.json();
    const pages = Object.values((data?.query?.pages ?? {}) as Record<string, any>);
    const urls: string[] = [];

    for (const page of pages) {
      const info = page?.imageinfo?.[0];
      const rawUrl: string | undefined = info?.url;
      const mime: string = String(info?.mime ?? "").toLowerCase();
      const size: number = Number(info?.size ?? 0);

      if (
        rawUrl &&
        /^https?:\/\//i.test(rawUrl) &&
        mime.startsWith("image/") &&
        !mime.includes("svg") &&
        size >= 4000
      ) {
        urls.push(rawUrl.split("?")[0]);
      }
    }

    return Array.from(new Set(urls));
  } catch (e) {
    console.warn("IMG WIKI ERR:", query, e);
    return [];
  }
}

async function tryCandidates(
  productId: string,
  productName: string,
  candidates: string[],
  isVideoThumb = false,
  skipGeminiCheck = false
): Promise<string | null> {
  const supabase = db();

  for (const sourceUrl of candidates) {
    try {
      const imgRes = await fetch(sourceUrl, {
        headers: {
          "User-Agent": "DetectorDePubliBot/1.0 (https://detector-de-publi.vercel.app)",
          Referer: isVideoThumb ? "https://www.youtube.com/" : "https://commons.wikimedia.org/",
          Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        },
        signal: AbortSignal.timeout(5000),
      });
      if (!imgRes.ok) {
        console.warn("IMG FETCH HTTP:", sourceUrl, imgRes.status);
        continue;
      }

      const contentType = (imgRes.headers.get("content-type") ?? "").toLowerCase().split(";")[0].trim();
      if (!contentType.startsWith("image/") || contentType.includes("svg")) continue;

      const ext = contentType.includes("png")
        ? "png"
        : contentType.includes("webp")
          ? "webp"
          : "jpg";

      const buffer = Buffer.from(await imgRes.arrayBuffer());
      if (buffer.byteLength < 2048 || buffer.byteLength > 4 * 1024 * 1024) continue;

      if (!skipGeminiCheck) {
        const valid = await isRelevantProductImage(productName, buffer, contentType, isVideoThumb);
        if (!valid) continue;
      }

      const filePath = `${productId}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(filePath, buffer, {
          contentType,
          upsert: true,
        });

      if (uploadError) {
        console.warn("IMG UPLOAD ERRO:", uploadError.message);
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
        console.warn("IMG DB UPDATE ERRO:", dbError.message);
        return null;
      }

      console.log("IMG SALVA:", productName, publicUrl);
      return publicUrl;
    } catch (e) {
      console.warn("IMG CANDIDATE ERR:", sourceUrl, e);
      continue;
    }
  }

  return null;
}

export async function ensureProductImage(
  productId: string,
  productName: string,
  videoThumbs: string[] = []
): Promise<string | null> {
  try {
    const supabase = db();

    const { data: prod } = await supabase
      .from("products")
      .select("image_url, brand, category_sub")
      .eq("id", productId)
      .maybeSingle();

    if (prod?.image_url) return prod.image_url;

    const [ovExact, wkExact] = await Promise.all([
      findOpenverseCandidates(productName, true),
      findWikimediaCandidates(productName, true),
    ]);

    const exactCandidates = Array.from(new Set([...wkExact, ...ovExact])).slice(0, 6);
    console.log("IMG EXATA:", productName, { wiki: wkExact.length, openverse: ovExact.length });

    if (exactCandidates.length > 0) {
      const saved = await tryCandidates(productId, productName, exactCandidates, false, false);
      if (saved) return saved;
    }

    const brand = (prod?.brand || productName.split(/\s+/)[0] || "").trim();
    const subLabel =
      prod?.category_sub === "tvs"
        ? "television"
        : prod?.category_sub === "celulares"
          ? "smartphone"
          : prod?.category_sub === "fones"
            ? "headphones"
            : prod?.category_sub === "air-fryers"
              ? "air fryer"
              : "";

    const fallbackQueries = Array.from(
      new Set(
        [
          [brand, subLabel].filter(Boolean).join(" ").trim(),
          subLabel,
        ].filter((q) => q && q.toLowerCase() !== productName.toLowerCase())
      )
    );

    for (const fallbackQuery of fallbackQueries) {
      const [ovFb, wkFb] = await Promise.all([
        findOpenverseCandidates(fallbackQuery, false),
        findWikimediaCandidates(fallbackQuery, false),
      ]);
      const fbCandidates = Array.from(new Set([...wkFb, ...ovFb])).slice(0, 6);
      console.log("IMG FALLBACK:", fallbackQuery, { wiki: wkFb.length, openverse: ovFb.length });
      if (fbCandidates.length > 0) {
        const savedFb = await tryCandidates(productId, productName, fbCandidates, false, false);
        if (savedFb) return savedFb;
      }
    }

    const cleanThumbs = Array.from(
      new Set(videoThumbs.map((u) => String(u ?? "").trim()).filter((u) => /^https?:\/\//i.test(u)))
    ).slice(0, 6);

    if (cleanThumbs.length > 0) {
      console.log("IMG THUMBS:", productName, { count: cleanThumbs.length });
      const savedThumb = await tryCandidates(productId, productName, cleanThumbs, true, false);
      if (savedThumb) return savedThumb;

      // Último recurso para não deixar o card sem foto na interface
      console.log("IMG THUMB FALLBACK DIRETO:", productName);
      const savedDirectThumb = await tryCandidates(productId, productName, cleanThumbs.slice(0, 2), true, true);
      if (savedDirectThumb) return savedDirectThumb;
    }

    console.log("IMG SEM RESULTADO VALIDO:", productName);
    return null;
  } catch (err) {
    console.warn("IMG FATAL:", productName, err);
    return null;
  }
}