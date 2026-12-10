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
    <nav className="mb-5 text-sm text-muted">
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
        <div className="card mt-6 border-l-4 border-l-brand p-5">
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
      <header className="card flex items-center gap-5 p-5 sm:p-6">
        {p.image_url ? (
          <img
            src={p.image_url}
            alt=""
            className="h-16 w-16 shrink-0 rounded-lg bg-white object-contain p-1.5 sm:h-24 sm:w-24 sm:p-2"
          />
        ) : (
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-surface2 text-2xl font-bold text-brand sm:h-24 sm:w-24 sm:text-4xl">
    {p.name[0]}
  </span> 
        )}
        <div className="min-w-0">
          {subLabel && <p className="text-xs font-medium text-brand">{subLabel}</p>}
          <h1 className="mt-1 text-2xl font-bold leading-tight tracking-tight sm:text-4xl">{p.name}</h1>
          <p className="mt-2 text-muted">O que quem comprou diz nos comentários dos reviews.</p>
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="rounded-full bg-brand/15 px-2.5 py-0.5 font-semibold text-brand">Resumo por IA</span>
            <span>Atualizado em {new Date(a.generated_at).toLocaleDateString("pt-BR")}</span>
          </p>
        </div>
      </header>

      <nav className="sticky top-[57px] z-10 -mx-4 mt-4 flex gap-2 overflow-x-auto whitespace-nowrap border-b border-line bg-bg/90 px-4 py-3 backdrop-blur sm:mx-0 sm:px-0">
        {nav.map(([h, l]) => (
          <a
            key={h}
            href={h}
            className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm text-muted transition hover:border-brand hover:text-brand"
          >
            {l}
          </a>
        ))}
      </nav>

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
        <p className="mt-12 rounded-xl border border-dashed border-line p-4 text-sm text-muted">
          <strong className="text-ink">Limitações:</strong> {s.limitacoes}
        </p>
      )}

      {videos.length > 0 && (
        <section id="videos" className="mt-14 scroll-mt-32">
          <h2 className="text-xl font-bold tracking-tight">Vídeos analisados</h2>
          <p className="mt-1 text-sm text-muted">Fonte dos comentários: vídeos de review no YouTube.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {videos.map((v) => (
              <a
                key={v.id}
                href={`https://www.youtube.com/watch?v=${v.id}`}
                target="_blank"
                rel="noopener"
                className="group card block overflow-hidden transition hover:border-brand/60"
              >
                {v.thumb && (
                  <img src={v.thumb} alt="" loading="lazy" className="aspect-video w-full object-cover" />
                )}
                <div className="p-3">
                  <p className="line-clamp-2 text-sm font-medium group-hover:text-brand">{v.title}</p>
                  <p className="mt-1 text-xs text-muted">{v.channel} · YouTube</p>
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      <div id="compra" className="scroll-mt-32">
        <AffiliateButtons productId={p.id} links={affiliateLinks(p.name)} />
      </div>

      <details className="mt-8 text-sm text-muted">
        <summary className="cursor-pointer font-medium text-ink">Como ler esta análise</summary>
        <p className="mt-2 max-w-2xl">
          O resumo foi escrito por IA a partir de comentários públicos em vídeos de review no YouTube. Comentários não são verificados e podem não representar todos os compradores. Cada afirmação traz o comentário original e o link para conferir. Não é uma avaliação oficial.
        </p>
      </details>
    </>
  );
}