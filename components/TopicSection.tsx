"use client";

import { useMemo, useState } from "react";

export type TopicItem = {
  titulo: string;
  descricao: string;
  quote_ids: string[];
  keywords?: string[];
};

export type QuotesMap = Record<string, { excerpt: string; link: string; translated?: boolean }>;

const TONE = {
  red: {
    dot: "bg-danger",
    num: "text-danger",
    cardHover: "hover:border-danger/50",
  },
  green: {
    dot: "bg-success",
    num: "text-success",
    cardHover: "hover:border-success/50",
  },
  amber: {
    dot: "bg-warn",
    num: "text-warn",
    cardHover: "hover:border-warn/50",
  },
} as const;

function QuoteCard({
  quote,
}: {
  quote: { excerpt: string; link: string; translated?: boolean };
}) {
  return (
    <blockquote className="rounded-lg border border-line bg-surface2/80 p-4">
      <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink/95">“{quote.excerpt}”</p>
      <footer className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-2.5 text-xs text-muted">
        <span>
          {quote.translated
            ? "Relato no YouTube · Traduzido automaticamente"
            : "Relato no YouTube"}
        </span>
        <a
          href={quote.link}
          target="_blank"
          rel="noopener nofollow"
          onClick={(e) => e.stopPropagation()}
          className="font-semibold text-brand transition hover:underline"
        >
          Ver comentário original ↗
        </a>
      </footer>
    </blockquote>
  );
}

export default function TopicSection({
  id,
  title,
  subtitle,
  tone,
  items,
  quotes,
}: {
  id: string;
  title: string;
  subtitle: string;
  tone: keyof typeof TONE;
  items: TopicItem[];
  quotes: QuotesMap;
  quoteKeywords?: Record<string, string[]>;
}) {
  const [openCards, setOpenCards] = useState<Record<number, boolean>>({});

  const enrichedItems = useMemo(() => {
    return (items ?? []).map((it, idx) => {
      const validQuotes = Array.from(
        new Set((it.quote_ids ?? []).filter((q) => Boolean(quotes?.[q])))
      );
      return { ...it, idx, validQuotes };
    });
  }, [items, quotes]);

  if (!enrichedItems.length) return null;

  const t = TONE[tone];

  function toggleCard(idx: number) {
    setOpenCards((prev) => ({ ...prev, [idx]: !prev[idx] }));
  }

  return (
    <section id={id} className="mt-12 scroll-mt-32">
      <div className="flex items-center gap-2.5">
        <span className={`h-2 w-2 rounded-full ${t.dot}`} aria-hidden="true" />
        <h2 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h2>
      </div>
      <p className="mt-1 text-sm text-muted">
        {subtitle}{" "}
        <span className="text-ink/80">Selecione um ponto para ler os relatos reais.</span>
      </p>

      <div className="mt-5 space-y-4">
        {enrichedItems.map((it) => {
          const isOpen = Boolean(openCards[it.idx]);
          const hasQuotes = it.validQuotes.length > 0;
          const indexLabel = String(it.idx + 1).padStart(2, "0");

          return (
            <article
              key={`${it.titulo}-${it.idx}`}
              onClick={() => hasQuotes && toggleCard(it.idx)}
              role={hasQuotes ? "button" : undefined}
              tabIndex={hasQuotes ? 0 : undefined}
              aria-expanded={hasQuotes ? isOpen : undefined}
              onKeyDown={(e) => {
                if (hasQuotes && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  toggleCard(it.idx);
                }
              }}
              className={`group card overflow-hidden transition ${
                hasQuotes ? `cursor-pointer ${t.cardHover}` : ""
              }`}
            >
              <div className="p-5">
                <div className="flex items-baseline gap-2.5">
                  <span className={`font-mono text-xs font-bold tracking-wider ${t.num}`}>
                    {indexLabel}
                  </span>
                  <h3 className="text-base font-semibold leading-snug sm:text-lg">{it.titulo}</h3>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted sm:text-[15px]">
                  {it.descricao}
                </p>
              </div>

              {hasQuotes && (
                <div
                  className={`flex items-center justify-between border-t border-line px-5 py-3 text-xs font-medium transition ${
                    isOpen
                      ? "bg-surface2 text-ink"
                      : "bg-surface2/40 text-muted group-hover:bg-surface2/80 group-hover:text-ink"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <svg
                      className="h-3.5 w-3.5 shrink-0 text-brand"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                    </svg>
                    <span>
                      {isOpen
                        ? "Ocultar relatos dos compradores"
                        : "Ler relatos dos compradores"}
                    </span>
                  </span>
                  <span className="text-xs leading-none text-muted">{isOpen ? "▴" : "▾"}</span>
                </div>
              )}

              {isOpen && hasQuotes && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="cursor-default space-y-3 border-t border-line bg-bg/60 p-5"
                >
                  {it.validQuotes.map((q) => (
                    <QuoteCard key={q} quote={quotes[q]} />
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}