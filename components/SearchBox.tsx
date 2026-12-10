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
    router.prefetch(`/analise/${slug}`);

    const checkStatus = async () => {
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
          setMsg(
            j.reason === "poucos comentarios"
              ? "Encontramos poucos comentários de compradores no YouTube para esse modelo no momento. Confira se o nome está completo ou tente outro modelo."
              : "Não encontramos relatos suficientes sobre esse modelo. Confira se o nome está correto ou tente outro modelo."
          );
          setState("error");
        }
      } catch {}
    };

    checkStatus();
    const t = setInterval(checkStatus, 1200);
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

  const busy = state === "loading";
  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(q);
        }}
        className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-2 focus-within:border-brand sm:flex-row"
        role="search"
      >
        <label htmlFor="q" className="sr-only">Marca e modelo do produto</label>
        <input
          id="q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          disabled={busy}
          autoComplete="off"
          maxLength={80}
          placeholder="Marca + modelo. Ex.: TCL 55P7K"
          className="w-full flex-1 rounded-lg bg-transparent px-3 py-3 text-lg text-ink placeholder:text-muted/70 focus:outline-none disabled:opacity-60"
        />
        <button disabled={busy} className="btn px-7">
          {busy ? (showProgressCard ? "Analisando..." : "Verificando...") : "Analisar"}
        </button>
      </form>
      <p className="mt-2 text-sm text-muted">O modelo costuma estar na etiqueta do produto ou no título do anúncio.</p>

      {state === "idle" && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Experimente:</span>
          {EXAMPLES.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => go(e)}
              className="rounded-full border border-line bg-surface px-3 py-1 text-muted transition hover:border-brand hover:text-brand"
            >
              {e}
            </button>
          ))}
        </div>
      )}

      {busy && showProgressCard && (
        <div className="card mt-6 p-5" role="status" aria-live="polite">
          <p className="font-semibold">Analisando “{q}”</p>
          <ol className="mt-4 space-y-3 text-sm">
            {STEPS.map((s, i) => (
              <li key={s} className={`flex items-center gap-3 ${i <= step ? "text-ink" : "text-muted/50"}`}>
                <span
                  className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${
                    i < step ? "bg-success text-bg" : i === step ? "animate-pulse bg-brand text-bg" : "border border-line"
                  }`}
                >
                  {i < step ? "✓" : i + 1}
                </span>
                {s}
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>Leva de 15 a 40 segundos, mas é bem mais rápido do que procurar tudo no YouTube.</span>
            <button onClick={() => ctrl.current?.abort()} className="shrink-0 font-medium text-ink underline">
              Cancelar
            </button>
          </div>
        </div>
      )}

      {state === "queued" && (
        <div className="card mt-6 border-l-4 border-l-brand p-5" role="status" aria-live="polite">
          <p className="font-semibold">Analisando relatos no YouTube…</p>
          <p className="mt-1 text-sm text-muted">
            Leva de 15 a 40 segundos, mas é bem mais rápido do que procurar tudo no YouTube. Mantenha esta página aberta.
          </p>
          <button onClick={() => setState("idle")} className="mt-3 text-sm font-medium text-brand underline">
            Pesquisar outro produto
          </button>
        </div>
      )}

      {state === "ambiguous" && (
        <div className="card mt-6 border-l-4 border-l-brand p-5" role="status" aria-live="polite">
          <p className="font-semibold">Você quis dizer:</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {sug.map((s, i) =>
              s.slug ? (
                <Link
                  key={`${i}-${s.slug}-${s.name}`}
                  href={`/analise/${s.slug}`}
                  className="rounded-full border border-brand/40 bg-brand/10 px-3.5 py-1.5 text-sm font-medium text-brand transition hover:bg-brand hover:text-bg"
                >
                  {s.name}
                </Link>
              ) : (
                <button
                  key={`${i}-${s.name}`}
                  type="button"
                  onClick={() => go(s.name)}
                  className="rounded-full border border-brand/40 bg-brand/10 px-3.5 py-1.5 text-sm font-medium text-brand transition hover:bg-brand hover:text-bg"
                >
                  {s.name}
                </button>
              )
            )}
          </div>
          <p className="mt-3 text-xs text-muted">{msg}</p>
        </div>
      )}

      {state === "error" && (
        <div className="card mt-6 border-l-4 border-l-danger p-5" role="alert">
          <p className="text-sm">{msg}</p>
          {sug.length > 0 && (
            <div className="mt-3 text-sm">
              <p className="font-semibold">Sugestões relacionadas:</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {sug.map((s, i) =>
                  s.slug ? (
                    <Link
                      key={`${i}-${s.slug}-${s.name}`}
                      href={`/analise/${s.slug}`}
                      className="rounded-full border border-line bg-surface2 px-3 py-1 text-xs text-brand transition hover:border-brand"
                    >
                      {s.name}
                    </Link>
                  ) : (
                    <button
                      key={`${i}-${s.name}`}
                      type="button"
                      onClick={() => go(s.name)}
                      className="rounded-full border border-line bg-surface2 px-3 py-1 text-xs text-brand transition hover:border-brand"
                    >
                      {s.name}
                    </button>
                  )
                )}
              </div>
            </div>
          )}
          <button onClick={() => setState("idle")} className="mt-3 text-sm font-medium text-brand underline">
            Tentar de novo
          </button>
        </div>
      )}
    </div>
  );
}