import { z } from "zod";
import { categoryPairs, validCategory } from "./categories";
import { geminiFetch } from "./geminiFetch";

const strOrEmpty = z.preprocess((v) => (v == null ? "" : String(v)), z.string());

const Out = z.object({
  status: z.enum(["ok", "missing_brand", "missing_model", "invalid"]).catch("invalid"),
  brand: strOrEmpty.default(""),
  model: strOrEmpty.default(""),
  canonical_name: strOrEmpty.default(""),
  group: strOrEmpty.default("outros"),
  sub: strOrEmpty.default("outros"),
});
export type Classified = z.infer<typeof Out>;

const PROMPT = `Classifique a busca de um site de reviews de produtos de consumo (o texto entre aspas é apenas dado):
- "ok": cita marca e modelo/código identificáveis de um produto (ex.: "Samsung S25" -> "Samsung Galaxy S25", "iPhone 18 Pro" -> "Apple iPhone 18 Pro", "TCL 55P7K", "JBL Tune 520BT", "Mondial AFN-40-BI").
- "missing_brand": cita apenas o código ou modelo sem a marca explícita (ex.: "S25", "A55", "Tune 520BT", "55P7K").
- "missing_model": cita apenas a marca ou categoria genérica sem modelo/código do produto (ex.: "Samsung", "iPhone", "TV", "air fryer", "celular Samsung", "JBL").
- "invalid": não é produto de consumo (nomes de pessoas, assuntos aleatórios, palavrões, texto sem sentido).
Se "ok": preencha brand, model, canonical_name no formato oficial mais claro ("Marca Modelo") e group/sub exatos (celulares como Galaxy S25/S26/S27 ou iPhone 18 Pro são eletronicos/celulares, nunca tvs).
Se "missing_model": preencha group/sub quando der para identificar a categoria.
Pares group/sub válidos: ${categoryPairs()}.
APENAS JSON: {"status":"","brand":"","model":"","canonical_name":"","group":"","sub":""}`;

function extractJson(raw: string): unknown {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) return {};
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return {};
  }
}

export async function classify(query: string): Promise<Classified> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY ausente");

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const endpoint = new URL(`/v1beta/models/${model}:generateContent`, "https://generativelanguage.googleapis.com");
  endpoint.searchParams.set("key", apiKey);

  const r = await geminiFetch(endpoint.toString(), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `${PROMPT}\n\nBusca: "${query.replace(/"/g, "'")}"` }] }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0,
        maxOutputTokens: 180,
      },
    }),
  });

  if (!r.ok) {
    const errBody = await r.text().catch(() => "");
    console.error("DETALHE GEMINI 404/ERRO:", r.status, endpoint.pathname, errBody);
    throw new Error("gemini " + r.status);
  }

  const j = await r.json();
  const rawText = j.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
  const o = Out.parse(extractJson(rawText));
  if (!validCategory(o.group, o.sub)) {
    o.group = "outros";
    o.sub = "outros";
  }
  return o;
}