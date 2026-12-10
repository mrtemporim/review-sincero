const FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-flash-latest",
];

const RETRYABLE_CODES = new Set([429, 500, 503]);

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function geminiFetch(url: string, init: RequestInit) {
  const waits = [1200, 2500];

  async function tryUrl(targetUrl: string) {
    try {
      return await fetch(targetUrl, init);
    } catch (err: any) {
      const code = err?.cause?.code ?? err?.code ?? "";
      if (["ENOTFOUND", "EAI_AGAIN", "ECONNRESET", "ETIMEDOUT", "UND_ERR_SOCKET"].includes(code)) {
        return new Response(JSON.stringify({ error: { message: code } }), {
          status: 503,
          headers: { "content-type": "application/json" },
        });
      }
      throw err;
    }
  }

  let r = await tryUrl(url);
  for (const w of waits) {
    if (!RETRYABLE_CODES.has(r.status)) break;
    await sleep(w);
    r = await tryUrl(url);
  }

  if (RETRYABLE_CODES.has(r.status)) {
    for (const model of FALLBACK_MODELS) {
      if (url.includes(`/models/${model}:`)) continue;
      const fallbackUrl = url.replace(/\/models\/[^:]+:/, `/models/${model}:`);
      r = await tryUrl(fallbackUrl);
      if (r.ok) break;
      if (!RETRYABLE_CODES.has(r.status)) break;
    }
  }

  if (!r.ok) {
    const body = await r.clone().text().catch(() => "");
    console.error("GEMINI FETCH ERROR:", r.status, url.split("?")[0], body);
  }

  return r;
}