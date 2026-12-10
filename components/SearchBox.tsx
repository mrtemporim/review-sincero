"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

const STEPS = [
  "Identificando o produto",
  "Buscando vídeos de review",
  "Lendo comentários de quem comprou",
  "Montando o resumo",
];

const EXAMPLES = ["TCL 55P7K", "Samsung Galaxy A55", "JBL Tune 520BT", "Mondial AFN-40-BI"];
const POLL_TIMEOUT_MS = 65_000;

type Suggestion = { slug?: string; name: string };

function dedupeSuggestions(items: Suggestion[]): Suggestion[] {
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  for (const item of items) {
    const name = String(item?.name ?? "").trim();
    if (!name) continue;
    const slug = item?.slug ? String(item.slug).trim() : undefined;
    const normKey = `${name.toLowerCase()}|${(slug ?? "").toLowerCase()}`;
    const nameOnlyKey = name.toLowerCase();
    if (seen.has(normKey) || seen.has(nameOnlyKey)) continue;
    seen.add(normKey);
    seen.add(nameOnlyKey);
    out.push({ name, ...(slug ? { slug } : {}) });
  }
  return out;
}

function formatFailureReason(reason?: string): string {
  const r = String(reason ?? "").toLowerCase();
  if (r === "poucos comentarios") {
    return "Encontramos poucos comentários de compradores no YouTube para esse modelo no momento. Confira se o nome está completo ou tente outro modelo.";
  }
  if (r.includes("gemini") || r.includes("503") || r.includes("429") || r.includes("timeout")) {
    return "O serviço de análise está temporariamente instável no momento. Tente novamente em alguns instantes.";
  }
  return "Não foi possível concluir a análise para esse modelo agora. Confira o nome ou tente novamente em instantes.";
}

