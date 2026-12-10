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
    label: "Alertas dos compradores",
    pill: "bg-danger/15 text-danger",
    bar: "border-l-danger",
    cardHover: "hover:border-danger/60",
  },
  green: {
    label: "Confirmado por quem comprou",
    pill: "bg-success/15 text-success",
    bar: "border-l-success",
    cardHover: "hover:border-success/60",
  },
  amber: {
    label: "Relatos divergentes",
    pill: "bg-warn/15 text-warn",
    bar: "border-l-warn",
    cardHover: "hover:border-warn/60",
  },
} as const;

function QuoteCard({
  quote,
}: {
  quote: { excerpt: string; link: string; translated?: boolean };
}) {
  return (
    <blockquote className="rounded-lg border border-line/60 bg-surface2 p-4">
      <p className="whitespace-pre-line text-[15px] leading-relaxed">“{quote.excerpt}”</p>
      <footer className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          {quote.translated
            ? "Comentário de usuário do YouTube · Traduzido automaticamente"
            : "Comentário de usuário do YouTube"}
        </span>
        <a
          href={quote.link}
          target="_blank"
          rel="noopener nofollow"
          onClick={(e) => e.stopPropagation()}
          className="rounded-md border border-line px-2.5 py-1 font-semibold text-brand transition hover:border-brand"
        >
          Conferir no YouTube ↗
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
      <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${t.pill}`}>
        {t.label}
      </span>
      <h2 className="mt-3 text-2xl font-bold tracking-tight">{title}</h2>
      <p className="mt-1 text-sm text-muted">
        {subtitle}{" "}
        <span className="font-medium text-ink/80">
          Clique em um card para abrir os relatos reais.
        </span>
      </p>

      <div className="mt-5 space-y-4">
        {enrichedItems.map((it) => {
          const isOpen = Boolean(openCards[it.idx]);
          const hasQuotes = it.validQuotes.length > 0;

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
              className={`group card overflow-hidden border-l-4 transition ${t.bar} ${
                hasQuotes ? `cursor-pointer ${t.cardHover}` : ""
              }`}
            >
              <div className="p-5">
                <h3 className="text-lg font-semibold">{it.titulo}</h3>
                <p className="mt-1.5 text-muted">{it.descricao}</p>
              </div>

              {hasQuotes && (
                <div
                  className={`flex items-center justify-between border-t px-5 py-3 text-xs font-semibold text-brand transition ${
                    isOpen
                      ? "border-brand/40 bg-brand/20"
                      : "border-brand/25 bg-brand/10 group-hover:border-brand/45 group-hover:bg-brand/15"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <svg
                      className="h-4 w-4 shrink-0 text-brand"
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
                        ? "Ocultar comentários dos compradores"
                        : "Clique para ler os comentários dos compradores"}
                    </span>
                  </span>
                  <span className="text-sm leading-none">{isOpen ? "▴" : "▾"}</span>
                </div>
              )}

              {isOpen && hasQuotes && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="cursor-default space-y-3 border-t border-line bg-bg/40 p-5"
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