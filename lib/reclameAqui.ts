import { z } from "zod";
import { db } from "./db";
import { geminiFetch } from "./geminiFetch";

export type ReclameAquiBrandReport =
  | {
      found: true;
      brandName: string;
      profileUrl: string;
      reputationLabel: string;
      score: string;
      afterSalesSummary: string;
      searchUrl: string;
    }
  | {
      found: false;
      productName: string;
      searchUrl: string;
    };

type BrandAnalysisResult = {
  found: boolean;
  brandName: string;
  profileUrl: string;
  reputationLabel: string;
  score: string;
  afterSalesSummary: string;
};

const BrandExtractionSchema = z.object({
  has_official_profile: z.boolean(),
  brand_name: z.string().max(60).default(""),
  profile_url: z.string().default(""),
  reputation_label: z.string().max(40).default(""),
  score: z.string().max(20).default(""),
  after_sales_summary: z.string().max(240).default(""),
});

const CACHE_TTL_DAYS = 30;

type Snippet = { title: string; snippet: string; url: string };

const KNOWN_BRANDS = [
  "Apple", "Samsung", "Xiaomi", "Motorola", "LG", "Sony", "Philips",
  "Britânia", "Philco", "Mondial", "Arno", "Electrolux", "Brastemp", "Consul",
  "Oster", "Cadence", "Mallory", "Wap", "Karcher", "Midea", "Gree", "Daikin",
  "Dell", "Lenovo", "Asus", "Acer", "HP", "Positivo", "Multilaser", "Multi",
  "JBL", "Edifier", "Logitech", "HyperX", "Razer", "Redragon", "Corsair",
  "Eudora", "O Boticário", "Natura", "Avon", "Nivea", "L'Oréal", "La Roche-Posay",
  "Garmin", "Amazfit", "Huawei", "Realme", "Poco", "Infinix", "TCL", "Hisense",
  "Caloi", "Sense", "Oggi", "Tramontina", "Stanley", "Nespresso", "Dolce Gusto",
];

function normalizeText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[ªº°]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function detectBrandCandidate(productName: string): { brand: string; brandKey: string } | null {
  const normProduct = normalizeText(productName).toLowerCase();

  for (const b of KNOWN_BRANDS) {
    const normBrand = normalizeText(b).toLowerCase();
    const regex = new RegExp(`(^|\\s)${normBrand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s|$)`, "i");
    if (regex.test(normProduct)) {
      return { brand: b, brandKey: normBrand.replace(/\s+/g, "-") };
    }
  }

  const firstWord = productName.trim().split(/\s+/)[0] ?? "";
  const normFirst = normalizeText(firstWord).toLowerCase();
  const genericPrefixes = new Set([
    "aspirador", "air", "airfryer", "fritadeira", "cafeteira", "liquidificador",
    "batedeira", "ventilador", "ar", "tv", "smart", "fone", "headset", "caixa",
    "mouse", "teclado", "monitor", "notebook", "celular", "smartphone", "tablet",
    "relogio", "smartwatch", "bicicleta", "patinete", "perfume", "colonia", "creme",
    "kit", "mini", "super", "pro", "ultra",
  ]);

  if (normFirst.length >= 3 && !genericPrefixes.has(normFirst) && !/\d/.test(normFirst)) {
    return { brand: firstWord, brandKey: normFirst };
  }

  return null;
}

function isValidRaProfileUrl(rawUrl: string): string {
  const u = String(rawUrl ?? "").trim();
  if (!u) return "";
  try {
    const parsed = new URL(u);
    const isRa =
      parsed.hostname === "www.reclameaqui.com.br" ||
      parsed.hostname === "reclameaqui.com.br";
    if (!isRa || parsed.protocol !== "https:") return "";
    if (!parsed.pathname.startsWith("/empresa/")) return "";
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return "";
    return `https://www.reclameaqui.com.br/empresa/${parts[1]}/`;
  } catch {
    return "";
  }
}

async function runSerper(query: string): Promise<Snippet[]> {
  const serperKey = process.env.SERPER_API_KEY?.trim();
  if (!serperKey) return [];

  try {
    const res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "X-API-KEY": serperKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ q: query, gl: "br", hl: "pt-br", num: 8 }),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.organic ?? [])
      .map((r: any) => ({
        title: String(r.title ?? ""),
        snippet: String(r.snippet ?? ""),
        url: String(r.link ?? ""),
      }))
      .filter((s: Snippet) => s.url && (s.title || s.snippet));
  } catch {
    return [];
  }
}