export default function SearchBox() {
  const [q, setQ] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "queued" | "ambiguous" | "error">("idle");
  const [showProgressCard, setShowProgressCard] = useState(false);
  const [step, setStep] = useState(0);
  const [slug, setSlug] = useState("");
  const [msg, setMsg] = useState("");
  const [sug, setSug] = useState<Suggestion[]>([]);
  const router = useRouter();
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => {
    if (state !== "loading") {
      setShowProgressCard(false);
      return;
    }
    setStep(0);
    setShowProgressCard(false);
    const showTimer = setTimeout(() => setShowProgressCard(true), 1200);
    const stepTimer = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 5500);
    return () => {
      clearTimeout(showTimer);
      clearInterval(stepTimer);
    };
  }, [state]);

  useEffect(() => {
    if (state !== "queued" || !slug) return;

    let active = true;
    const startedAt = Date.now();
    router.prefetch(`/analise/${slug}`);

    const checkStatus = async () => {
      if (!active) return;

      if (Date.now() - startedAt > POLL_TIMEOUT_MS) {
        active = false;
        setMsg("A análise demorou mais que o esperado ou sofreu uma instabilidade. Tente novamente em instantes.");
        setState("error");
        return;
      }

      try {
        const res = await fetch(`/api/status?slug=${encodeURIComponent(slug)}`, {
          cache: "no-store",
        });
        const j = await res.json();
        if (!active) return;

        if (j.ready) {
          active = false;
          router.push(`/analise/${slug}`);
        } else if (j.failed) {
          active = false;
          setMsg(formatFailureReason(j.reason));
          setState("error");
        }
      } catch {}
    };

    checkStatus();
    const t = setInterval(checkStatus, 1500);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [state, slug, router]);

  async function go(term: string) {
    const t = term.trim();
    setSug([]);
    if (t.length < 3) {
      setMsg("Digite a marca e o modelo, não só o tipo de produto. Ex.: TCL 55P7K.");
      setState("error");
      return;
    }
    setQ(t);
    setMsg("");
    setState("loading");
    ctrl.current = new AbortController();
    try {
      const r = await fetch("/api/search", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ q: t }),
        signal: ctrl.current.signal,
      });
      const j = await r.json();
      if (!r.ok) {
        const suggestions = dedupeSuggestions(Array.isArray(j.suggestions) ? j.suggestions : []);
        setMsg(j.message ?? "Algo deu errado. Tente de novo.");
        setSug(suggestions);
        setState(j.error === "ambiguous" && suggestions.length > 0 ? "ambiguous" : "error");
        return;
      }
      if (j.status === "ready") {
        router.push(`/analise/${j.slug}`);
      } else {
        setSlug(j.slug);
        setState("queued");
      }
    } catch (e: any) {
      if (e?.name === "AbortError") {
        setState("idle");
        return;
      }
      setMsg("Algo deu errado ao buscar. Tente de novo em instantes.");
      setState("error");
    }
  }

  const busy = state === "loading" || state === "queued";

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(q);
        }}
        className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-2 transition focus-within:border-brand/80 sm:flex-row"
        role="search"
      >
        <label htmlFor="q" className="sr-only">
          Marca e modelo do produto
        </label>
        <input
          id="q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          disabled={busy}
          autoComplete="off"
          maxLength={80}
          placeholder="Digite a marca + modelo. Ex.: TCL 55P7K"
          className="w-full flex-1 rounded-lg bg-transparent px-3 py-3 text-base text-ink placeholder:text-muted/70 focus:outline-none disabled:opacity-60 sm:text-lg"
        />
        <button disabled={busy} className="btn px-7">
          {state === "loading"
            ? showProgressCard
              ? "Analisando..."
              : "Verificando..."
            : state === "queued"
              ? "Processando..."
              : "Analisar"}
        </button>
      </form>

      {state === "idle" && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-xs text-muted">Experimente:</span>
          {EXAMPLES.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => go(e)}
              className="rounded-md border border-line bg-surface px-3 py-1 text-xs text-muted transition hover:border-brand/70 hover:text-ink"
            >
              {e}
            </button>
          ))}
        </div>
      )}

      {state === "loading" && showProgressCard && (
        <div className="card mt-6 p-5" role="status" aria-live="polite">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 animate-pulse rounded-full bg-brand" aria-hidden="true" />
            <p className="font-semibold">Analisando “{q}”</p>
          </div>
          <ol className="mt-4 space-y-3 text-sm">
            {STEPS.map((s, i) => (
              <li
                key={s}
                className={`flex items-center gap-3 ${i <= step ? "text-ink" : "text-muted/50"}`}
              >
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-md font-mono text-xs font-bold ${
                    i < step
                      ? "bg-success/20 text-success"
                      : i === step
                        ? "animate-pulse border border-brand/60 bg-brand/15 text-brand"
                        : "border border-line text-muted/60"
                  }`}
                >
                  {i < step ? "✓" : String(i + 1).padStart(2, "0")}
                </span>
                {s}
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5 text-xs text-muted">
            <span>Leva de 15 a 40 segundos para cruzar os relatos do YouTube.</span>
            <button
              type="button"
              onClick={() => ctrl.current?.abort()}
              className="shrink-0 font-medium text-ink transition hover:text-brand"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {state === "queued" && (
        <div className="card mt-6 p-5" role="status" aria-live="polite">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 animate-pulse rounded-full bg-brand" aria-hidden="true" />
            <p className="font-semibold">Analisando relatos no YouTube…</p>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Leva de 15 a 40 segundos para filtrar os comentários reais de quem comprou. Mantenha esta página aberta.
          </p>
          <button
            type="button"
            onClick={() => {
              setSlug("");
              setState("idle");
            }}
            className="mt-4 text-xs font-semibold text-brand transition hover:underline"
          >
            Pesquisar outro produto
          </button>
        </div>
      )}

      {state === "ambiguous" && (
        <div className="card mt-6 p-5" role="status" aria-live="polite">
          <p className="text-sm font-semibold">Você quis dizer:</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {sug.map((s, i) =>
              s.slug ? (
                <Link
                  key={`${i}-${s.slug}-${s.name}`}
                  href={`/analise/${s.slug}`}
                  className="rounded-md border border-brand/40 bg-brand/10 px-3.5 py-1.5 text-sm font-medium text-brand transition hover:bg-brand hover:text-bg"
                >
                  {s.name}
                </Link>
              ) : (
                <button
                  key={`${i}-${s.name}`}
                  type="button"
                  onClick={() => go(s.name)}
                  className="rounded-md border border-brand/40 bg-brand/10 px-3.5 py-1.5 text-sm font-medium text-brand transition hover:bg-brand hover:text-bg"
                >
                  {s.name}
                </button>
              )
            )}
          </div>
          {msg && <p className="mt-3 text-xs text-muted">{msg}</p>}
        </div>
      )}

      {state === "error" && (
        <div className="card mt-6 border-danger/40 p-5" role="alert">
          <div className="flex items-start gap-2.5">
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-danger" aria-hidden="true" />
            <p className="text-sm leading-relaxed text-ink/95">{msg}</p>
          </div>

          {sug.length > 0 && (
            <div className="mt-4 border-t border-line pt-3.5 text-sm">
              <p className="text-xs font-semibold text-muted">Sugestões relacionadas:</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {sug.map((s, i) =>
                  s.slug ? (
                    <Link
                      key={`${i}-${s.slug}-${s.name}`}
                      href={`/analise/${s.slug}`}
                      className="rounded-md border border-line bg-surface2 px-3 py-1 text-xs text-brand transition hover:border-brand"
                    >
                      {s.name}
                    </Link>
                  ) : (
                    <button
                      key={`${i}-${s.name}`}
                      type="button"
                      onClick={() => go(s.name)}
                      className="rounded-md border border-line bg-surface2 px-3 py-1 text-xs text-brand transition hover:border-brand"
                    >
                      {s.name}
                    </button>
                  )
                )}
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-4">
            {q.trim().length >= 3 && (
              <button
                type="button"
                onClick={() => go(q)}
                className="text-xs font-semibold text-brand transition hover:underline"
              >
                Tentar novamente
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setQ("");
                setMsg("");
                setSug([]);
                setState("idle");
              }}
              className="text-xs text-muted transition hover:text-ink"
            >
              Limpar busca
            </button>
          </div>
        </div>
      )}
    </div>
  );
}