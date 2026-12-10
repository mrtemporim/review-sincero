import { geminiFetch } from "./geminiFetch";
import { z } from "zod";

const MIN_QUOTES_PER_ITEM = 2;

const Item = z.object({
  titulo: z.string(),
  descricao: z.string(),
  quote_ids: z.array(z.string()).default([]),
  keywords: z.array(z.string()).max(4).default([]),
});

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

function filterWeakItems(rawList: unknown): unknown[] {
  if (!Array.isArray(rawList)) return [];
  return rawList.filter((it) => {
    if (!it || typeof it !== "object") return false;
    const qIds = (it as { quote_ids?: unknown }).quote_ids;
    if (!Array.isArray(qIds)) return false;
    const uniqueIds = new Set(qIds.filter((x): x is string => typeof x === "string" && x.trim().length > 0));
    return uniqueIds.size >= MIN_QUOTES_PER_ITEM;
  });
}

export const Summary = z.preprocess((raw) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  return {
    ...obj,
    alertas_cronicos: filterWeakItems(obj.alertas_cronicos),
    elogios: filterWeakItems(obj.elogios),
    controversias: filterWeakItems(obj.controversias),
  };
}, z.object({
  alertas_cronicos: z.array(Item).default([]),
  elogios: z.array(Item).default([]),
  controversias: z.array(Item).default([]),
  limitacoes: z.preprocess((v) => (v == null ? "" : String(v)), z.string()).default(""),
  quote_keywords: QuoteKeywordsSchema,
}));

export type SummaryT = z.infer<typeof Summary> & { translations?: Record<string, string> };

const PROMPT = `Voce analisa comentarios de YouTube em reviews de um produto. Cada comentario tem um id (c1, c2...).
1. Ignore perguntas, elogios ao video/youtuber, spam e comentarios vazios sem opiniao sobre o produto.
2. Considere relatos de quem comprou/usou E criticas ou observacoes praticas recorrentes dos usuarios sobre o produto (desempenho, bateria, aquecimento, camera, tela, acabamento, preco, falta de acessorios, armazenamento, durabilidade).
3. Agrupe em:
  - alertas_cronicos: problemas, defeitos, pontos fracos, limitacoes praticas, falta de recursos/acessorios, custo-beneficio ruim ou decepcoes citadas nos comentarios. Separe cada problema distinto em seu proprio item (nao junte defeitos diferentes no mesmo titulo) para cobrir todos os pontos negativos relevantes que tiverem respaldo nos comentarios.
  - elogios: pontos positivos confirmados na pratica ou destacados pelos usuarios.
  - controversias: opinioes divididas ou contraditorias entre usuarios.
4. Para cada item, preencha "keywords" com 1 a 3 palavras-chave curtas (1 ou 2 palavras cada, ex.: "bateria", "aquecimento", "camera", "tela", "carregador", "preco", "fixacao", "projecao") extraidas diretamente do que os comentarios desse item mencionam.
5. No nivel raiz do JSON, em "quote_keywords", associe CADA cid citado em quote_ids a APENAS UMA palavra-chave principal (ex.: {"c1": ["Bateria"], "c2": ["Carregador"]}), NUNCA colocando o mesmo cid em duas palavras-chave diferentes. Um mesmo cid pode ser citado em dois itens diferentes se o comentario realmente falar de dois problemas distintos.
6. Ao escrever textos dentro do JSON, use aspas simples ('...') se precisar citar algo dentro de uma frase, nunca aspas duplas (") sem escapar.
Regras: use SOMENTE os comentarios fornecidos; nao invente; NAO use numeros, contagens ou percentuais; CADA item (em alertas_cronicos, elogios e controversias) SO pode ser criado se houver PELO MENOS 2 comentarios distintos ("quote_ids" com 2 ou mais ids existentes) falando sobre aquele ponto — nunca crie item com apenas 1 comentario; escreva em portugues do Brasil, tom neutro, sem afirmar nada como fato do site ("relatos indicam...").
Se houver poucos relatos, explique em "limitacoes".
Responda APENAS JSON com estas 5 chaves na raiz: {"alertas_cronicos":[{"titulo":"","descricao":"","quote_ids":[],"keywords":[]}],"elogios":[],"controversias":[],"limitacoes":"","quote_keywords":{}}`;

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
  if (!candidate) throw new Error("json_vazio");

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
      throw new Error("json_irrecuperavel");
    }
  }
}

export async function summarize(product: string, comments: { cid: string; text: string }[]): Promise<SummaryT> {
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
  const txt = j.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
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