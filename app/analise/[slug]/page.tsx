import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { affiliateLinks } from "@/lib/affiliate";
import { TAXONOMY } from "@/lib/categories";
import type { ReclameAquiBrandReport } from "@/lib/reclameAqui";
import AffiliateButtons from "@/components/AffiliateButtons";
import TopicSection from "@/components/TopicSection";
import ProductPlaceholder from "@/components/ProductPlaceholder";

export const revalidate = 600;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { data: p } = await db().from("products").select("name").eq("slug", slug).maybeSingle();
  return { title: p ? `${p.name}: o que dizem quem comprou` : "Análise" };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = db();
  const { data: p } = await d.from("products").select("*").eq("slug", slug).maybeSingle();
  if (!p) notFound();

  const { data: a } = await d
    .from("analyses")
    .select("*")
    .eq("product_id", p.id)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  const g = p.category_group ? TAXONOMY[p.category_group] : null;
  const subLabel = g && p.category_sub ? g.subs[p.category_sub] : null;

  const crumbs = (
    <nav className="mb-5 text-xs text-muted sm:text-sm">
      <Link href="/" className="hover:text-ink">Início</Link>
      {g && (
        <>
          {" / "}
          <Link href={`/categoria/${p.category_group}`} className="hover:text-ink">{g.name}</Link>
        </>
      )}
      {g && subLabel && (
        <>
          {" / "}
          <Link href={`/categoria/${p.category_group}/${p.category_sub}`} className="hover:text-ink">{subLabel}</Link>
        </>
      )}
    </nav>
  );

  if (!a) {
    return (
      <>
        {crumbs}
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{p.name}</h1>
        <div className="card mt-6 p-5">
          <p className="font-semibold">A análise deste produto ainda está sendo preparada.</p>
          <p className="mt-1 text-sm text-muted">Volte em alguns minutos ou faça uma nova busca.</p>
          <Link href="/" className="btn mt-4 py-2 text-sm">Voltar à busca</Link>
        </div>
      </>
    );
  }

  const s = a.summary_json;
  const videos: { id: string; title: string; channel: string; thumb: string }[] = s.videos ?? [];
  const raBrand: ReclameAquiBrandReport | null =
    s.reclame_aqui_brand && typeof s.reclame_aqui_brand === "object"
      ? (s.reclame_aqui_brand as ReclameAquiBrandReport)
      : null;

  const hasSidebar = videos.length > 0 || Boolean(raBrand);

  const nav = [
    s.elogios?.length ? ["#elogios", "Elogios"] : null,
    s.alertas_cronicos?.length ? ["#alertas", "Problemas"] : null,
    s.controversias?.length ? ["#divergencias", "Divergências"] : null,
    videos.length ? ["#videos", "Vídeos"] : null,
    raBrand ? ["#reclame-aqui", "Reclame Aqui"] : null,
    ["#compra", "Onde comprar"],
  ].filter(Boolean) as string[][];

  return (
    <>
      {crumbs}

      <header className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:gap-6 sm:p-6">
        {p.image_url ? (
          <img
            src={p.image_url}
            alt={p.name}
            className="h-20 w-20 shrink-0 rounded-lg border border-line bg-white object-contain p-2 sm:h-24 sm:w-24"
          />
        ) : (
          <ProductPlaceholder group={p.category_group} sub={p.category_sub} />
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            {subLabel && <span className="font-medium text-brand">{subLabel}</span>}
            {subLabel && <span>·</span>}
            <span>Atualizado em {new Date(a.generated_at).toLocaleDateString("pt-BR")}</span>
            <span>·</span>
            <span>Amostra de comentários no YouTube</span>
          </div>

          <h1 className="mt-1.5 text-2xl font-bold leading-tight tracking-tight sm:text-4xl">
            {p.name}
          </h1>

          <p className="mt-2 text-sm text-muted sm:text-base">
            Pontos recorrentes relatados por quem comprou nos comentários de reviews.
          </p>
        </div>
      </header>

      <nav className="sticky top-[57px] z-10 -mx-4 mt-4 flex gap-2 overflow-x-auto whitespace-nowrap border-b border-line bg-bg/95 px-4 py-3 backdrop-blur sm:mx-0 sm:px-0">
        {nav.map(([href, label]) => (
          <a
            key={href}
            href={href}
            className="rounded-md border border-line bg-surface px-3.5 py-1.5 text-sm text-muted transition hover:border-brand/70 hover:text-ink"
          >
            {label}
          </a>
        ))}
      </nav>

      <div className="mt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-8">
        <div className="min-w-0 space-y-12">
          <TopicSection
            id="elogios"
            tone="green"
            title="O que quem comprou elogia"
            subtitle="Pontos positivos confirmados no uso."
            items={s.elogios}
            quotes={s.quotes}
            quoteKeywords={s.quote_keywords}
          />

          <TopicSection
            id="alertas"
            tone="red"
            title="O que o vídeo geralmente não conta"
            subtitle="Problemas citados por compradores nos comentários."
            items={s.alertas_cronicos}
            quotes={s.quotes}
            quoteKeywords={s.quote_keywords}
          />

          <TopicSection
            id="divergencias"
            tone="amber"
            title="Onde os compradores discordam"
            subtitle="Relatos que se contradizem."
            items={s.controversias}
            quotes={s.quotes}
            quoteKeywords={s.quote_keywords}
          />

          {s.limitacoes && (
            <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">
              <strong className="text-ink">Limitações:</strong> {s.limitacoes}
            </p>
          )}

          <div id="compra" className="scroll-mt-32">
            <AffiliateButtons productId={p.id} links={affiliateLinks(p.name)} />
          </div>

          <details className="text-sm text-muted">
            <summary className="cursor-pointer font-medium text-ink">Como ler esta análise</summary>
            <p className="mt-2 max-w-2xl">
              O resumo foi organizado a partir de uma amostra de comentários públicos em vídeos de review no YouTube, exigindo mais de um relato por ponto apontado. Comentários não são verificados e podem não representar todos os compradores. Cada afirmação traz os trechos originais e o link para conferir. Não é uma avaliação oficial.
            </p>
          </details>
        </div>

        {hasSidebar && (
          <aside className="mt-12 lg:sticky lg:top-28 lg:mt-0">
            {videos.length > 0 && (
              <section id="videos" className="card scroll-mt-32 p-4">
                <h2 className="text-base font-bold tracking-tight">Vídeos analisados</h2>
                <p className="mt-1 text-xs text-muted">Fonte dos comentários no YouTube.</p>
                <div className="mt-4 space-y-3">
                  {videos.map((v) => (
                    <a
                      key={v.id}
                      href={`https://www.youtube.com/watch?v=${v.id}`}
                      target="_blank"
                      rel="noopener"
                      className="group flex items-start gap-3 rounded-lg border border-line/70 bg-surface2/50 p-2.5 transition hover:border-brand/60 hover:bg-surface2"
                    >
                      {v.thumb && (
                        <img
                          src={v.thumb}
                          alt=""
                          loading="lazy"
                          className="aspect-video w-24 shrink-0 rounded object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-xs font-medium leading-snug group-hover:text-brand">
                          {v.title}
                        </p>
                        <p className="mt-1 truncate text-[11px] text-muted">{v.channel}</p>
                      </div>
                    </a>
                  ))}
                </div>
              </section>
            )}

            {raBrand && (
              <section
                id="reclame-aqui"
                className={`card scroll-mt-32 p-4 ${videos.length > 0 ? "mt-6" : ""}`}
              >
                {raBrand.found ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-bold tracking-tight text-ink">
                        Reclame Aqui
                      </h2>
                      <span className="rounded-full border border-line bg-surface2 px-2.5 py-0.5 text-[10px] font-medium text-muted">
                        Fonte externa
                      </span>
                    </div>

                    <div className="mt-3.5 rounded-xl border border-line bg-surface2/60 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[10px] font-medium uppercase tracking-wider text-muted">
                            Fabricante
                          </p>
                          <p className="mt-0.5 text-sm font-bold text-ink">
                            {raBrand.brandName}
                          </p>
                        </div>

                        {(raBrand.reputationLabel || raBrand.score) && (
                          <div className="text-right">
                            <p className="text-[10px] text-muted">Nota/selo no Reclame Aqui</p>
                            <span
                              className={`mt-0.5 inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                /ra1000|[óo]timo/i.test(raBrand.reputationLabel)
                                  ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                                  : /bom|regular/i.test(raBrand.reputationLabel)
                                  ? "border-amber-500/30 bg-amber-500/15 text-amber-300"
                                  : "border-rose-500/30 bg-rose-500/15 text-rose-300"
                              }`}
                            >
                              {[raBrand.reputationLabel, raBrand.score]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </div>
                        )}
                      </div>

                      {raBrand.afterSalesSummary && (
                        <div className="mt-3 border-t border-line/70 pt-3">
                          <p className="text-[10px] font-medium uppercase tracking-wider text-muted">
                            Relatos de pós-venda no Reclame Aqui
                          </p>
                          <p className="mt-1.5 border-l-2 border-brand/60 pl-2.5 text-xs leading-relaxed text-ink/85">
                            {raBrand.afterSalesSummary}
                          </p>
                        </div>
                      )}

                      <div className="mt-3.5 flex flex-col gap-2 border-t border-line/70 pt-3">
                        <a
                          href={raBrand.profileUrl}
                          target="_blank"
                          rel="noopener nofollow"
                          className="flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink transition hover:border-brand/70 hover:text-brand"
                        >
                          <span>Ver reputação no Reclame Aqui</span>
                          <span aria-hidden>↗</span>
                        </a>
                        <a
                          href={raBrand.searchUrl}
                          target="_blank"
                          rel="noopener nofollow"
                          className="inline-flex items-center justify-between px-1 text-[11px] text-muted transition hover:text-ink hover:underline"
                        >
                          <span>Buscar este modelo no Reclame Aqui</span>
                          <span aria-hidden>↗</span>
                        </a>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-bold tracking-tight text-ink">
                        Reclame Aqui
                      </h2>
                      <span className="rounded-full border border-line bg-surface2 px-2.5 py-0.5 text-[10px] font-medium text-muted">
                        Sem perfil oficial
                      </span>
                    </div>

                    <div className="mt-3 rounded-xl border border-line bg-surface2/60 p-3.5">
                      <p className="text-xs leading-relaxed text-muted">
                        Fabricante sem perfil oficial no Reclame Aqui. A garantia e o pós-venda dependem diretamente da{" "}
                        <strong className="font-semibold text-ink">loja vendedora</strong>.
                      </p>

                      <a
                        href={raBrand.searchUrl}
                        target="_blank"
                        rel="noopener nofollow"
                        className="mt-3 flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink transition hover:border-brand/70 hover:text-brand"
                      >
                        <span>Buscar ocorrências no Reclame Aqui</span>
                        <span aria-hidden>↗</span>
                      </a>
                    </div>
                  </>
                )}
              </section>
            )}
          </aside>
        )}
      </div>
    </>
  );
}