async function scrapeProfileText(profileUrl: string): Promise<string> {
  const serperKey = process.env.SERPER_API_KEY?.trim();
  if (!serperKey) return "";

  try {
    const res = await fetch("https://scrape.serper.dev", {
      method: "POST",
      headers: {
        "X-API-KEY": serperKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url: profileUrl }),
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return "";
    const payload = await res.json();
    return String(payload.text ?? "").replace(/\s+/g, " ").slice(0, 3500);
  } catch {
    return "";
  }
}

async function analyzeBrandData(
  brandCandidate: string,
  profileSnippets: Snippet[],
  warrantySnippets: Snippet[],
  scrapedProfileText: string
): Promise<BrandAnalysisResult | null> {
  const validProfiles = profileSnippets
    .map((s) => ({ ...s, cleanUrl: isValidRaProfileUrl(s.url) }))
    .filter((s) => Boolean(s.cleanUrl));

  if (validProfiles.length === 0) {
    return {
      found: false,
      brandName: "",
      profileUrl: "",
      reputationLabel: "",
      score: "",
      afterSalesSummary: "",
    };
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      found: true,
      brandName: brandCandidate,
      profileUrl: validProfiles[0].cleanUrl,
      reputationLabel: "",
      score: "",
      afterSalesSummary: "",
    };
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const prompt = [
    `Você analisa a reputação oficial da marca "${brandCandidate}" no Reclame Aqui e o comportamento dela no pós-venda (garantia/assistência).`,
    `Regras estritas:`,
    `- Confirme se existe página oficial (/empresa/...) da fabricante "${brandCandidate}" (não confunda com lojas revendedoras).`,
    `- Só preencha "reputation_label" (ex.: "RA1000", "Ótimo", "Bom", "Regular", "Ruim", "Não Recomendada") e "score" (ex.: "7.8/10") se houver indicação explícita da nota/selo ATUAL da marca. CUIDADO: ignore listas de legenda do site que listam todas as categorias juntas ("RA1000 Ótimo Bom Regular Ruim Não Recomendada"). Se a nota/selo atual não estiver explícita, deixe "".`,
    `- Em "after_sales_summary", escreva UMA frase curta e objetiva (máximo 160 caracteres) resumindo como costuma ser o atendimento de garantia/assistência técnica dessa marca com base nos trechos abaixo.`,
    ``,
    `Perfis indexados:`,
    ...validProfiles.slice(0, 5).map(
      (s, i) => `[P${i + 1}] ${s.title} — ${s.snippet.replace(/\s+/g, " ").slice(0, 260)} | URL: ${s.cleanUrl}`
    ),
    ``,
    scrapedProfileText ? `Texto extraído da página do perfil:\n${scrapedProfileText}\n` : "",
    `Trechos sobre garantia e assistência:`,
    ...warrantySnippets.slice(0, 6).map(
      (s, i) => `[G${i + 1}] ${s.title} — ${s.snippet.replace(/\s+/g, " ").slice(0, 240)}`
    ),
  ].join("\n");

  try {
    const res = await geminiFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              has_official_profile: { type: "BOOLEAN" },
              brand_name: { type: "STRING" },
              profile_url: { type: "STRING" },
              reputation_label: { type: "STRING" },
              score: { type: "STRING" },
              after_sales_summary: { type: "STRING" },
            },
            required: [
              "has_official_profile",
              "brand_name",
              "profile_url",
              "reputation_label",
              "score",
              "after_sales_summary",
            ],
          },
          temperature: 0.1,
          maxOutputTokens: 500,
        },
      }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
    const parsed = BrandExtractionSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;

    if (!parsed.data.has_official_profile) {
      return {
        found: false,
        brandName: "",
        profileUrl: "",
        reputationLabel: "",
        score: "",
        afterSalesSummary: "",
      };
    }

    const cleanProfile =
      isValidRaProfileUrl(parsed.data.profile_url) || validProfiles[0].cleanUrl;

    return {
      found: true,
      brandName: parsed.data.brand_name.trim() || brandCandidate,
      profileUrl: cleanProfile,
      reputationLabel: parsed.data.reputation_label.trim(),
      score: parsed.data.score.trim(),
      afterSalesSummary: parsed.data.after_sales_summary.trim(),
    };
  } catch {
    return null;
  }
}

export async function getReclameAquiBrandReport(
  productName: string
): Promise<ReclameAquiBrandReport> {
  const searchUrl = `https://www.reclameaqui.com.br/busca/?q=${encodeURIComponent(
    normalizeText(productName)
  )}`;

  const candidate = detectBrandCandidate(productName);
  if (!candidate) {
    return { found: false, productName, searchUrl };
  }

  const d = db();
  const nowIso = new Date().toISOString();

  try {
    const { data: cached } = await d
      .from("reclame_aqui_brand_cache")
      .select("data, expires_at")
      .eq("brand_key", candidate.brandKey)
      .gt("expires_at", nowIso)
      .maybeSingle();

    if (cached?.data && typeof cached.data === "object") {
      const c = cached.data as Record<string, unknown>;
      if (c.found === true && typeof c.profileUrl === "string" && c.profileUrl) {
        return {
          found: true,
          brandName: String(c.brandName || candidate.brand),
          profileUrl: c.profileUrl,
          reputationLabel: String(c.reputationLabel || ""),
          score: String(c.score || ""),
          afterSalesSummary: String(c.afterSalesSummary || ""),
          searchUrl,
        };
      }
      if (c.found === false) {
        return { found: false, productName, searchUrl };
      }
    }
  } catch {}

  const [profileSnippets, warrantySnippets] = await Promise.all([
    runSerper(`site:reclameaqui.com.br/empresa "${candidate.brand}"`),
    runSerper(
      `site:reclameaqui.com.br "${candidate.brand}" (garantia OR "assistencia tecnica" OR troca)`
    ),
  ]);

  const firstProfileUrl = profileSnippets
    .map((s) => isValidRaProfileUrl(s.url))
    .find(Boolean);

  const scrapedText = firstProfileUrl ? await scrapeProfileText(firstProfileUrl) : "";

  const analyzed = await analyzeBrandData(
    candidate.brand,
    profileSnippets,
    warrantySnippets,
    scrapedText
  );

  if (analyzed) {
    try {
      const expiresAt = new Date(Date.now() + CACHE_TTL_DAYS * 864e5).toISOString();
      await d.from("reclame_aqui_brand_cache").upsert(
        {
          brand_key: candidate.brandKey,
          data: analyzed,
          updated_at: nowIso,
          expires_at: expiresAt,
        },
        { onConflict: "brand_key" }
      );
    } catch {}
  }

  if (!analyzed || !analyzed.found) {
    return { found: false, productName, searchUrl };
  }

  return {
    found: true,
    brandName: analyzed.brandName,
    profileUrl: analyzed.profileUrl,
    reputationLabel: analyzed.reputationLabel,
    score: analyzed.score,
    afterSalesSummary: analyzed.afterSalesSummary,
    searchUrl,
  };
}