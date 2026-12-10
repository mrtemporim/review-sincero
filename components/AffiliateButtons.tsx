"use client";
export default function AffiliateButtons({ productId, links }: { productId: string; links: { store: string; url: string }[] }) {
  return (
    <section className="card mt-14 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight">Onde comprar</h2>
        <span className="rounded-full border border-line px-2.5 py-0.5 text-xs font-medium text-muted">Publicidade</span>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        {links.map(l => (
          <a key={l.store} href={l.url} target="_blank" rel="sponsored noopener"
            onClick={() => navigator.sendBeacon("/api/click", new Blob([JSON.stringify({ productId, store: l.store })], { type: "application/json" }))}
            className="btn-ghost">
            Ver preço no {l.store} <span className="ml-1.5" aria-hidden>↗</span>
          </a>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">Ao comprar por estes links, podemos receber uma comissão, sem custo extra para você. Isso não altera o resumo.</p>
    </section>
  );
}
