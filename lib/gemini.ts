import { geminiFetch } from "./geminiFetch";
import { z } from "zod";

const Item = z.object({
  titulo: z.string(),
  descricao: z.string(),
  quote_ids: z.array(z.string()).min(1),
  keywords: z.array(z.string()).max(4).default([]),
});

const TranslationsSchema = z.preprocess((val) => {
  if (!val || typeof val !== "object" || Array.isArray(val)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (typeof v === "string" && v.trim()) {
      out[k] = v;
    }
  }
  return out;
}, z.record(z.string(), z.string())).default({});

const QuoteKeywordsSchema = z.preprocess((val) => {
  if (!val || typeof val !== "object" || Array.isArray(val)) return {};
  const out: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (Array.isArray(v)) {
      const cleanArr = v.filter((x): x is string => typeof x === "string" && x.trim().length > 0);
      if (cleanArr.length > 0) out[k] = cleanArr;
    } else if (typeof v === "string" && v.trim()) {
      out[k] = [v.trim()];
    }
  }
  return out;
}, z.record(z.string(), z.array(z.string()))).default({});

export const Summary = z.preprocess((raw) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const obj = { ...(raw as Record<string, unknown>) };

  // Se o modelo aninhar quote_keywords dentro de translations, resgata para a raiz
  if (
    obj.translations &&
    typeof obj.translations === "object" &&
    !Array.isArray(obj.translations)
  ) {
    const tr = { ...(obj.translations as Record<string, unknown>) };
    if (tr.quote_keywords && typeof tr.quote_keywords === "object") {
      if (!obj.quote_keywords || typeof obj.quote_keywords !== "object") {
        obj.quote_keywords = tr.quote_keywords;
      }
      delete tr.quote_keywords;
      obj.translations = tr;
    }
  }

  return obj;
}, z.object({
  alertas_cronicos: z.array(Item).default([]),
  elogios: z.array(Item).default([]),
  controversias: z.array(Item).default([]),
  limitacoes: z.preprocess((v) => (v == null ? "" : String(v)), z.string()).default(""),
  translations: TranslationsSchema,
  quote_keywords: QuoteKeywordsSchema,
}));

export type SummaryT = z.infer<typeof Summary>;

const PROMPT = `Voce analisa comentarios de YouTube em reviews de um produto. Cada comentario tem um id (c1, c2...).
1. Ignore perguntas, elogios ao video/youtuber, spam, hype e comentarios que nao sejam relato de quem comprou/usou.
2. Considere apenas relatos de posse e uso real.
3. Agrupe em:
   - alertas_cronicos: problemas, defeitos, pontos fracos, limitacoes, arrependimentos ou decepcoes citados por quem comprou/usou. Extraia o maximo de problemas distintos e comentarios reais que existirem nos relatos, sem resumir tudo em apenas 1 ou 2 pontos se houver mais criticas.
   - elogios: pontos positivos confirmados na pratica.
   - controversias: opinioes divididas ou contraditorias entre usuarios.
4. Para cada item, preencha "keywords" com 1 a 3 palavras-chave curtas (1 ou 2 palavras cada, ex.: "bateria", "aquecimento", "camera", "tela", "docura", "calor", "fixacao", "projecao") extraidas diretamente do que os comentarios desse item mencionam.
5. No nivel raiz do JSON, em "quote_keywords", associe CADA cid citado em quote_ids a APENAS UMA palavra-chave principal (ex.: {"c1": ["Calor"], "c2": ["Docura"]}), NUNCA colocando o mesmo cid em duas palavras-chave diferentes.
6. No nivel raiz do JSON, em "translations", inclua a traducao fiel e natural para portugues do Brasil de TODO cid citado em quote_ids cujo texto original NAO esteja em portugues (ex.: {"c3": "texto traduzido..."}).
7. Ao escrever textos dentro do JSON, use aspas simples ('...') se precisar citar algo dentro de uma frase, nunca aspas duplas (") sem escapar.
Regras: use SOMENTE os comentarios fornecidos; nao invente; NAO use numeros, contagens ou percentuais; cada item precisa de quote_ids com ids existentes; escreva em portugues do Brasil, tom neutro, sem afirmar nada como fato do site ("relatos indicam...").
Se houver poucos relatos, explique em "limitacoes".
Responda APENAS JSON com estas 6 chaves na raiz: {"alertas_cronicos":[{"titulo":"","descricao":"","quote_ids":[],"keywords":[]}],"elogios":[],"controversias":[],"limitacoes":"","translations":{},"quote_keywords":{}}`;

function sanitizeJsonCandidate(raw: string): string {
  let s = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ")
    .trim();

  const start = s.indexOf("{");
  if (start === -1) return "";
  s = s.slice(start);

  const end = s.lastIndexOf("}");
  if (end !== -1) {
    s = s.slice(0, end + 1);
  }

  return s.replace(/,\s*([}\]])/g, "$1");
}

function extractJson(raw: string): unknown {
  const candidate = sanitizeJsonCandidate(raw);
  if (!candidate) return {};

  try {
    return JSON.parse(candidate);
  } catch {
    let fixed = candidate;
    let inStr = false;
    let esc = false;
    const stack: string[] = [];

    for (let i = 0; i < fixed.length; i++) {
      const ch = fixed[i];
      if (esc) {
        esc = false;
        continue;
      }
      if (ch === "\\") {
        esc = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        continue;
      }
      if (!inStr) {
        if (ch === "{") stack.push("}");
        else if (ch === "[") stack.push("]");
        else if (ch === "}" || ch === "]") {
          if (stack[stack.length - 1] === ch) stack.pop();
        }
      }
    }

    if (inStr) fixed += '"';
    fixed = fixed.replace(/,\s*([}\]])/g, "$1").replace(/,\s*$/, "");
    while (stack.length > 0) {
      fixed += stack.pop();
    }

    try {
      return JSON.parse(fixed);
    } catch {
      console.error("EXTRACT JSON IRRECUPERAVEL:", raw.slice(0, 600));
      return {};
    }
  }
}

export async function summarize(product: string, comments: { cid: string; text: string }[]) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY ausente");

  const body = {
    contents: [
      {
        parts: [
          {
            text:
              `${PROMPT}\n\nProduto: ${product}\n\nComentarios:\n` +
              comments.map((c) => `[${c.cid}] ${c.text.replace(/\s+/g, " ").slice(0, 2000)}`).join("\n"),
          },
        ],
      },
    ],
    generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
  };

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const r = await geminiFetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error("gemini " + r.status);
  const j = await r.json();
  const txt = j.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
  return Summary.parse(extractJson(txt));
}

export async function translateCommentsToPt(
  items: { cid: string; text: string }[]
): Promise<Record<string, string>> {
  if (items.length === 0) return {};
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return {};

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const prompt =
    `Traduza cada comentario abaixo para portugues do Brasil de forma fiel e natural. ` +
    `Se algum ja estiver em portugues, repita o texto original. ` +
    `Use aspas simples (') dentro das frases para nao quebrar o JSON. ` +
    `Responda APENAS JSON no formato {"c1":"traducao..."}:\n\n` +
    items.map((c) => `[${c.cid}] ${c.text.replace(/\s+/g, " ").slice(0, 1500)}`).join("\n");

  try {
    const r = await geminiFetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
      }),
    });
    if (!r.ok) return {};
    const j = await r.json();
    const txt = j.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
    const parsed = extractJson(txt);
    if (!parsed || typeof parsed !== "object") return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) out[k] = v.trim();
    }
    return out;
  } catch {
    return {};
  }
}