import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { affiliateLinks } from "@/lib/affiliate";
import { TAXONOMY } from "@/lib/categories";
import AffiliateButtons from "@/components/AffiliateButtons";
import TopicSection from "@/components/TopicSection";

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

  const nav = [
    s.alertas_cronicos?.length ? ["#alertas", "Problemas"] : null,
    s.elogios?.length ? ["#elogios", "Elogios"] : null,
    s.controversias?.length ? ["#divergencias", "Divergências"] : null,
    videos.length ? ["#videos", "Vídeos"] : null,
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
          <span className="grid h-20 w-20 shrink-0 place-items-center rounded-lg border border-line bg-surface2 text-2xl font-bold text-ink sm:h-24 sm:w-24 sm:text-4xl">
            {p.name[0]}
          </span>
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
            id="alertas"
            tone="red"
            title="O que o vídeo geralmente não conta"
            subtitle="Problemas citados por compradores nos comentários."
            items={s.alertas_cronicos}
            quotes={s.quotes}
            quoteKeywords={s.quote_keywords}
          />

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

        {videos.length > 0 && (
          <aside id="videos" className="mt-12 scroll-mt-32 lg:sticky lg:top-28 lg:mt-0">
            <div className="card p-4">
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
            </div>
          </aside>
        )}
      </div>
    </>
  );
}