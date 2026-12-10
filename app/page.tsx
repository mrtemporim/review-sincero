import Link from "next/link";
import SearchBox from "@/components/SearchBox";
import ProductCard from "@/components/ProductCard";
import { TAXONOMY } from "@/lib/categories";
import { listProducts } from "@/lib/catalog";
export const revalidate = 300;

const HOW = [
  ["Busque pelo modelo", "Marca e modelo, como TCL 55P7K. Assim o resumo é sobre o produto certo."],
  ["Lemos os comentários", "Pegamos o que compradores escrevem nos reviews do YouTube e descartamos perguntas, spam e elogios ao vídeo."],
  ["Confira a prova", "Cada problema ou elogio vem com o comentário original e o link para abrir no YouTube."],
];

export default async function Home() {
  const top = await listProducts({ limit: 8 });
  return (
    <>
      <section className="relative pb-14 pt-4 sm:pt-10">
        <div className="pointer-events-none absolute -top-10 left-0 h-64 w-full max-w-xl bg-brand/10 blur-3xl" aria-hidden />
        <div className="relative">
          <p className="inline-block rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted">Comentários reais de quem comprou</p>
          <h1 className="mt-5 max-w-3xl text-4xl font-bold leading-[1.08] tracking-tight sm:text-6xl">
            O review elogiou. <span className="text-muted">E quem comprou, o que diz?</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted">Veja os problemas e os acertos que compradores relatam nos comentários dos reviews, com a prova de cada um, antes de gastar seu dinheiro.</p>
          <div className="mt-8 max-w-2xl"><SearchBox /></div>
        </div>
      </section>

      <section>
        <h2 className="text-xl font-bold tracking-tight">Como funciona</h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-3">
          {HOW.map(([t, d], i) => (
            <li key={t} className="card p-5">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-brand/15 text-sm font-bold text-brand">{i + 1}</span>
              <h3 className="mt-3 font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-muted">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="categorias" className="mt-14 scroll-mt-20">
        <h2 className="text-xl font-bold tracking-tight">Categorias</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {Object.entries(TAXONOMY).filter(([k]) => k !== "outros").map(([k, g]) => (
            <div key={k} className="card p-5">
              <Link href={`/categoria/${k}`} className="font-semibold hover:text-brand">{g.name}</Link>
              <div className="mt-3 flex flex-wrap gap-2">
                {Object.entries(g.subs).map(([s, label]) => (
                  <Link key={s} href={`/categoria/${k}/${s}`} className="rounded-full border border-line bg-surface2 px-3 py-1 text-xs text-muted transition hover:border-brand hover:text-brand">{label}</Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {top.length > 0 && (
        <section className="mt-14">
          <h2 className="text-xl font-bold tracking-tight">Mais pesquisados</h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">{top.map((p: any) => <ProductCard key={p.slug} p={p} />)}</div>
        </section>
      )}
    </>
  );
}
